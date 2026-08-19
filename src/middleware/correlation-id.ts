import { FastifyRequest, FastifyReply, HookHandlerDoneFunction } from 'fastify';
import crypto from 'crypto';

declare module 'fastify' {
  interface FastifyRequest {
    correlationId: string;
  }
}

export function correlationIdHook(
  request: FastifyRequest,
  reply: FastifyReply,
  done: HookHandlerDoneFunction
): void {
  const headerCorrelationId = (
    request.headers['x-correlation-id'] ||
    request.headers['x-request-id']
  ) as string | undefined;

  const correlationId = headerCorrelationId || crypto.randomUUID();

  request.correlationId = correlationId;
  reply.header('x-correlation-id', correlationId);

  done();
}
