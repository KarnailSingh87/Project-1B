import { AuditAction } from '@prisma/client';

export interface AuditLogEntry {
  correlationId: string;
  action: AuditAction;
  entityType: string;
  entityId?: string;
  actor?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  status?: 'SUCCESS' | 'FAILURE' | 'WARNING';
}

export interface IAuditLoggerPort {
  log(entry: AuditLogEntry): Promise<void>;
  queryLogs(filter: { correlationId?: string; action?: AuditAction; entityType?: string; limit?: number }): Promise<unknown[]>;
}
