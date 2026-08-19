import { SapJournalEntryHeader } from '@/modules/sap';
import { AnalyticsFinancialRecord } from '@/modules/analytics';

export interface TransformationResult {
  records: AnalyticsFinancialRecord[];
  transformationErrors: Array<{ documentNumber: string; reason: string }>;
}

export interface ITransformerPort {
  transformSapToAnalytics(
    sapHeaders: SapJournalEntryHeader[],
    options?: { targetCurrency?: string }
  ): Promise<TransformationResult>;
}
