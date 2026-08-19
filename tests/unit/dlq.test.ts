import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CircuitBreaker } from '@/modules/integration/retry/circuit-breaker';
import { DLQService } from '@/modules/integration/dlq/dlq.service';
import { prisma } from '@/database/client';
import { DLQStatus } from '@prisma/client';
import { ValidationError, NotFoundError } from '@/shared/errors';

describe('D4 Circuit Breaker State Machine & Metrics', () => {
  let cb: CircuitBreaker;

  beforeEach(() => {
    cb = new CircuitBreaker({
      serviceName: 'SAP_FINANCIAL_API',
      failureThreshold: 3,
      openDurationMs: 50,
      halfOpenProbeCount: 2,
      successThresholdToClose: 2
    });
  });

  it('should track metrics accurately in CLOSED state', async () => {
    await cb.execute(async () => 'OK_1');
    await cb.execute(async () => 'OK_2');

    const metrics = cb.getMetrics();
    expect(metrics.currentState).toBe('CLOSED');
    expect(metrics.totalRequests).toBe(2);
    expect(metrics.totalSuccesses).toBe(2);
    expect(metrics.totalFailures).toBe(0);
    expect(metrics.totalRejections).toBe(0);
    expect(metrics.consecutiveFailures).toBe(0);
  });

  it('should trip to OPEN when failure threshold is reached and track rejections', async () => {
    for (let i = 0; i < 3; i++) {
      await expect(cb.execute(async () => {
        throw new Error('SAP Unavailable');
      })).rejects.toThrow('SAP Unavailable');
    }

    expect(cb.getState()).toBe('OPEN');
    const metricsAfterTrip = cb.getMetrics();
    expect(metricsAfterTrip.totalFailures).toBe(3);
    expect(metricsAfterTrip.consecutiveFailures).toBe(3);
    expect(metricsAfterTrip.stateTransitionsCount).toBe(1);

    // Rejection while OPEN
    expect(() => cb.assertCanExecute()).toThrowError(/Circuit Breaker is OPEN/);
    const metricsAfterRejection = cb.getMetrics();
    expect(metricsAfterRejection.totalRejections).toBe(1);
  });

  it('should transition to HALF_OPEN and require 2 consecutive successes to CLOSE', async () => {
    // Trip to OPEN
    for (let i = 0; i < 3; i++) {
      cb.recordFailure();
    }
    expect(cb.getState()).toBe('OPEN');

    // Wait for open duration
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(cb.getState()).toBe('HALF_OPEN');

    // First probe success (1/2) -> Still HALF_OPEN
    cb.recordSuccess();
    expect(cb.getState()).toBe('HALF_OPEN');
    expect(cb.getMetrics().consecutiveSuccesses).toBe(1);

    // Second probe success (2/2) -> Transitions to CLOSED
    cb.recordSuccess();
    expect(cb.getState()).toBe('CLOSED');
    expect(cb.getMetrics().consecutiveFailures).toBe(0);
  });

  it('should immediately re-trip to OPEN if a probe fails in HALF_OPEN', async () => {
    for (let i = 0; i < 3; i++) {
      cb.recordFailure();
    }
    expect(cb.getState()).toBe('OPEN');

    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(cb.getState()).toBe('HALF_OPEN');

    // Probe failure re-trips to OPEN
    cb.recordFailure();
    expect(cb.getState()).toBe('OPEN');
  });

  it('should reject probes beyond halfOpenProbeCount in HALF_OPEN state', async () => {
    for (let i = 0; i < 3; i++) {
      cb.recordFailure();
    }
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(cb.getState()).toBe('HALF_OPEN');

    // Consume allowed 2 probe slots
    cb.assertCanExecute();
    cb.assertCanExecute();

    // 3rd probe attempt should exceed limit and be rejected
    expect(() => cb.assertCanExecute()).toThrowError(/probe limit \(2\) is saturated/);
  });
});

