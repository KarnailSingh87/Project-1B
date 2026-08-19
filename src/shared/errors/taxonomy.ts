export type ErrorTopLevelClass = 'TRANSIENT' | 'PERMANENT' | 'DATA_QUALITY' | 'SYSTEM';

export type ErrorSubCategory =
  | 'Network & HTTP'
  | 'Upstream Throttling'
  | 'Database'
  | 'Authentication'
  | 'Authorization'
  | 'Endpoint Invariant'
  | 'Schema Validation'
  | 'Domain Constraint'
  | 'Reconciliation'
  | 'Infrastructure'
  | 'Resource Exhaustion';

export type ErrorSeverity = 'P1' | 'P2' | 'P3' | 'P4';

export interface ErrorTaxonomyDefinition {
  errorId: string;
  errorClass: ErrorTopLevelClass;
  subCategory: ErrorSubCategory;
  description: string;
  detectionCondition: string;
  isRetryable: boolean;
  severity: ErrorSeverity;
  automatedAction: string[];
  notificationChannel: string;
  sla: string;
  recoveryStrategy: string;
}

export const ERROR_TAXONOMY_REGISTRY: Record<string, ErrorTaxonomyDefinition> = {
  'ERR-RECON-001': {
    errorId: 'ERR-RECON-001',
    errorClass: 'DATA_QUALITY',
    subCategory: 'Reconciliation',
    description: 'Record count mismatch between source and target',
    detectionCondition: 'Extracted source record count != ingested target count',
    isRetryable: false,
    severity: 'P2',
    automatedAction: [
      'Generate break report',
      'Trigger investigation workflow'
    ],
    notificationChannel: 'Slack #finance-reconciliation & PagerDuty',
    sla: '2 Hours',
    recoveryStrategy: 'Isolate delta records, generate reconciliation diff, initiate targeted batch re-extraction.'
  },
  'ERR-RECON-002': {
    errorId: 'ERR-RECON-002',
    errorClass: 'DATA_QUALITY',
    subCategory: 'Reconciliation',
    description: 'Checksum variance exceeds tolerance threshold',
    detectionCondition: 'Batch SHA-256 payload hash or calculated hash variance > 0.00%',
    isRetryable: false,
    severity: 'P2',
    automatedAction: [
      'Generate break report',
      'Escalate to data steward'
    ],
    notificationChannel: 'Email data-stewards@corp & Jira Ticket',
    sla: '4 Hours',
    recoveryStrategy: 'Quarantine batch, verify currency rounding and transformation logs against SAP change history.'
  },
  'ERR-RECON-003': {
    errorId: 'ERR-RECON-003',
    errorClass: 'DATA_QUALITY',
    subCategory: 'Reconciliation',
    description: 'Referential integrity violation in target',
    detectionCondition: 'Target schema rejects foreign key due to missing master data entity',
    isRetryable: false,
    severity: 'P2',
    automatedAction: [
      'Identify missing master data',
      'Trigger master-data resync'
    ],
    notificationChannel: 'Slack #master-data-ops & Kafka Event',
    sla: '2 Hours',
    recoveryStrategy: 'Trigger delta sync of master data (Cost Centers/GL Accounts), re-queue dependent transactional batch.'
  },
  'ERR-SYS-001': {
    errorId: 'ERR-SYS-001',
    errorClass: 'SYSTEM',
    subCategory: 'Infrastructure',
    description: 'Kafka broker unreachable',
    detectionCondition: 'Network timeout, connection refused, or broker cluster unreachable',
    isRetryable: true,
    severity: 'P1',
    automatedAction: [
      'Trigger circuit breaker',
      'Alert infrastructure team'
    ],
    notificationChannel: 'PagerDuty High-Urgency & Ops Call',
    sla: '15 Mins',
    recoveryStrategy: 'Gateway falls back to local spool/PostgreSQL buffer; broker failover / DNS recovery.'
  },
  'ERR-SYS-002': {
    errorId: 'ERR-SYS-002',
    errorClass: 'SYSTEM',
    subCategory: 'Infrastructure',
    description: 'Disk space below 10% on processing node',
    detectionCondition: 'Filesystem volume capacity >= 90% utilization on gateway host',
    isRetryable: false,
    severity: 'P2',
    automatedAction: [
      'Alert infrastructure',
      'Archive old logs',
      'Request expansion'
    ],
    notificationChannel: 'PagerDuty & Slack #infra-alerts',
    sla: '1 Hour',
    recoveryStrategy: 'Automated log cleanup, compress rotated logs, dynamic disk expansion request.'
  },
  'ERR-TRANS-001': {
    errorId: 'ERR-TRANS-001',
    errorClass: 'TRANSIENT',
    subCategory: 'Network & HTTP',
    description: 'Upstream HTTP 503 / 504 Gateway Timeout',
    detectionCondition: 'HTTP 502/503/504 status code or socket timeout from SAP/Analytics API',
    isRetryable: true,
    severity: 'P3',
    automatedAction: ['Apply jittered exponential backoff retry'],
    notificationChannel: 'Structured JSON log warning',
    sla: '4 Hours',
    recoveryStrategy: 'Automated retry up to max retry attempts; trip circuit breaker on exhaustion.'
  },
  'ERR-TRANS-002': {
    errorId: 'ERR-TRANS-002',
    errorClass: 'TRANSIENT',
    subCategory: 'Upstream Throttling',
    description: 'SAP OData Rate Limit Exceeded (HTTP 429)',
    detectionCondition: 'HTTP 429 response from SAP S/4HANA or Analytics Gateway',
    isRetryable: true,
    severity: 'P3',
    automatedAction: ['Pause worker thread per Retry-After or exponential backoff'],
    notificationChannel: 'Structured JSON log warning',
    sla: '1 Hour',
    recoveryStrategy: 'Reduce concurrency, wait for quota window reset, retry batch.'
  },
  'ERR-PERM-001': {
    errorId: 'ERR-PERM-001',
    errorClass: 'PERMANENT',
    subCategory: 'Authentication',
    description: 'Invalid OAuth Client Credentials (HTTP 401)',
    detectionCondition: 'HTTP 401 Unauthorized from OAuth token endpoint',
    isRetryable: false,
    severity: 'P1',
    automatedAction: ['Invalidate cached token', 'Notify SecOps'],
    notificationChannel: 'PagerDuty & Security Slack',
    sla: '30 Mins',
    recoveryStrategy: 'Rotate credentials in key vault, update environment config.'
  }
};
