import { SapExtractionQuery, SapExtractionResult } from '../dto/sap-extraction.dto';

export interface ISapClientPort {
  /**
   * Validates connectivity and credentials with SAP S/4HANA
   */
  ping(): Promise<{ status: 'connected' | 'disconnected'; latencyMs: number }>;

  /**
   * Authenticates against SAP OAuth2 / Client Credentials endpoint
   */
  authenticate(): Promise<{ accessToken: string; expiresInSeconds: number }>;

  /**
   * Extracts General Ledger / Journal Entry data with pagination & delta support
   */
  extractJournalEntries(query: SapExtractionQuery): Promise<SapExtractionResult>;
}
