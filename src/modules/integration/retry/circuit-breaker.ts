import { CircuitBreakerOpenError } from '@/shared/errors';
import { logger } from '@/shared/logger';

export type CircuitBreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerOptions {
  serviceName: string;
  failureThreshold?: number; // Consecutive failures before tripping to OPEN (default 5)
  openDurationMs?: number; // Time in OPEN state before testing HALF_OPEN (default 30000)
  resetTimeoutMs?: number; // Backward-compatible alias for openDurationMs
  halfOpenProbeCount?: number; // Max probe requests allowed in HALF_OPEN (default 3)
  successThresholdToClose?: number; // Consecutive successful probes required in HALF_OPEN to CLOSE (default 2)
  onStateChange?: (from: CircuitBreakerState, to: CircuitBreakerState, service: string) => void;
}

export interface CircuitBreakerMetrics {
  serviceName: string;
  currentState: CircuitBreakerState;
  totalRequests: number;
  totalSuccesses: number;
  totalFailures: number;
  totalRejections: number;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  activeHalfOpenProbes: number;
  stateTransitionsCount: number;
  lastFailureTime: number | null;
  lastStateTransitionTime: number;
  remainingOpenDurationMs: number;
}

export class CircuitBreaker {
  public readonly serviceName: string;
  public readonly failureThreshold: number;
  public readonly openDurationMs: number;
  public readonly halfOpenProbeCount: number;
  public readonly successThresholdToClose: number;

  private state: CircuitBreakerState = 'CLOSED';
  private consecutiveFailures = 0;
  private consecutiveSuccesses = 0;
  private activeHalfOpenProbes = 0;
  private lastFailureTime = 0;
  private lastStateTransitionTime = Date.now();

  // Metrics counters
  private totalRequests = 0;
  private totalSuccesses = 0;
  private totalFailures = 0;
  private totalRejections = 0;
  private stateTransitionsCount = 0;

  private onStateChange?: (from: CircuitBreakerState, to: CircuitBreakerState, service: string) => void;

  constructor(options: CircuitBreakerOptions) {
    this.serviceName = options.serviceName;
    this.failureThreshold = options.failureThreshold ?? 5;
    this.openDurationMs = options.openDurationMs ?? options.resetTimeoutMs ?? 30000;
    this.halfOpenProbeCount = options.halfOpenProbeCount ?? 3;
    this.successThresholdToClose = options.successThresholdToClose ?? 1;
    this.onStateChange = options.onStateChange;
  }

  public getState(): CircuitBreakerState {
    if (this.state === 'OPEN') {
      const now = Date.now();
      if (now - this.lastFailureTime >= this.openDurationMs) {
        this.transitionTo('HALF_OPEN');
      }
    }
    return this.state;
  }

  public getFailureCount(): number {
    return this.consecutiveFailures;
  }

  public getMetrics(): CircuitBreakerMetrics {
    const currentState = this.getState();
    const remainingOpenDurationMs =
      currentState === 'OPEN'
        ? Math.max(0, this.openDurationMs - (Date.now() - this.lastFailureTime))
        : 0;

    return {
      serviceName: this.serviceName,
      currentState,
      totalRequests: this.totalRequests,
      totalSuccesses: this.totalSuccesses,
      totalFailures: this.totalFailures,
      totalRejections: this.totalRejections,
      consecutiveFailures: this.consecutiveFailures,
      consecutiveSuccesses: this.consecutiveSuccesses,
      activeHalfOpenProbes: this.activeHalfOpenProbes,
      stateTransitionsCount: this.stateTransitionsCount,
      lastFailureTime: this.lastFailureTime > 0 ? this.lastFailureTime : null,
      lastStateTransitionTime: this.lastStateTransitionTime,
      remainingOpenDurationMs
    };
  }

