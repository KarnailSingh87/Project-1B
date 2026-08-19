import { ISapClientPort } from '../ports/sap-client.port';
import { SapExtractionQuery, SapExtractionResult, SapJournalEntryHeader } from '../dto/sap-extraction.dto';
import { logger } from '@/shared/logger';

export class MockSapClientAdapter implements ISapClientPort {
  private readonly datasetSize = 350;

  public async ping(): Promise<{ status: 'connected' | 'disconnected'; latencyMs: number }> {
    const start = Date.now();
    await new Promise((resolve) => setTimeout(resolve, 30));
    return {
      status: 'connected',
      latencyMs: Date.now() - start
    };
  }

  public async authenticate(): Promise<{ accessToken: string; expiresInSeconds: number }> {
    logger.debug('Mock SAP: Simulating OAuth 2.0 client credentials token grant');
    return {
      accessToken: `mock_sap_bearer_token_${Date.now()}`,
      expiresInSeconds: 3600
    };
  }

  public async extractJournalEntries(query: SapExtractionQuery): Promise<SapExtractionResult> {
    const pageSize = query.pageSize || 100;
    const skip = query.pageSkip || 0;

    logger.info(
      { companyCode: query.companyCode, fiscalYear: query.fiscalYear, pageSize, skip },
      'Mock SAP: Extracting Journal Entries (OData v4 simulation)'
    );

    const generatedRecords: SapJournalEntryHeader[] = [];
    const countToGenerate = Math.min(pageSize, Math.max(0, this.datasetSize - skip));

    for (let i = 0; i < countToGenerate; i++) {
      const docIndex = skip + i + 1;
      const docNumber = `100000${String(docIndex).padStart(4, '0')}`;
      const amount = Number((Math.random() * 50000 + 100).toFixed(2));

      generatedRecords.push({
        CompanyCode: query.companyCode,
        AccountingDocument: docNumber,
        FiscalYear: query.fiscalYear,
        DocumentType: 'SA',
        DocumentDate: new Date().toISOString().split('T')[0],
        PostingDate: new Date().toISOString().split('T')[0],
        AccountingDocumentHeaderText: `Monthly Accrual Batch Doc #${docNumber}`,
        CreatedByUser: 'BATCH_JOB_USER',
        Items: [
          {
            ItemNumber: '001',
            GLAccount: '0000400000',
            AmountInTransactionCurrency: amount,
            TransactionCurrency: 'USD',
            AmountInCompanyCodeCurrency: amount,
            CompanyCodeCurrency: 'USD',
            DebitCreditCode: 'S',
            CostCenter: 'CC_FIN_01',
            ProfitCenter: 'PC_CORP_01',
            Segment: 'SEG_GLOBAL',
            ItemText: 'Operational expense entry'
          },
          {
            ItemNumber: '002',
            GLAccount: '0000100000',
            AmountInTransactionCurrency: amount,
            TransactionCurrency: 'USD',
            AmountInCompanyCodeCurrency: amount,
            CompanyCodeCurrency: 'USD',
            DebitCreditCode: 'H',
            CostCenter: 'CC_FIN_01',
            ProfitCenter: 'PC_CORP_01',
            Segment: 'SEG_GLOBAL',
            ItemText: 'Cash clearing offset'
          }
        ]
      });
    }

    const hasMore = skip + countToGenerate < this.datasetSize;

    return {
      records: generatedRecords,
      totalCount: this.datasetSize,
      hasMore,
      nextSkip: hasMore ? skip + countToGenerate : undefined,
      nextDeltaToken: hasMore ? `delta_tk_${skip + countToGenerate}` : undefined
    };
  }
}