describe('D4 Dead Letter Queue (DLQ) Lifecycle & Operations', () => {
  let dlqService: DLQService;

  beforeEach(() => {
    dlqService = new DLQService();
  });

  it('should enqueue failed payload with extended 90-day retention and diagnostics', async () => {
    const mockRecord = {
      id: 'dlq-test-uuid-1',
      correlationId: 'corr-dlq-100',
      sourceSystem: 'SAP_S4HANA',
      targetSystem: 'FINANCIAL_ANALYTICS',
      businessKey: 'DOC-100042',
      errorId: 'ERR-RECON-001',
      errorClass: 'DATA_QUALITY',
      status: DLQStatus.DLQ,
      originalPayload: { docNumber: 'DOC-100042', amount: 5000 },
      errorMessage: 'Record count mismatch between source and target',
      errorStack: 'Error: Mismatch at ...',
      lastFailureReason: 'Record count mismatch between source and target',
      retryCount: 3,
      reprocessAttempts: 0,
      isResolved: false,
      retentionExpiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      createdAt: new Date(),
      updatedAt: new Date()
    };

    vi.spyOn(prisma.deadLetterQueue, 'create').mockResolvedValue(mockRecord as any);

    const id = await dlqService.enqueue({
      correlationId: 'corr-dlq-100',
      businessKey: 'DOC-100042',
      errorId: 'ERR-RECON-001',
      errorClass: 'DATA_QUALITY',
      errorMessage: 'Record count mismatch between source and target',
      originalPayload: { docNumber: 'DOC-100042', amount: 5000 },
      retryCount: 3
    });

    expect(id).toBe('dlq-test-uuid-1');
    expect(prisma.deadLetterQueue.create).toHaveBeenCalled();
  });

  it('should support manual inspection by data steward', async () => {
    const mockExisting = {
      id: 'dlq-test-uuid-1',
      correlationId: 'corr-dlq-100',
      status: DLQStatus.DLQ,
      resolutionNotes: null
    };

    const mockUpdated = {
      ...mockExisting,
      status: DLQStatus.INSPECTED,
      inspectedBy: 'data.steward@corp.internal',
      inspectedAt: new Date(),
      resolutionNotes: 'Reviewed with SAP Basis team. Mismatch in doc range.'
    };

    vi.spyOn(prisma.deadLetterQueue, 'findUnique').mockResolvedValue(mockExisting as any);
    vi.spyOn(prisma.deadLetterQueue, 'update').mockResolvedValue(mockUpdated as any);

    const result = await dlqService.inspectItem(
      'dlq-test-uuid-1',
      'data.steward@corp.internal',
      'Reviewed with SAP Basis team. Mismatch in doc range.'
    );

    expect(result).toHaveProperty('status', DLQStatus.INSPECTED);
    expect(result).toHaveProperty('inspectedBy', 'data.steward@corp.internal');
  });

  it('should reprocess quarantined item successfully and mark resolved', async () => {
    const mockExisting = {
      id: 'dlq-test-uuid-1',
      correlationId: 'corr-dlq-100',
      reprocessAttempts: 0,
      originalPayload: { docNumber: 'DOC-100042', amount: 5000 }
    };

    vi.spyOn(prisma.deadLetterQueue, 'findUnique').mockResolvedValue(mockExisting as any);
    vi.spyOn(prisma.deadLetterQueue, 'update').mockResolvedValue({} as any);

    const mockHandler = vi.fn().mockResolvedValue({ ingested: true });

    const result = await dlqService.reprocessItem(
      'dlq-test-uuid-1',
      mockHandler,
      'admin.operator@corp.internal'
    );

    expect(result.status).toBe('SUCCESS');
    expect(result.reprocessAttempts).toBe(1);
    expect(mockHandler).toHaveBeenCalledWith({ docNumber: 'DOC-100042', amount: 5000 });
  });

  it('should transition to REPROCESS_FAILED on replay failure and preserve diagnostics', async () => {
    const mockExisting = {
      id: 'dlq-test-uuid-1',
      correlationId: 'corr-dlq-100',
      reprocessAttempts: 1,
      originalPayload: { docNumber: 'DOC-100042' }
    };

    vi.spyOn(prisma.deadLetterQueue, 'findUnique').mockResolvedValue(mockExisting as any);
    vi.spyOn(prisma.deadLetterQueue, 'update').mockResolvedValue({} as any);

    const mockFailingHandler = vi.fn().mockRejectedValue(new Error('Downstream DB Foreign Key Still Missing'));

    const result = await dlqService.reprocessItem(
      'dlq-test-uuid-1',
      mockFailingHandler,
      'admin.operator@corp.internal'
    );

    expect(result.status).toBe('REPROCESS_FAILED');
    expect(result.reprocessAttempts).toBe(2);
    expect(result.error).toContain('Downstream DB Foreign Key Still Missing');
  });

  it('should prevent uncontrolled replay beyond maximum reprocess attempts', async () => {
    const mockMaxedOut = {
      id: 'dlq-test-uuid-max',
      correlationId: 'corr-max',
      reprocessAttempts: 3,
      originalPayload: {}
    };

    vi.spyOn(prisma.deadLetterQueue, 'findUnique').mockResolvedValue(mockMaxedOut as any);

    const dummyHandler = vi.fn();

    await expect(
      dlqService.reprocessItem('dlq-test-uuid-max', dummyHandler, 'operator')
    ).rejects.toThrow(ValidationError);
    expect(dummyHandler).not.toHaveBeenCalled();
  });
});
