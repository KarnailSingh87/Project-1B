import { z } from 'zod';
import { StructuredLogEnvelope } from './models';

export const StructuredLogSchema = z.object({
  correlation_id: z.string().uuid({ message: 'correlation_id must be a valid UUIDv4' }),
  timestamp: z.string().datetime({ message: 'timestamp must be ISO-8601 UTC string' }),
  level: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']),
  service_name: z.string().min(1),
  environment: z.string().min(1),
  component: z.string().min(1),
  action: z.string().min(1),
  job_id: z.string().min(1),
  business_key: z.string().min(1),
  duration_ms: z.number().nonnegative(),
  status: z.enum(['SUCCESS', 'FAILURE', 'WARNING', 'IN_PROGRESS']),
  error_details: z
    .object({
      error_id: z.string().optional(),
      error_class: z.string().optional(),
      error_code: z.string().optional(),
      message: z.string().optional(),
      stack: z.string().nullable().optional()
    })
    .nullable(),
  http_context: z
    .object({
      method: z.string(),
      url: z.string(),
      status_code: z.number(),
      client_ip: z.string().optional()
    })
    .nullable(),
  actor: z.string().min(1)
});

export function validateStructuredLog(payload: unknown): StructuredLogEnvelope {
  return StructuredLogSchema.parse(payload) as StructuredLogEnvelope;
}
