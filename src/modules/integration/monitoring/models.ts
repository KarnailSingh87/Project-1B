export interface DashboardPanelDefinition {
  panelId: string;
  panelName: string;
  purpose: string;
  dataSource: 'Prometheus' | 'PostgreSQL' | 'Elasticsearch';
  metrics: string;
  queryAggregation: string;
  refreshInterval: string;
  warningThreshold: string;
  criticalThreshold: string;
  visualization: 'Stat' | 'Time Series' | 'Gauge' | 'Bar Chart' | 'Pie Chart' | 'Table' | 'Heatmap';
  drillDown: string;
}

export interface StructuredLogEnvelope {
  correlation_id: string;
  timestamp: string; // ISO-8601
  level: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace';
  service_name: string;
  environment: string;
  component: string;
  action: string;
  job_id: string;
  business_key: string;
  duration_ms: number;
  status: 'SUCCESS' | 'FAILURE' | 'WARNING' | 'IN_PROGRESS';
  error_details: {
    error_id?: string;
    error_class?: string;
    error_code?: string;
    message?: string;
    stack?: string | null;
  } | null;
  http_context: {
    method: string;
    url: string;
    status_code: number;
    client_ip?: string;
  } | null;
  actor: string;
}

export interface AlertRuleDefinition {
  alertId: string;
  name: string;
  triggerCondition: string;
  metric: string;
  threshold: string;
  severity: 'P1' | 'P2' | 'P3' | 'P4';
  notificationChannel: string;
  recipient: string;
  sla: string;
  automatedAction: string;
  recoveryCondition: string;
}
