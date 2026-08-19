import { z } from 'zod';

export const AnalyticsFinancialRecordSchema = z.object({
  id: z.string(),
  sourceSystem: z.literal('SAP_S4HANA'),
  companyCode: z.string(),
  accountingDocument: z.string(),
  fiscalYear: z.string(),
  postingDate: z.string(),
  glAccount: z.string(),
  debitAmountUSD: z.number().nonnegative(),
  creditAmountUSD: z.number().nonnegative(),
  netAmountUSD: z.number(),
  currency: z.string().length(3),
  costCenter: z.string().optional(),
  profitCenter: z.string().optional(),
  segment: z.string().optional(),
  lineDescription: z.string().optional(),
  extractedAt: z.string().datetime(),
  checksumSha256: z.string()
});

export const AnalyticsIngestBatchRequestSchema = z.object({
  batchId: z.string(),
  correlationId: z.string(),
  totalRecords: z.number().int().positive(),
  records: z.array(AnalyticsFinancialRecordSchema)
});

export type AnalyticsFinancialRecord = z.infer<typeof AnalyticsFinancialRecordSchema>;
export type AnalyticsIngestBatchRequest = z.infer<typeof AnalyticsIngestBatchRequestSchema>;

export interface AnalyticsIngestResponse {
  batchId: string;
  status: 'ACCEPTED' | 'REJECTED' | 'PARTIALLY_ACCEPTED';
  acceptedCount: number;
  rejectedCount: number;
  processedAt: string;
  errors?: Array<{ recordId: string; reason: string }>;
}
