import { prisma } from '@/database/client';
import { auditService } from '@/modules/audit';
import { logger } from '@/shared/logger';
import { ValidationError, NotFoundError } from '@/shared/errors';
import { DLQStatus, Prisma } from '@prisma/client';

export interface EnqueueDLQOptions {
  correlationId: string;
  sourceSystem?: string;
  targetSystem?: string;
  businessKey?: string;
  originalPayload: unknown;
  errorMessage: string;
  errorStack?: string;
  errorId?: string;
  errorClass?: string;
  retryCount?: number;
  retentionDays?: number; // Default 90 days
}

export interface DLQFilter {
  status?: DLQStatus;
  errorClass?: string;
  errorId?: string;
  sourceSystem?: string;
  targetSystem?: string;
  correlationId?: string;
  businessKey?: string;
  isResolved?: boolean;
  fromDate?: Date;
  toDate?: Date;
  limit?: number;
  offset?: number;
}

export interface ReprocessResult {
  dlqId: string;
  status: 'SUCCESS' | 'REPROCESS_FAILED';
  reprocessAttempts: number;
  error?: string;
  result?: unknown;
}

export interface IDeadLetterQueuePort {
  enqueue(options: EnqueueDLQOptions): Promise<string>;
  getItem(id: string): Promise<unknown>;
  query(filter: DLQFilter): Promise<{ items: unknown[]; total: number }>;
  inspectItem(id: string, operator: string, notes?: string): Promise<unknown>;
  reprocessItem(
    id: string,
    handler: (payload: unknown) => Promise<unknown>,
    operator: string
  ): Promise<ReprocessResult>;
}

export class DLQService implements IDeadLetterQueuePort {
  private readonly defaultRetentionDays = 90;
  private readonly maxReprocessAttempts = 3;

  /**
   * Enqueues a failed payload into DLQ with extended retention and complete error metadata.
   */
  public async enqueue(options: EnqueueDLQOptions): Promise<string> {
    const retentionDays = options.retentionDays || this.defaultRetentionDays;
    const retentionExpiresAt = new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000);

