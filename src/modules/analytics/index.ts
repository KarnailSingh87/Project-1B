import { config } from '@/config';
import { IAnalyticsClientPort } from './ports/analytics-client.port';
import { MockAnalyticsClientAdapter } from './adapters/mock-analytics-client';

export * from './ports/analytics-client.port';
export * from './dto/analytics-ingest.dto';
export * from './adapters/mock-analytics-client';

export function getAnalyticsClient(): IAnalyticsClientPort {
  if (config.ANALYTICS_USE_MOCK) {
    return new MockAnalyticsClientAdapter();
  }
  return new MockAnalyticsClientAdapter();
}
