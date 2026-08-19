export type ReconciliationDimension = 'COMPLETENESS' | 'ACCURACY' | 'TIMELINESS' | 'CONSISTENCY';

export type DQRuleCategory =
  | 'NULL_CHECK'
  | 'FORMAT_VALIDATION'
  | 'RANGE_CHECK'
  | 'REFERENTIAL_INTEGRITY'
  | 'CROSS_FIELD_VALIDATION'
  | 'BUSINESS_RULE'
  | 'RECONCILIATION';

export interface DataQualityRuleDefinition {
  ruleId: string;
  domain: string;
  entity: string;
  fields: string[];
  ruleDescription: string;
  category: DQRuleCategory;
  validationLogic: string;
  severity: 'P1' | 'P2' | 'P3' | 'P4';
  failureAction: string;
  errorMapping: string; // e.g. "ERR-DQ-001", "ERR-RECON-001"
  owner: string;
}

export interface DimensionEvaluationResult {
  status: 'PASSED' | 'FAILED' | 'WARNING';
  metricName: string;
  calculatedValue: number | string | boolean;
  expectedValue: number | string | boolean;
  tolerance: string;
  variance?: number;
  details?: Record<string, unknown>;
}

export interface ReconciliationBreakItem {
  entityId: string;
  entityType: string;
  breakType: 'COUNT_MISMATCH' | 'CHECKSUM_VARIANCE' | 'REFERENTIAL_INTEGRITY' | 'DQ_RULE_BREACH';
  errorId: string;
  description: string;
  sourceValue?: unknown;
  targetValue?: unknown;
  remediationAction: string;
}

export interface BatchReconciliationReport {
  reportType: 'BATCH_RECONCILIATION_REPORT';
  runId: string;
  correlationId: string;
  jobCode: string;
  timestamp: string;
  sourceSystem: string;
  targetSystem: string;
  metrics: {
    sourceCount: number;
    targetCount: number;
    differenceCount: number;
    sourceControlSumUSD: number;
    targetControlSumUSD: number;
    controlSumDifferenceUSD: number;
    sourcePayloadHash: string;
    targetPayloadHash: string;
    durationSeconds: number;
  };
  dimensionResults: {
    completeness: DimensionEvaluationResult;
    accuracy: DimensionEvaluationResult;
    timeliness: DimensionEvaluationResult;
    consistency: DimensionEvaluationResult;
  };
  exceptions: ReconciliationBreakItem[];
  status: 'RECONCILED' | 'UNRECONCILED' | 'PARTIALLY_RECONCILED';
}

export interface DailyReconciliationDashboard {
  dashboardDate: string; // YYYY-MM-DD
  totalReconciliations: number;
  passedCount: number;
  failedCount: number;
  passRatePercentage: number;
  exceptionsCount: number;
  openBreaksCount: number;
  agingBreakdown: {
    under4Hours: number;
    between4And24Hours: number;
    over24Hours: number;
  };
  trend30DayAveragePassRate: number;
  dataQualityFailuresByRule: Array<{ ruleId: string; failureCount: number }>;
}

export interface MonthlyAuditReport {
  reportMonth: string; // YYYY-MM
  generatedAt: string;
  totalBatchRuns: number;
  totalVolumeExtracted: number;
  totalVolumeIngested: number;
  totalExceptionsRaised: number;
  totalExceptionsResolved: number;
  resolutionRatePercentage: number;
  manualInterventionsCount: number;
  outstandingIssuesCount: number;
  cryptographicAuditHash: string;
  auditTrailSummary: Array<{
    correlationId: string;
    action: string;
    timestamp: string;
    actor: string;
    status: string;
  }>;
}
