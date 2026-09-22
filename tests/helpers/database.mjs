import Database from 'better-sqlite3';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';

const testRoot = path.resolve(import.meta.dirname, '../../.local/tests');
export async function withTestDatabase(run) {
  await mkdir(testRoot, { recursive: true });
  const directory = await mkdtemp(path.join(testRoot, 'db-'));
  let database;
  try {
    database = new Database(path.join(directory, 'isolated.sqlite'));
    database.pragma('foreign_keys = ON');
    database.pragma('journal_mode = WAL');
    database.pragma('busy_timeout = 1000');
    return await run(database, directory);
  } finally {
    database?.close();
    // Only the freshly created child directory can be removed; never the app data path.
    if (path.dirname(path.resolve(directory)) !== testRoot)
      throw new Error('Unsafe test cleanup path');
    await rm(directory, { recursive: true, force: true });
  }
}
