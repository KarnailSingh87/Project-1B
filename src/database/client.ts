import { PrismaClient } from '@prisma/client';
import { logger } from '@/shared/logger';
import { config } from '@/config';

let prismaInstance: PrismaClient | null = null;

export function getPrismaClient(): PrismaClient {
  if (!prismaInstance) {
    prismaInstance = new PrismaClient({
      log: config.LOG_LEVEL === 'debug' || config.LOG_LEVEL === 'trace'
        ? [
            { emit: 'event', level: 'query' },
            { emit: 'event', level: 'error' },
            { emit: 'event', level: 'info' },
            { emit: 'event', level: 'warn' }
          ]
        : [{ emit: 'event', level: 'error' }]
    });

    // Logging database events
    if (config.LOG_LEVEL === 'debug' || config.LOG_LEVEL === 'trace') {
      // @ts-expect-error - Prisma typed events
      prismaInstance.$on('query', (e: { query: string; duration: number; params: string }) => {
        logger.debug({ query: e.query, durationMs: e.duration, params: e.params }, 'Prisma Query Executed');
      });
    }

    // @ts-expect-error - Prisma typed events
    prismaInstance.$on('error', (e: { message: string }) => {
      logger.error({ error: e.message }, 'Prisma Client Error');
    });
  }

  return prismaInstance;
}

export const prisma = getPrismaClient();

export async function checkDatabaseHealth(): Promise<{ status: 'healthy' | 'unhealthy'; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    // Execute a simple ping query
    await prisma.$queryRawUnsafe('SELECT 1');
    return {
      status: 'healthy',
      latencyMs: Date.now() - start
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    logger.warn({ error: errorMsg }, 'Database health check failed');
    return {
      status: 'unhealthy',
      latencyMs: Date.now() - start,
      error: errorMsg
    };
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    logger.info('Database client disconnected cleanly');
  }
}
