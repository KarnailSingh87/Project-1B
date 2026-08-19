import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import sensible from '@fastify/sensible';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { config } from '@/config';
import { correlationIdHook } from '@/middleware/correlation-id';
import { globalErrorHandler } from '@/middleware/error-handler';
import { apiRoutes } from '@/routes';
import { logger } from '@/shared/logger';

export async function buildApp() {
  const app = Fastify({
    loggerInstance: logger,
    requestIdHeader: 'x-request-id',
    trustProxy: true
  });

  // 1. Security & Utilities Plugins
  await app.register(cors, {
    origin: config.CORS_ORIGIN === '*' ? true : config.CORS_ORIGIN.split(','),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-correlation-id', 'x-request-id', 'x-api-key']
  });

  await app.register(helmet, {
    contentSecurityPolicy: false // Allows Swagger UI to render assets cleanly
  });

  await app.register(sensible);

  // 2. Correlation ID Hook (Pre-handler)
  app.addHook('onRequest', correlationIdHook);

  // 3. OpenAPI 3.1 & Swagger UI Setup
  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Project 1B: SAP Financial Analytics Integration Gateway API',
        description: 'Enterprise API Gateway connecting SAP S/4HANA ERP with a Financial Analytics Platform. Features automated extraction, pagination, transformation, idempotency, batch ingestion, and audit trails.',
        version: '1.0.0',
        contact: {
          name: 'Enterprise Integration Architecture Team',
          email: 'integration-core@enterprise.corp'
        }
      },
      servers: [
        {
          url: `http://${config.HOST === '0.0.0.0' ? 'localhost' : config.HOST}:${config.PORT}`,
          description: 'Current Gateway Server'
        }
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'OAuth 2.0 Bearer Token'
          },
          apiKeyAuth: {
            type: 'apiKey',
            in: 'header',
            name: 'x-api-key',
            description: 'Gateway API Key for Service-to-Service Ingestion'
          }
        }
      },
      tags: [
        { name: 'System', description: 'System health, liveness, and readiness probes' },
        { name: 'SAP Extraction', description: 'SAP S/4HANA OData extraction and sync endpoints' },
        { name: 'Analytics Ingest', description: 'Financial Analytics ingestion pipeline triggers' },
        { name: 'Jobs', description: 'Integration batch jobs and execution management' },
        { name: 'Audit', description: 'Audit trails and compliance verification logs' }
      ]
    }
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: true
    },
    staticCSP: true,
    transformStaticCSP: (header) => header
  });

  // 4. Centralized Global Error Handler
  app.setErrorHandler(globalErrorHandler);

  // 5. Register Root / Health / API Routes
  app.get('/', async (_req, reply) => {
    return reply.redirect('/docs');
  });

  await app.register(apiRoutes, { prefix: '/api/v1' });

  return app;
}
