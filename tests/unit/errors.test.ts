import { describe, it, expect } from 'vitest';
import { ValidationError, AuthenticationError, SapAdapterError, AnalyticsAdapterError } from '@/shared/errors';

describe('Domain Errors Hierarchy', () => {
  it('should correctly construct ValidationError with RFC 7807 problem details', () => {
    const error = new ValidationError('Invalid company code', { field: 'companyCode' });
    expect(error.statusCode).toBe(400);
    expect(error.errorCode).toBe('VALIDATION_ERROR');

    const problem = error.toProblemDetails('/api/v1/jobs', 'corr-123');
    expect(problem.status).toBe(400);
    expect(problem.title).toBe('ValidationError');
    expect(problem.detail).toBe('Invalid company code');
    expect(problem.correlationId).toBe('corr-123');
    expect(problem.errors).toEqual({ field: 'companyCode' });
  });

  it('should construct AuthenticationError with 401 status', () => {
    const error = new AuthenticationError('Invalid OAuth token');
    expect(error.statusCode).toBe(401);
    expect(error.errorCode).toBe('AUTHENTICATION_FAILED');
  });

  it('should construct SapAdapterError with 502 status', () => {
    const error = new SapAdapterError('SAP S/4HANA OData endpoint unavailable');
    expect(error.statusCode).toBe(502);
    expect(error.errorCode).toBe('SAP_INTEGRATION_ERROR');
  });

  it('should construct AnalyticsAdapterError with 502 status', () => {
    const error = new AnalyticsAdapterError('Financial Analytics platform batch ingestion timed out');
    expect(error.statusCode).toBe(502);
    expect(error.errorCode).toBe('ANALYTICS_INTEGRATION_ERROR');
  });
});
