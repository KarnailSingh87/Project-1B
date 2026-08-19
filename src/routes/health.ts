import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { checkDatabaseHealth } from '@/database/client';
import { config } from '@/config';

export const healthRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  // Comprehensive Health Endpoint
  fastify.get(
    '/health',
    {
      schema: {
        description: 'Comprehensive health check including database, adapters, and system metrics',
        tags: ['System'],
        summary: 'Detailed Health Check',
        response: {
          200: {
            type: 'object',
            properties: {
              status: { type: 'string', example: 'UP' },
              timestamp: { type: 'string', format: 'date-time' },
              uptimeSeconds: { type: 'number', example: 124.5 },
              version: { type: 'string', example: '1.0.0' },
              environment: { type: 'string', example: 'development' },
              components: {
                type: 'object',
                properties: {
                  database: {
                    type: 'object',
                    properties: {
                      status: { type: 'string' },
                      latencyMs: { type: 'number' },
                      error: { type: 'string', nullable: true }
                    }
                  },
                  sapAdapter: {
                    type: 'object',
                    properties: {
                      mode: { type: 'string', example: 'mock' },
                      status: { type: 'string', example: 'available' }
                    }
                  },
                  analyticsAdapter: {
                    type: 'object',
                    properties: {
                      mode: { type: 'string', example: 'mock' },
                      status: { type: 'string', example: 'available' }
                    }
                  }
                }
              },
              system: {
                type: 'object',
                properties: {
                  memoryUsageMB: {
                    type: 'object',
                    properties: {
                      rss: { type: 'number' },
                      heapTotal: { type: 'number' },
                      heapUsed: { type: 'number' }
                    }
                  },
                  nodeVersion: { type: 'string' }
                }
              }
            }
          }
        }
      }
    },
    async (_request, reply) => {
      const dbHealth = await checkDatabaseHealth();
      const mem = process.memoryUsage();

      const isHealthy = dbHealth.status === 'healthy';

      const responsePayload = {
        status: isHealthy ? 'UP' : 'DEGRADED',
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.floor(process.uptime()),
        version: '1.0.0',
        environment: config.NODE_ENV,
        components: {
          database: dbHealth,
          sapAdapter: {
            mode: config.SAP_USE_MOCK ? 'mock' : 'live',
            status: 'available'
          },
          analyticsAdapter: {
            mode: config.ANALYTICS_USE_MOCK ? 'mock' : 'live',
            status: 'available'
          }
        },
        system: {
          memoryUsageMB: {
            rss: Math.round((mem.rss / 1024 / 1024) * 100) / 100,
            heapTotal: Math.round((mem.heapTotal / 1024 / 1024) * 100) / 100,
            heapUsed: Math.round((mem.heapUsed / 1024 / 1024) * 100) / 100
          },
          nodeVersion: process.version
        }
      };

      return reply.status(200).send(responsePayload);
    }
  );

  // Liveness Probe (Kubernetes / Docker)
  fastify.get(
    '/health/liveness',
    {
      schema: {
        description: 'Liveness probe for container lifecycle management',
        tags: ['System'],
        summary: 'Liveness Probe',
        response: {
          200: {
            type: 'object',
            properties: {
              status: { type: 'string', example: 'ALIVE' }
            }
          }
        }
      }
    },
    async (_request, reply) => {
      return reply.status(200).send({ status: 'ALIVE' });
    }
  );

  // Readiness Probe (Kubernetes / Docker)
  fastify.get(
    '/health/readiness',
    {
      schema: {
        description: 'Readiness probe checking critical dependency availability',
        tags: ['System'],
        summary: 'Readiness Probe',
        response: {
          200: {
            type: 'object',
            properties: {
              status: { type: 'string', example: 'READY' },
              database: { type: 'string', example: 'healthy' }
            }
          },
          503: {
            type: 'object',
            properties: {
              status: { type: 'string', example: 'NOT_READY' },
              database: { type: 'string', example: 'unhealthy' }
            }
          }
        }
      }
    },
    async (_request, reply) => {
      const dbHealth = await checkDatabaseHealth();
      if (dbHealth.status !== 'healthy') {
        return reply.status(503).send({
          status: 'NOT_READY',
          database: 'unhealthy',
          details: dbHealth.error
        });
      }

      return reply.status(200).send({
        status: 'READY',
        database: 'healthy'
      });
    }
  );
};
