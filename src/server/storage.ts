import 'server-only';
import Database from 'better-sqlite3';

import { dayMs } from '../shared/calendar.ts';
import type { StorageOverview } from '../shared/storage.ts';
import { lstat, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { createStorageBackup } from './db/backup.ts';
import { readStorageConfig } from './config.ts';

async function verificationDate(hash: string) {
  try {
    const file = path.resolve('.local/validation/restore-checks', hash + '.json');
    const bytes = await size(file);
    if (!bytes || bytes > 1024) return null;
    const receipt = JSON.parse(await readFile(file, 'utf8'));
    if (
      receipt.status === 'passed' &&
      receipt.file_sha256 === hash &&
      new Date(receipt.verified_at).toISOString() === receipt.verified_at
    )
      return receipt.verified_at as string;
  } catch {
    /* No usable receipt. */
  }
  return null;
}

function revisionCount(file: string): number | null {
  try {
    const db = new Database(file, { readonly: true, fileMustExist: true, timeout: 250 });
    try {
      return db.prepare('SELECT count(*) FROM research_notes').pluck().get() as number;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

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
        return {
          created: value.created_at as string,
          bytes,
          verifiedAt: await verificationDate(value.file_sha256),
          revisions:
            Number.isSafeInteger(value.records?.research_notes) && value.records.research_notes >= 0
              ? (value.records.research_notes as number)
              : null,
        };
    } catch {
      /* Present interrupted or unreadable backups separately. */
    }
  }
  return { created: null, bytes, verifiedAt: null, revisions: null };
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
    const count = database ? revisionCount(file) : null;
    const prior = backup ? backup.revisions : 0;
    return {
      extraRevisions: count !== null && prior !== null && count >= prior ? count - prior : null,
      database,
      wal,
      shared,
      backup: backup && {
        created: backup.created,
        bytes: backup.bytes,
        verifiedAt: backup.verifiedAt,
      },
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
