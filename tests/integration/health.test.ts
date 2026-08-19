import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { FastifyInstance } from 'fastify';
import { buildApp } from '@/app';

describe('Health & Documentation Integration Endpoints', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health should return HTTP 200 with system & adapter health report', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/health'
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body).toHaveProperty('status');
    expect(body).toHaveProperty('timestamp');
    expect(body).toHaveProperty('uptimeSeconds');
    expect(body).toHaveProperty('version');
    expect(body.components).toHaveProperty('sapAdapter');
    expect(body.components.sapAdapter.mode).toBe('mock');
    expect(body.components.analyticsAdapter.mode).toBe('mock');
    expect(body.components.database).toBeDefined();
  });

  it('GET /api/v1/health/liveness should return 200 ALIVE', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/health/liveness'
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.body);
    expect(body.status).toBe('ALIVE');
  });

  it('Correlation ID should be reflected in response headers', async () => {
    const customCorrelationId = 'test-corr-id-9999';
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/health/liveness',
      headers: {
        'x-correlation-id': customCorrelationId
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['x-correlation-id']).toBe(customCorrelationId);
  });

  it('Swagger UI documentation should be accessible at /docs', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/docs/static/index.html'
    });

    // Fastify swagger-ui static files or main redirect
    expect([200, 302, 301]).toContain(response.statusCode);
  });

  it('Root URL / should redirect to /docs', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/'
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe('/docs');
  });
});
