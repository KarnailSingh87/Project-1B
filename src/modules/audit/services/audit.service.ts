import { prisma } from '@/database/client';
import { IAuditLoggerPort, AuditLogEntry } from '../ports/audit-logger.port';
import { logger } from '@/shared/logger';
import { AuditAction, Prisma } from '@prisma/client';

export class AuditService implements IAuditLoggerPort {
  public async log(entry: AuditLogEntry): Promise<void> {
    try {
      await prisma.auditLog.create({
        data: {
          correlationId: entry.correlationId,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId,
          actor: entry.actor || 'SYSTEM',
          details: (entry.details || {}) as Prisma.InputJsonValue,
          ipAddress: entry.ipAddress,
          status: entry.status || 'SUCCESS'
        }
      });
    } catch (err) {
      // Never crash the primary pipeline if audit DB write encounters an issue; log structured error
      logger.error(
        { err, correlationId: entry.correlationId, action: entry.action },
        'Failed to persist audit log entry to database'
      );
    }
  }

  public async queryLogs(filter: {
    correlationId?: string;
    action?: AuditAction;
    entityType?: string;
    limit?: number;
  }): Promise<unknown[]> {
    return prisma.auditLog.findMany({
      where: {
        ...(filter.correlationId ? { correlationId: filter.correlationId } : {}),
        ...(filter.action ? { action: filter.action } : {}),
        ...(filter.entityType ? { entityType: filter.entityType } : {})
      },
      orderBy: { timestamp: 'desc' },
      take: filter.limit || 50
    });
  }
}

export const auditService = new AuditService();
