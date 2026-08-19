export * from './taxonomy';

export interface ErrorDetails {
  [key: string]: unknown;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  code: string;
  correlationId?: string;
  timestamp: string;
  errors?: unknown;
}

export abstract class AppError extends Error {
  public abstract readonly statusCode: number;
  public abstract readonly errorCode: string;
  public readonly details?: ErrorDetails;
  public readonly isOperational: boolean = true;

  constructor(message: string, details?: ErrorDetails) {
    super(message);
    this.name = this.constructor.name;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }

  public toProblemDetails(instance?: string, correlationId?: string): ProblemDetails {
    return {
      type: `https://api.gateway.corp/errors/${this.errorCode.toLowerCase()}`,
      title: this.name,
      status: this.statusCode,
      detail: this.message,
      code: this.errorCode,
      instance,
      correlationId,
      timestamp: new Date().toISOString(),
      ...(this.details ? { errors: this.details } : {})
    };
  }
}

export class ValidationError extends AppError {
  public readonly statusCode = 400;
  public readonly errorCode = 'VALIDATION_ERROR';
}

export class AuthenticationError extends AppError {
  public readonly statusCode = 401;
  public readonly errorCode = 'AUTHENTICATION_FAILED';
}

export class AuthorizationError extends AppError {
  public readonly statusCode = 403;
  public readonly errorCode = 'FORBIDDEN';
}

export class NotFoundError extends AppError {
  public readonly statusCode = 404;
  public readonly errorCode = 'RESOURCE_NOT_FOUND';
}

export class ConflictError extends AppError {
  public readonly statusCode = 409;
  public readonly errorCode = 'RESOURCE_CONFLICT';
}

export class SapAdapterError extends AppError {
  public readonly statusCode = 502;
  public readonly errorCode = 'SAP_INTEGRATION_ERROR';
}

export class AnalyticsAdapterError extends AppError {
  public readonly statusCode = 502;
  public readonly errorCode = 'ANALYTICS_INTEGRATION_ERROR';
}

export class RateLimitError extends AppError {
  public readonly statusCode = 429;
  public readonly errorCode = 'RATE_LIMIT_EXCEEDED';
}

export class CircuitBreakerOpenError extends AppError {
  public readonly statusCode = 503;
  public readonly errorCode = 'CIRCUIT_BREAKER_OPEN';
}

export class InternalServerError extends AppError {
  public readonly statusCode = 500;
  public readonly errorCode = 'INTERNAL_SERVER_ERROR';
}
