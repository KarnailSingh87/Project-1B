import { IAnalyticsClientPort } from '../ports/analytics-client.port';
import { AnalyticsIngestBatchRequest, AnalyticsIngestResponse } from '../dto/analytics-ingest.dto';
import { logger } from '@/shared/logger';

export class MockAnalyticsClientAdapter implements IAnalyticsClientPort {
  public async ping(): Promise<{ status: 'connected' | 'disconnected'; latencyMs: number }> {
    const start = Date.now();
    await new Promise((resolve) => setTimeout(resolve, 20));
    return {
      status: 'connected',
      latencyMs: Date.now() - start
    };
  }

  public async ingestBatch(batch: AnalyticsIngestBatchRequest): Promise<AnalyticsIngestResponse> {
    logger.info(
      { batchId: batch.batchId, totalRecords: batch.totalRecords, correlationId: batch.correlationId },
      'Mock Analytics: Batch ingestion accepted'
    );

    // Simulate network latency
    await new Promise((resolve) => setTimeout(resolve, 50));

    return {
      batchId: batch.batchId,
      status: 'ACCEPTED',
      acceptedCount: batch.records.length,
      rejectedCount: 0,
      processedAt: new Date().toISOString()
    };
  }
}
