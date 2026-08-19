import { buildApp } from './app';
import { config } from '@/config';
import { logger } from '@/shared/logger';
import { disconnectDatabase } from '@/database/client';

async function main(): Promise<void> {
  const app = await buildApp();

  // Graceful shutdown handler
  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Received termination signal. Starting graceful shutdown...');
    try {
      await app.close();
      await disconnectDatabase();
      logger.info('Gateway shutdown completed cleanly.');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'Error occurred during graceful shutdown');
      process.exit(1);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  try {
    const address = await app.listen({
      port: config.PORT,
      host: config.HOST
    });

    logger.info(`🚀 SAP Financial Analytics Integration Gateway started at ${address}`);
    logger.info(`📖 Swagger UI Documentation available at ${address}/docs`);
    logger.info(`🩺 Health Check endpoint available at ${address}/api/v1/health`);
  } catch (err) {
    logger.fatal({ err }, 'Failed to start Gateway application');
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== 'test') {
  main().catch((err) => {
    logger.fatal({ err }, 'Unhandled fatal startup error');
    process.exit(1);
  });
}
