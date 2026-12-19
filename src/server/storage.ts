import 'server-only';
import { dayMs } from '../shared/calendar.ts';
import type { StorageOverview } from '../shared/storage.ts';
import { lstat, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { createStorageBackup } from './db/backup.ts';
import { readStorageConfig } from './config.ts';

async function size(file: string) {
  try {
    const status = await lstat(file);
    return status.isFile() ? status.size : 0;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0;
    throw error;
  }
}

async function latestBackup(root: string) {
  let folders;
  try {
    folders = await readdir(root, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  const newest = folders
    .filter((entry) => entry.isDirectory() && entry.name.startsWith('manual-'))
    .map((entry) => entry.name)
    .sort()
    .at(-1);
  if (!newest) return null;
  const file = path.join(root, newest, 'northstar.sqlite');
  const bytes = await size(file);
  const metadata = file + '.json';
  const length = await size(metadata);
  if (bytes && length && length < 65536) {
    try {
      const value = JSON.parse(await readFile(metadata, 'utf8'));
      if (
        value.kind === 'manual' &&
        value.format_version === 1 &&
        value.integrity === 'ok' &&
        value.foreign_key_errors === 0 &&
        typeof value.created_at === 'string' &&
        new Date(value.created_at).toISOString() === value.created_at &&
        /^[a-f0-9]{64}$/.test(value.file_sha256)
      )
        return { created: value.created_at as string, bytes };
    } catch {
      /* Present interrupted or unreadable backups separately. */
    }
  }
  return { created: null, bytes };
}

export async function readStorageOverview() {
  try {
    const directory = readStorageConfig().dataDirectory;
    const file = path.join(directory, 'northstar.sqlite');
    const [database, wal, shared, backup] = await Promise.all([
      size(file),
      size(file + '-wal'),
      size(file + '-shm'),
      latestBackup(path.join(directory, 'backups')),
    ]);
    return {
      database,
      wal,
      shared,
      backup,
      overdue: !backup?.created || Date.now() - Date.parse(backup.created) > 30 * dayMs,
    };
  } catch {
    return null;
  }
}

let active: Promise<StorageOverview> | undefined;
export function backupStorage() {
  active ??= createStorageBackup(readStorageConfig().dataDirectory)
    .then(readStorageOverview)
    .finally(() => {
      active = undefined;
    });
  return active;
}
