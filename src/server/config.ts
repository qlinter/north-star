import 'server-only';
import path from 'node:path';
import { z } from 'zod';

export function readDataKeys(environment: NodeJS.ProcessEnv = process.env) {
  return {
    cmc: environment.COINMARKETCAP_API_KEY?.trim() ?? '',
    glass: environment.COINGLASS_API_KEY?.trim() ?? '',
    gecko: environment.COINGECKO_DEMO_API_KEY?.trim() ?? '',
  };
}

const StorageConfiguration = z.object({
  NORTHSTAR_DATA_DIR: z.string().trim().min(1).default('.local/northstar'),
});

// Quote storage must remain usable when the optional, inactive model is misconfigured.
export function readStorageConfig(environment: NodeJS.ProcessEnv = process.env) {
  const result = StorageConfiguration.safeParse(environment);
  if (!result.success) throw new Error('Invalid local configuration');
  return { dataDirectory: path.resolve(result.data.NORTHSTAR_DATA_DIR) };
}

const Configuration = StorageConfiguration.extend({
  DEEPSEEK_API_KEY: z.string().default(''),
  DEEPSEEK_MODEL: z
    .string()
    .trim()
    .max(96)
    .regex(/^[a-zA-Z0-9._/-]*$/)
    .default(''),
  DEEPSEEK_BASE_URL: z
    .enum(['https://api.deepseek.com', 'https://api.deepseek.com/v1'])
    .default('https://api.deepseek.com'),
});

export function readServerConfig(environment: NodeJS.ProcessEnv = process.env) {
  const result = Configuration.safeParse(environment);
  if (!result.success)
    return {
      ok: false as const,
      fields: [...new Set(result.error.issues.map((issue) => String(issue.path[0])))],
    };
  return {
    ok: true as const,
    dataDirectory: path.resolve(result.data.NORTHSTAR_DATA_DIR),
    deepseek: {
      apiKey: result.data.DEEPSEEK_API_KEY.trim(),
      model: result.data.DEEPSEEK_MODEL,
      baseUrl: result.data.DEEPSEEK_BASE_URL,
    },
  };
}

export function publicConfiguration(environment: NodeJS.ProcessEnv = process.env) {
  const config = readServerConfig(environment);
  return {
    provider: 'deepseek' as const,
    key_configured: Boolean(environment.DEEPSEEK_API_KEY?.trim()),
    model_configured: Boolean(environment.DEEPSEEK_MODEL?.trim()),
    configuration_valid: config.ok,
    calls_enabled: false as const,
  };
}
