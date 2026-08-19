import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  // Database
  DATABASE_URL: z.string().default('postgresql://postgres:postgres@localhost:5432/sap_analytics_gateway?schema=public'),

  // Security
  CORS_ORIGIN: z.string().default('*'),
  API_RATE_LIMIT: z.coerce.number().default(100),

  // SAP S/4HANA Adapter Configuration
  SAP_USE_MOCK: z.enum(['true', 'false']).transform((val) => val === 'true').default('true'),
  SAP_BASE_URL: z.string().url().default('https://s4hana.internal.corp:44300'),
  SAP_OAUTH_TOKEN_URL: z.string().url().default('https://s4hana.internal.corp:44300/oauth/token'),
  SAP_CLIENT_ID: z.string().default('mock_sap_client_id'),
  SAP_CLIENT_SECRET: z.string().default('mock_sap_client_secret'),
  SAP_API_KEY: z.string().optional().default('mock_sap_api_key'),
  SAP_TIMEOUT_MS: z.coerce.number().default(15000),
  SAP_MAX_RETRIES: z.coerce.number().default(3),

  // Financial Analytics Platform Adapter Configuration
  ANALYTICS_USE_MOCK: z.enum(['true', 'false']).transform((val) => val === 'true').default('true'),
  ANALYTICS_BASE_URL: z.string().url().default('https://analytics.internal.corp/api/v1'),
  ANALYTICS_OAUTH_TOKEN_URL: z.string().url().default('https://analytics.internal.corp/oauth2/v2.0/token'),
  ANALYTICS_CLIENT_ID: z.string().default('mock_analytics_client_id'),
  ANALYTICS_CLIENT_SECRET: z.string().default('mock_analytics_client_secret'),
  ANALYTICS_TIMEOUT_MS: z.coerce.number().default(15000),
  ANALYTICS_MAX_RETRIES: z.coerce.number().default(3),

  // Integration Settings
  BATCH_SIZE: z.coerce.number().default(250),
  IDEMPOTENCY_TTL_HOURS: z.coerce.number().default(72),
  CIRCUIT_BREAKER_FAILURE_THRESHOLD: z.coerce.number().default(5),
  CIRCUIT_BREAKER_RESET_TIMEOUT_MS: z.coerce.number().default(30000),
});

export type EnvConfig = z.infer<typeof envSchema>;

function validateConfig(): EnvConfig {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    console.error('❌ FATAL: Invalid environment variable configuration:');
    console.error(JSON.stringify(parsed.error.format(), null, 2));
    throw new Error('Environment configuration validation failed');
  }

  return parsed.data;
}

export const config = validateConfig();
