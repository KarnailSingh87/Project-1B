import { describe, it, expect } from 'vitest';
import { config } from '@/config';

describe('Configuration Module', () => {
  it('should load default environment configuration successfully', () => {
    expect(config).toBeDefined();
    expect(config.PORT).toBeTypeOf('number');
    expect(config.NODE_ENV).toBeDefined();
    expect(config.SAP_USE_MOCK).toBe(true);
    expect(config.ANALYTICS_USE_MOCK).toBe(true);
  });

  it('should have valid URL strings for SAP and Analytics endpoints', () => {
    expect(config.SAP_BASE_URL).toMatch(/^https?:\/\//);
    expect(config.ANALYTICS_BASE_URL).toMatch(/^https?:\/\//);
  });
});
