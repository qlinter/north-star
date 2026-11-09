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

// Only active data configuration is read; unrelated environment variables are ignored.
export function readStorageConfig(environment: NodeJS.ProcessEnv = process.env) {
  const result = StorageConfiguration.safeParse(environment);
  if (!result.success) throw new Error('Invalid local configuration');
  return { dataDirectory: path.resolve(result.data.NORTHSTAR_DATA_DIR) };
}

export function readNewsConfig(environment: NodeJS.ProcessEnv = process.env) {
  return {
    ...readStorageConfig(environment),
    enabled:
      environment.NORTHSTAR_DISABLE_WORKER !== '1' && environment.NORTHSTAR_DISABLE_NEWS !== '1',
  };
}
