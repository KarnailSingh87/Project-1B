import pino from 'pino';
import { config } from '@/config';

const isDev = config.NODE_ENV === 'development';

export const logger = pino({
  level: config.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers["x-api-key"]',
      'req.headers["sap-client-secret"]',
      'req.headers["client-secret"]',
      'headers.authorization',
      'password',
      'clientSecret',
      'client_secret',
      'apiKey',
      'token'
    ],
    censor: '[REDACTED]'
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  transport: isDev
    ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:yyyy-mm-dd HH:MM:ss.l',
          ignore: 'pid,hostname'
        }
      }
    : undefined,
  base: {
    service: 'sap-financial-analytics-gateway',
    env: config.NODE_ENV
  }
});

export type Logger = typeof logger;

export function createChildLogger(bindings: Record<string, unknown>): Logger {
  return logger.child(bindings);
}
