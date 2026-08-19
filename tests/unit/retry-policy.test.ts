import { describe, it, expect, vi } from 'vitest';
import {
  ERROR_TAXONOMY_REGISTRY,
  ValidationError,
  SapAdapterError
} from '@/shared/errors';
import { RetryPolicy, CircuitBreaker } from '@/modules/integration';

describe('D4 Error Handling & Retry Framework', () => {
  describe('Error Classification Taxonomy', () => {
    it('should support four top-level error classes', () => {
      const topClasses = new Set(Object.values(ERROR_TAXONOMY_REGISTRY).map((e) => e.errorClass));
      expect(topClasses.has('TRANSIENT')).toBe(true);
      expect(topClasses.has('PERMANENT')).toBe(true);
      expect(topClasses.has('DATA_QUALITY')).toBe(true);
      expect(topClasses.has('SYSTEM')).toBe(true);
    });

    it('should contain ERR-RECON-001 (Record count mismatch)', () => {
      const err = ERROR_TAXONOMY_REGISTRY['ERR-RECON-001'];
      expect(err).toBeDefined();
      expect(err.errorClass).toBe('DATA_QUALITY');
      expect(err.subCategory).toBe('Reconciliation');
      expect(err.description).toContain('Record count mismatch');
      expect(err.isRetryable).toBe(false);
      expect(err.automatedAction).toContain('Generate break report');
      expect(err.automatedAction).toContain('Trigger investigation workflow');
    });

    it('should contain ERR-RECON-002 (Checksum variance)', () => {
      const err = ERROR_TAXONOMY_REGISTRY['ERR-RECON-002'];
      expect(err).toBeDefined();
      expect(err.errorClass).toBe('DATA_QUALITY');
      expect(err.subCategory).toBe('Reconciliation');
      expect(err.description).toContain('Checksum variance');
      expect(err.isRetryable).toBe(false);
      expect(err.automatedAction).toContain('Generate break report');
      expect(err.automatedAction).toContain('Escalate to data steward');
    });

    it('should contain ERR-RECON-003 (Referential integrity violation)', () => {
      const err = ERROR_TAXONOMY_REGISTRY['ERR-RECON-003'];
      expect(err).toBeDefined();
      expect(err.errorClass).toBe('DATA_QUALITY');
      expect(err.subCategory).toBe('Reconciliation');
      expect(err.description).toContain('Referential integrity violation');
      expect(err.isRetryable).toBe(false);
      expect(err.automatedAction).toContain('Identify missing master data');
      expect(err.automatedAction).toContain('Trigger master-data resync');
    });

    it('should contain ERR-SYS-001 (Kafka broker unreachable) with Severity P1', () => {
      const err = ERROR_TAXONOMY_REGISTRY['ERR-SYS-001'];
      expect(err).toBeDefined();
      expect(err.errorClass).toBe('SYSTEM');
      expect(err.subCategory).toBe('Infrastructure');
      expect(err.description).toContain('Kafka broker unreachable');
      expect(err.severity).toBe('P1');
      expect(err.automatedAction).toContain('Trigger circuit breaker');
      expect(err.automatedAction).toContain('Alert infrastructure team');
    });

    it('should contain ERR-SYS-002 (Disk space below 10%)', () => {
      const err = ERROR_TAXONOMY_REGISTRY['ERR-SYS-002'];
      expect(err).toBeDefined();
      expect(err.errorClass).toBe('SYSTEM');
      expect(err.subCategory).toBe('Infrastructure');
      expect(err.description).toContain('Disk space below 10%');
      expect(err.automatedAction).toContain('Alert infrastructure');
      expect(err.automatedAction).toContain('Archive old logs');
      expect(err.automatedAction).toContain('Request expansion');
    });
  });

  describe('Retry Strategy & Backoff Algorithm', () => {
    it('should calculate delay using full jitter formula: min(cap, random(base, base * 2^attempt))', () => {
      const policy = new RetryPolicy({ baseMs: 100, capMs: 1000, maxAttempts: 4 });

      // Attempt 0: random between 100 and 100 * 2^0 (100) -> 100
      const delay0 = policy.calculateDelay(0);
      expect(delay0).toBe(100);

      // Attempt 1: random between 100 and 100 * 2^1 (200) -> between 100 and 200
      for (let i = 0; i < 10; i++) {
        const delay1 = policy.calculateDelay(1);
        expect(delay1).toBeGreaterThanOrEqual(100);
        expect(delay1).toBeLessThanOrEqual(200);
      }

      // Attempt 2: random between 100 and 100 * 2^2 (400) -> between 100 and 400
      const delay2 = policy.calculateDelay(2);
      expect(delay2).toBeGreaterThanOrEqual(100);
      expect(delay2).toBeLessThanOrEqual(400);

      // Large attempt should respect cap
      const delayLarge = policy.calculateDelay(10);
      expect(delayLarge).toBeLessThanOrEqual(1000);
    });

    it('should execute successfully on first attempt when no error occurs', async () => {
      const policy = new RetryPolicy({ baseMs: 10, capMs: 50, maxAttempts: 3 });
      const op = vi.fn().mockResolvedValue('SUCCESS');

      const result = await policy.execute(op);
      expect(result).toBe('SUCCESS');
      expect(op).toHaveBeenCalledTimes(1);
    });

    it('should retry on transient SapAdapterError and succeed on 2nd attempt', async () => {
      const policy = new RetryPolicy({
        baseMs: 5,
        capMs: 20,
        maxAttempts: 3,
        correlationId: 'test-corr-retry'
      });

      let callCount = 0;
      const op = vi.fn().mockImplementation(async () => {
        callCount++;
        if (callCount === 1) {
          throw new SapAdapterError('Temporary SAP OData gateway timeout');
        }
        return 'RECOVERED';
      });

      const result = await policy.execute(op);
      expect(result).toBe('RECOVERED');
      expect(op).toHaveBeenCalledTimes(2);
    });

    it('should immediately abort without retry on non-retryable ValidationError', async () => {
      const policy = new RetryPolicy({ baseMs: 5, capMs: 20, maxAttempts: 3 });
      const op = vi.fn().mockRejectedValue(new ValidationError('Invalid document'));

      await expect(policy.execute(op)).rejects.toThrow(ValidationError);
      expect(op).toHaveBeenCalledTimes(1);
    });

    it('should trigger onExhausted hook when all retries fail', async () => {
      const onExhausted = vi.fn();
      const policy = new RetryPolicy({
        baseMs: 2,
        capMs: 10,
        maxAttempts: 3,
        onExhausted
      });

      const op = vi.fn().mockRejectedValue(new SapAdapterError('Persistent gateway outage'));

      await expect(policy.execute(op)).rejects.toThrow(SapAdapterError);
      expect(op).toHaveBeenCalledTimes(3);
      expect(onExhausted).toHaveBeenCalledWith(3, expect.any(SapAdapterError));
    });
  });

  describe('Circuit Breaker Integration', () => {
    it('should trip from CLOSED to OPEN after consecutive failure threshold', async () => {
      const cb = new CircuitBreaker({
        serviceName: 'SAP_ODATA_CLIENT',
        failureThreshold: 3,
        resetTimeoutMs: 50
      });

      expect(cb.getState()).toBe('CLOSED');

      // Record 3 failures
      cb.recordFailure();
      cb.recordFailure();
      expect(cb.getState()).toBe('CLOSED');

      cb.recordFailure(); // 3rd failure trips circuit
      expect(cb.getState()).toBe('OPEN');
    });

    it('should fast-fail with CircuitBreakerOpenError when OPEN', () => {
      const cb = new CircuitBreaker({
        serviceName: 'ANALYTICS_INGEST',
        failureThreshold: 2,
        resetTimeoutMs: 5000
      });

      cb.recordFailure();
      cb.recordFailure();
      expect(cb.getState()).toBe('OPEN');

      expect(() => cb.assertCanExecute()).toThrowError(/Circuit Breaker is OPEN/);
    });

    it('should transition to HALF_OPEN after reset timeout and re-close on success', async () => {
      const cb = new CircuitBreaker({
        serviceName: 'SAP_CLIENT',
        failureThreshold: 2,
        resetTimeoutMs: 20
      });

      cb.recordFailure();
      cb.recordFailure();
      expect(cb.getState()).toBe('OPEN');

      // Wait for reset timeout
      await new Promise((resolve) => setTimeout(resolve, 30));

      expect(cb.getState()).toBe('HALF_OPEN');

      // Successful probe re-closes circuit
      cb.recordSuccess();
      expect(cb.getState()).toBe('CLOSED');
      expect(cb.getFailureCount()).toBe(0);
    });
  });
});
