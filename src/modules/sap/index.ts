import { config } from '@/config';
import { ISapClientPort } from './ports/sap-client.port';
import { MockSapClientAdapter } from './adapters/mock-sap-client';

export * from './ports/sap-client.port';
export * from './dto/sap-extraction.dto';
export * from './adapters/mock-sap-client';

export function getSapClient(): ISapClientPort {
  if (config.SAP_USE_MOCK) {
    return new MockSapClientAdapter();
  }
  // When live adapter is configured in subsequent phase, return LiveSapClientAdapter(config)
  return new MockSapClientAdapter();
}
