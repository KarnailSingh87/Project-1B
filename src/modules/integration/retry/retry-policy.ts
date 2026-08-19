import { logger } from '@/shared/logger';
import { AppError } from '@/shared/errors';

export interface RetryPolicyOptions {
  baseMs?: number; // Base delay in milliseconds (default 1000)
  capMs?: number; // Max delay in milliseconds (default 30000)
  maxAttempts?: number; // Total max attempts including initial try (default 4)
  isRetryablePredicate?: (error: unknown) => boolean;
  correlationId?: string;
  operationName?: string;
  onRetry?: (attempt: number, delayMs: number, error: unknown) => void;
  onExhausted?: (totalAttempts: number, lastError: unknown) => void;
}

export class RetryPolicy {
  public readonly baseMs: number;
  public readonly capMs: number;
  public readonly maxAttempts: number;
  public readonly correlationId: string;
  public readonly operationName: string;
  private readonly isRetryablePredicate?: (error: unknown) => boolean;
  private readonly onRetry?: (attempt: number, delayMs: number, error: unknown) => void;
  private readonly onExhausted?: (totalAttempts: number, lastError: unknown) => void;

  constructor(options: RetryPolicyOptions = {}) {
    this.baseMs = options.baseMs ?? 1000;
    this.capMs = options.capMs ?? 30000;
    this.maxAttempts = options.maxAttempts ?? 4;
    this.correlationId = options.correlationId ?? 'unknown-corr-id';
    this.operationName = options.operationName ?? 'unspecified-operation';
    this.isRetryablePredicate = options.isRetryablePredicate;
    this.onRetry = options.onRetry;
    this.onExhausted = options.onExhausted;
  }

  /**
   * Calculates backoff delay according to D4 formula:
   * wait = min(cap, random(base, base * 2^attempt))
   */
  public calculateDelay(attempt: number): number {
    const minDelay = this.baseMs;
    const maxDelayForAttempt = this.baseMs * Math.pow(2, attempt);

    // Generate full uniform random jitter between base and base * 2^attempt
    const randomJitter = minDelay + Math.random() * (maxDelayForAttempt - minDelay);

    // Apply cap
    const calculatedWait = Math.min(this.capMs, Math.round(randomJitter));
    return calculatedWait;
  }

  /**
   * Evaluates whether an error is retryable based on AppError status codes or network codes.
   */
  public isRetryableError(error: unknown): boolean {
    if (this.isRetryablePredicate) {
      return this.isRetryablePredicate(error);
    }

    if (error instanceof AppError) {
      // 502, 503, 504, 429 are transient/retryable
      return [429, 502, 503, 504].includes(error.statusCode);
    }

    if (error instanceof Error) {
      const msg = error.message.toLowerCase();
      if (
        msg.includes('etimedout') ||
        msg.includes('econnreset') ||
        msg.includes('econnrefused') ||
        msg.includes('network') ||
        msg.includes('timeout')
      ) {
        return true;
      }
    }

    return false;
  }

  /**
   * Executes an async operation with jittered exponential backoff retries.
   */
  public async execute<T>(operation: (attempt: number) => Promise<T>): Promise<T> {
    let lastError: unknown;

    for (let attempt = 0; attempt < this.maxAttempts; attempt++) {
      try {
        return await operation(attempt);
      } catch (err) {
        lastError = err;

        const isLastAttempt = attempt >= this.maxAttempts - 1;
        const isRetryable = this.isRetryableError(err);

        if (!isRetryable) {
          logger.warn(
            {
              err,
              operation: this.operationName,
              correlationId: this.correlationId,
              attempt: attempt + 1,
              reason: 'NON_RETRYABLE_ERROR'
            },
            `Execution encountered non-retryable error during ${this.operationName}. Aborting immediately.`
          );
          throw err;
        }

        if (isLastAttempt) {
          logger.error(
            {
              err,
              operation: this.operationName,
              correlationId: this.correlationId,
              totalAttempts: this.maxAttempts,
              reason: 'RETRY_EXHAUSTED'
            },
            `All ${this.maxAttempts} retry attempts exhausted for ${this.operationName}.`
          );

          if (this.onExhausted) {
            this.onExhausted(this.maxAttempts, lastError);
          }

          throw err;
        }

        // Calculate backoff wait using formula
        const delayMs = this.calculateDelay(attempt);

        logger.warn(
          {
            err,
            operation: this.operationName,
            correlationId: this.correlationId,
            currentAttempt: attempt + 1,
            nextAttempt: attempt + 2,
            maxAttempts: this.maxAttempts,
            backoffDelayMs: delayMs
          },
          `Transient fault during ${this.operationName}. Retrying in ${delayMs}ms (Attempt ${attempt + 1}/${this.maxAttempts}).`
        );

        if (this.onRetry) {
          this.onRetry(attempt + 1, delayMs, err);
        }

        // Wait before next attempt
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    throw lastError;
  }
}
