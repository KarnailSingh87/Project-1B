import { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { AppError } from '@/shared/errors';
import { logger } from '@/shared/logger';

export function globalErrorHandler(
  error: FastifyError | AppError | Error,
  request: FastifyRequest,
  reply: FastifyReply
): void {
  const correlationId = request.correlationId || (request.headers['x-correlation-id'] as string) || 'unknown';
  const instance = request.url;

  // 1. Custom Domain / Application Errors
  if (error instanceof AppError) {
    logger.warn(
      {
        err: error,
        correlationId,
        statusCode: error.statusCode,
        errorCode: error.errorCode,
        path: instance
      },
      `Handled domain error: ${error.message}`
    );

    const problem = error.toProblemDetails(instance, correlationId);
    reply.status(error.statusCode).send(problem);
    return;
  }

  // 2. Zod Validation Errors
  if (error instanceof ZodError) {
    logger.warn(
      {
        err: error,
        correlationId,
        issues: error.issues,
        path: instance
      },
      'Request schema validation error'
    );

    reply.status(400).send({
      type: 'https://api.gateway.corp/errors/validation-error',
      title: 'Validation Error',
      status: 400,
      detail: 'The payload or parameters provided failed validation.',
      code: 'VALIDATION_ERROR',
      instance,
      correlationId,
      timestamp: new Date().toISOString(),
      errors: error.flatten()
    });
    return;
  }

  // 3. Fastify Validation Errors
  const fastifyError = error as FastifyError;
  if (fastifyError.validation) {
    logger.warn(
      {
        err: fastifyError,
        correlationId,
        validation: fastifyError.validation,
        path: instance
      },
      'Fastify validation error'
    );

    reply.status(400).send({
      type: 'https://api.gateway.corp/errors/validation-error',
      title: 'Schema Validation Error',
      status: 400,
      detail: fastifyError.message,
      code: 'SCHEMA_VALIDATION_ERROR',
      instance,
      correlationId,
      timestamp: new Date().toISOString(),
      errors: fastifyError.validation
    });
    return;
  }

  // 4. Default / Unhandled Server Errors (500)
  logger.error(
    {
      err: error,
      correlationId,
      path: instance,
      stack: error.stack
    },
    `Unhandled exception: ${error.message}`
  );

  reply.status(fastifyError.statusCode || 500).send({
    type: 'https://api.gateway.corp/errors/internal-server-error',
    title: 'Internal Server Error',
    status: fastifyError.statusCode || 500,
    detail: 'An unexpected internal error occurred. Please contact integration operations with the correlationId.',
    code: 'INTERNAL_SERVER_ERROR',
    instance,
    correlationId,
    timestamp: new Date().toISOString()
  });
}
