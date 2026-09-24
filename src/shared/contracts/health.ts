import { z } from 'zod';
import { Timestamp } from './primitives.ts';

export const Health = z.strictObject({
  app: z.literal('northstar'),
  stage: z.enum(['foundation', 'live-data']),
  checked_at: Timestamp,
  storage: z.strictObject({
    state: z.enum(['not_initialized', 'unavailable', 'ready']),
    driver: z.enum(['ok', 'unavailable']),
    issue: z
      .enum([
        'CONFIG_INVALID',
        'SCHEMA_UNSUPPORTED',
        'SCHEMA_INCOMPLETE',
        'DATABASE_UNAVAILABLE',
        'DATABASE_ERROR',
      ])
      .nullable(),
    message: z.string(),
  }),
  ingestion: z.enum(['not_started', 'worker_online', 'worker_offline']),
  observations: z.number().int().nonnegative(),
  model: z.strictObject({
    provider: z.literal('deepseek'),
    key_configured: z.boolean(),
    model_configured: z.boolean(),
    configuration_valid: z.boolean(),
    calls_enabled: z.literal(false),
  }),
});