  public recordSuccess(): void {
    this.totalSuccesses++;
    this.consecutiveFailures = 0;

    if (this.state === 'HALF_OPEN') {
      this.consecutiveSuccesses++;
      this.activeHalfOpenProbes = Math.max(0, this.activeHalfOpenProbes - 1);

      logger.info(
        {
          service: this.serviceName,
          consecutiveSuccesses: this.consecutiveSuccesses,
          requiredThreshold: this.successThresholdToClose
        },
        `Circuit Breaker: Half-open probe succeeded for ${this.serviceName}. (${this.consecutiveSuccesses}/${this.successThresholdToClose})`
      );

      if (this.consecutiveSuccesses >= this.successThresholdToClose) {
        logger.info(
          { service: this.serviceName },
          `Circuit Breaker: Success threshold satisfied for ${this.serviceName}. Resetting state to CLOSED.`
        );
        this.transitionTo('CLOSED');
      }
    }
  }

  public recordFailure(): void {
    this.totalFailures++;
    this.consecutiveFailures++;
    this.consecutiveSuccesses = 0;
    this.lastFailureTime = Date.now();

    if (this.state === 'HALF_OPEN') {
      this.activeHalfOpenProbes = Math.max(0, this.activeHalfOpenProbes - 1);
      logger.warn(
        { service: this.serviceName, consecutiveFailures: this.consecutiveFailures },
        `Circuit Breaker: Half-open probe failed for ${this.serviceName}. Re-tripping state to OPEN.`
      );
      this.transitionTo('OPEN');
    } else if (this.state === 'CLOSED' && this.consecutiveFailures >= this.failureThreshold) {
      logger.error(
        {
          service: this.serviceName,
          consecutiveFailures: this.consecutiveFailures,
          threshold: this.failureThreshold
        },
        `Circuit Breaker: Failure threshold reached for ${this.serviceName}. Tripping circuit to OPEN.`
      );
      this.transitionTo('OPEN');
    }
  }

  public assertCanExecute(): void {
    this.totalRequests++;
    const currentState = this.getState();

    if (currentState === 'OPEN') {
      this.totalRejections++;
      const remainingMs = Math.max(0, this.openDurationMs - (Date.now() - this.lastFailureTime));
      throw new CircuitBreakerOpenError(
        `Circuit Breaker is OPEN for '${this.serviceName}'. Fast-failing downstream requests. Reset window opens in ${Math.ceil(remainingMs / 1000)}s.`
      );
    }

    if (currentState === 'HALF_OPEN') {
      if (this.activeHalfOpenProbes >= this.halfOpenProbeCount) {
        this.totalRejections++;
        throw new CircuitBreakerOpenError(
          `Circuit Breaker is in HALF_OPEN state for '${this.serviceName}' but probe limit (${this.halfOpenProbeCount}) is saturated. Request fast-failed.`
        );
      }
      this.activeHalfOpenProbes++;
    }
  }

  public async execute<T>(fn: () => Promise<T>): Promise<T> {
    this.assertCanExecute();

    try {
      const result = await fn();
      this.recordSuccess();
      return result;
    } catch (err) {
      this.recordFailure();
      throw err;
    }
  }

  public forceState(newState: CircuitBreakerState): void {
    this.transitionTo(newState);
  }

  private transitionTo(newState: CircuitBreakerState): void {
    if (this.state !== newState) {
      const oldState = this.state;
      this.state = newState;
      this.lastStateTransitionTime = Date.now();
      this.stateTransitionsCount++;

      if (newState === 'CLOSED') {
        this.consecutiveFailures = 0;
        this.consecutiveSuccesses = 0;
        this.activeHalfOpenProbes = 0;
      } else if (newState === 'HALF_OPEN') {
        this.consecutiveSuccesses = 0;
        this.activeHalfOpenProbes = 0;
      }

      logger.warn(
        { service: this.serviceName, fromState: oldState, toState: newState },
        `Circuit Breaker state transition: ${oldState} -> ${newState} [Service: ${this.serviceName}]`
      );

      if (this.onStateChange) {
        this.onStateChange(oldState, newState, this.serviceName);
      }
    }
  }
}
