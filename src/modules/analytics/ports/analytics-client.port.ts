import { AnalyticsIngestBatchRequest, AnalyticsIngestResponse } from '../dto/analytics-ingest.dto';

export interface IAnalyticsClientPort {
  /**
   * Validates connectivity and authentication status with Analytics Platform
   */
  ping(): Promise<{ status: 'connected' | 'disconnected'; latencyMs: number }>;

  /**
   * Submits a normalized and deduplicated batch of financial records to the Analytics Platform
   */
  ingestBatch(batch: AnalyticsIngestBatchRequest): Promise<AnalyticsIngestResponse>;
}