    try {
      const record = await prisma.deadLetterQueue.create({
        data: {
          correlationId: options.correlationId,
          sourceSystem: options.sourceSystem || 'SAP_S4HANA',
          targetSystem: options.targetSystem || 'FINANCIAL_ANALYTICS',
          businessKey: options.businessKey,
          errorId: options.errorId,
          errorClass: options.errorClass,
          status: DLQStatus.DLQ,
          originalPayload: (options.originalPayload || {}) as Prisma.InputJsonValue,
          errorMessage: options.errorMessage,
          errorStack: options.errorStack,
          lastFailureReason: options.errorMessage,
          retryCount: options.retryCount || 0,
          reprocessAttempts: 0,
          isResolved: false,
          retentionExpiresAt
        }
      });

      logger.warn(
        {
          dlqId: record.id,
          correlationId: options.correlationId,
          errorId: options.errorId,
          errorClass: options.errorClass,
          businessKey: options.businessKey
        },
        `Quarantined payload to Dead Letter Queue [DLQ ID: ${record.id}]`
      );

      // Record in audit log
      await auditService.log({
        correlationId: options.correlationId,
        action: 'DEAD_LETTER_ROUTED',
        entityType: 'DEAD_LETTER_QUEUE',
        entityId: record.id,
        actor: 'SYSTEM',
        details: {
          errorId: options.errorId,
          errorClass: options.errorClass,
          errorMessage: options.errorMessage,
          businessKey: options.businessKey
        },
        status: 'WARNING'
      });

      return record.id;
    } catch (err) {
      logger.error(
        { err, correlationId: options.correlationId },
        'Failed to enqueue payload into Dead Letter Queue database table'
      );
      throw err;
    }
  }

  public async getItem(id: string): Promise<unknown> {
    const item = await prisma.deadLetterQueue.findUnique({
      where: { id }
    });

    if (!item) {
      throw new NotFoundError(`Dead Letter Queue item with ID '${id}' not found`);
    }

    return item;
  }

  public async query(filter: DLQFilter): Promise<{ items: unknown[]; total: number }> {
    const whereClause: Prisma.DeadLetterQueueWhereInput = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.errorClass ? { errorClass: filter.errorClass } : {}),
      ...(filter.errorId ? { errorId: filter.errorId } : {}),
      ...(filter.sourceSystem ? { sourceSystem: filter.sourceSystem } : {}),
      ...(filter.targetSystem ? { targetSystem: filter.targetSystem } : {}),
      ...(filter.correlationId ? { correlationId: filter.correlationId } : {}),
      ...(filter.businessKey ? { businessKey: filter.businessKey } : {}),
      ...(filter.isResolved !== undefined ? { isResolved: filter.isResolved } : {}),
      ...(filter.fromDate || filter.toDate
        ? {
            createdAt: {
              ...(filter.fromDate ? { gte: filter.fromDate } : {}),
              ...(filter.toDate ? { lte: filter.toDate } : {})
            }
          }
        : {})
    };

    const [items, total] = await Promise.all([
      prisma.deadLetterQueue.findMany({
        where: whereClause,
        orderBy: { createdAt: 'desc' },
        take: filter.limit || 50,
        skip: filter.offset || 0
      }),
      prisma.deadLetterQueue.count({ where: whereClause })
    ]);

    return { items, total };
  }

  /**
   * Marks a DLQ item as inspected by an authorized human operator/data steward.
   */
  public async inspectItem(id: string, operator: string, notes?: string): Promise<unknown> {
    const existing = await prisma.deadLetterQueue.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError(`Dead Letter Queue item with ID '${id}' not found`);
    }

    const updated = await prisma.deadLetterQueue.update({
      where: { id },
      data: {
        status: DLQStatus.INSPECTED,
        inspectedBy: operator,
        inspectedAt: new Date(),
        resolutionNotes: notes || existing.resolutionNotes
      }
    });

    logger.info(
      { dlqId: id, operator, status: DLQStatus.INSPECTED },
      `DLQ Item inspected by operator ${operator}`
    );

    await auditService.log({
      correlationId: existing.correlationId,
      action: 'JOB_COMPLETED',
      entityType: 'DEAD_LETTER_QUEUE',
      entityId: id,
      actor: operator,
      details: {
        action: 'INSPECTED',
        notes
      }
    });

    return updated;
  }

  /**
   * Reprocesses a quarantined DLQ item with controlled replay, concurrency protection, and audit logging.
   */
  public async reprocessItem(
    id: string,
    handler: (payload: unknown) => Promise<unknown>,
    operator: string
  ): Promise<ReprocessResult> {
    const existing = await prisma.deadLetterQueue.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError(`Dead Letter Queue item with ID '${id}' not found`);
    }

    // Protection against uncontrolled replay
    if (existing.reprocessAttempts >= this.maxReprocessAttempts) {
      throw new ValidationError(
        `DLQ Item '${id}' has exceeded maximum allowed reprocess attempts (${this.maxReprocessAttempts}). Requires manual master-data or code resolution.`
      );
    }

    // Concurrency / state transition to REPROCESSING
    const reprocessCount = existing.reprocessAttempts + 1;
    await prisma.deadLetterQueue.update({
      where: { id },
      data: {
        status: DLQStatus.REPROCESSING,
        reprocessedBy: operator,
        lastReprocessedAt: new Date(),
        reprocessAttempts: reprocessCount
      }
    });

    logger.info(
      { dlqId: id, operator, attempt: reprocessCount },
      `Beginning DLQ item replay attempt ${reprocessCount}/${this.maxReprocessAttempts}`
    );

    try {
      // Execute the target handler
      const result = await handler(existing.originalPayload);

      // On success: mark as SUCCESS and resolved
      await prisma.deadLetterQueue.update({
        where: { id },
        data: {
          status: DLQStatus.SUCCESS,
          isResolved: true,
          resolvedAt: new Date(),
          resolutionNotes: `Successfully reprocessed by operator '${operator}' on attempt ${reprocessCount}.`
        }
      });

      logger.info(
        { dlqId: id, operator, attempt: reprocessCount },
        `DLQ Item '${id}' successfully reprocessed and resolved`
      );

      await auditService.log({
        correlationId: existing.correlationId,
        action: 'IDEMPOTENT_REPLAY',
        entityType: 'DEAD_LETTER_QUEUE',
        entityId: id,
        actor: operator,
        details: {
          status: 'SUCCESS',
          attempt: reprocessCount
        },
        status: 'SUCCESS'
      });

      return {
        dlqId: id,
        status: 'SUCCESS',
        reprocessAttempts: reprocessCount,
        result
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      const errorStack = err instanceof Error ? err.stack : undefined;

      // On failure: do not silently swallow; transition to REPROCESS_FAILED
      await prisma.deadLetterQueue.update({
        where: { id },
        data: {
          status: DLQStatus.REPROCESS_FAILED,
          errorMessage: errorMsg,
          errorStack,
          lastFailureReason: `Reprocess attempt ${reprocessCount} failed: ${errorMsg}`,
          isResolved: false
        }
      });

      logger.error(
        { dlqId: id, operator, attempt: reprocessCount, error: errorMsg },
        `DLQ Item '${id}' replay failed on attempt ${reprocessCount}`
      );

      await auditService.log({
        correlationId: existing.correlationId,
        action: 'DEAD_LETTER_ROUTED',
        entityType: 'DEAD_LETTER_QUEUE',
        entityId: id,
        actor: operator,
        details: {
          status: 'REPROCESS_FAILED',
          attempt: reprocessCount,
          error: errorMsg
        },
        status: 'FAILURE'
      });

      return {
        dlqId: id,
        status: 'REPROCESS_FAILED',
        reprocessAttempts: reprocessCount,
        error: errorMsg
      };
    }
  }
}

export const dlqService = new DLQService();
