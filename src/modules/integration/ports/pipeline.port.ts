import { SapExtractionQuery } from '@/modules/sap';

export interface PipelineExecutionOptions {
  correlationId: string;
  query: SapExtractionQuery;
  dryRun?: boolean;
}

export interface PipelineExecutionResult {
  executionId: string;
  correlationId: string;
  status: 'COMPLETED' | 'FAILED' | 'PARTIALLY_COMPLETED';
  extractedCount: number;
  transformedCount: number;
  ingestedCount: number;
  failedCount: number;
  durationMs: number;
  startedAt: string;
  finishedAt: string;
  error?: string;
}

export interface IIntegrationPipelinePort {
  execute(options: PipelineExecutionOptions): Promise<PipelineExecutionResult>;
}
