import { z } from 'zod';

export const SapJournalEntryItemSchema = z.object({
  ItemNumber: z.string(),
  GLAccount: z.string(),
  AmountInTransactionCurrency: z.number(),
  TransactionCurrency: z.string().length(3),
  AmountInCompanyCodeCurrency: z.number(),
  CompanyCodeCurrency: z.string().length(3),
  DebitCreditCode: z.enum(['S', 'H']), // S = Debit (Soll), H = Credit (Haben)
  CostCenter: z.string().optional(),
  ProfitCenter: z.string().optional(),
  Segment: z.string().optional(),
  ItemText: z.string().optional()
});

export const SapJournalEntryHeaderSchema = z.object({
  CompanyCode: z.string().min(1).max(4),
  AccountingDocument: z.string(),
  FiscalYear: z.string().length(4),
  DocumentType: z.string().max(2),
  DocumentDate: z.string(),
  PostingDate: z.string(),
  AccountingDocumentHeaderText: z.string().optional(),
  CreatedByUser: z.string(),
  Items: z.array(SapJournalEntryItemSchema)
});

export const SapExtractionQuerySchema = z.object({
  companyCode: z.string().min(1).max(4).default('1000'),
  fiscalYear: z.string().length(4).default(new Date().getFullYear().toString()),
  postingDateFrom: z.string().optional(),
  postingDateTo: z.string().optional(),
  deltaToken: z.string().optional(),
  pageSize: z.coerce.number().min(1).max(1000).default(100),
  pageSkip: z.coerce.number().min(0).default(0)
});

export type SapJournalEntryItem = z.infer<typeof SapJournalEntryItemSchema>;
export type SapJournalEntryHeader = z.infer<typeof SapJournalEntryHeaderSchema>;
export type SapExtractionQuery = z.infer<typeof SapExtractionQuerySchema>;

export interface SapExtractionResult {
  records: SapJournalEntryHeader[];
  totalCount: number;
  hasMore: boolean;
  nextDeltaToken?: string;
  nextSkip?: number;
}
