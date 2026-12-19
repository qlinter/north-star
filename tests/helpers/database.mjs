import Database from 'better-sqlite3';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';

const testRoot = path.resolve(import.meta.dirname, '../../.local/tests');
export function withTestDatabase(run) {
  return temporaryDatabase(run, 'isolated.sqlite');
}
async function temporaryDatabase(run, filename) {
  await mkdir(testRoot, { recursive: true });
  const directory = await mkdtemp(path.join(testRoot, 'db-'));
  let database;
  try {
    database = new Database(path.join(directory, filename));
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

// Exercise routes with their normal filename, always in a freshly created test directory.
export function withAppDatabase(run, options = {}) {
  return temporaryDatabase(async (db, directory) => {
    const environment = { ...options, NORTHSTAR_DATA_DIR: directory };
    const original = new Map(Object.keys(environment).map((key) => [key, process.env[key]]));
    try {
      Object.assign(process.env, environment);
      return await run(db, directory);
    } finally {
      for (const [key, value] of original) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  }, 'northstar.sqlite');
}
