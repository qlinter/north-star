import 'server-only';
import Database from 'better-sqlite3';
import { mkdirSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createHash, randomBytes } from 'node:crypto';
import path from 'node:path';
import { checkRequestRecords } from './request-records.ts';
import { hasSchema, supportedBackupSchema } from './schema.ts';

export const hash = (bytes: string | Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

export class BackupError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export function inspectDatabase(filename: string) {
  const db = new Database(filename, { readonly: true, fileMustExist: true });
  try {
    db.pragma('busy_timeout = 5000');
    return db.transaction(() => {
      const schema = db.pragma('user_version', { simple: true });
      if (!supportedBackupSchema(schema)) throw new BackupError('UNSUPPORTED_SCHEMA');
      if (!hasSchema(db, schema)) throw new BackupError('SCHEMA_INCOMPLETE');
      if (
        db.pragma('integrity_check', { simple: true }) !== 'ok' ||
        (db.pragma('foreign_key_check') as unknown[]).length
      )
        throw new BackupError('DATABASE_INTEGRITY_FAILED');
      const names = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        )
        .pluck()
        .all() as string[];
      try {
        checkRequestRecords(db, schema);
      } catch {
        throw new BackupError('REQUEST_REFERENCE_FAILED');
      }
      const records = Object.fromEntries(
        names.map((name) => [
          name,
          db
            .prepare(`SELECT COUNT(*) AS n FROM "${name.replaceAll('"', '""')}"`)
            .pluck()
            .get() as number,
        ]),
      );
      return {
        schema,
        integrity: 'ok',
        foreign_key_errors: 0,
        serialized_sha256: hash(db.serialize()),
        records,
      };
    })();
  } finally {
    db.close();
  }
}

// The only source connection is read-only; SQLite's backup API includes committed WAL pages.
export async function createStorageBackup(
  dataDirectory: string,
  backupRoot = path.join(dataDirectory, 'backups'),
) {
  const source = path.resolve(dataDirectory, 'northstar.sqlite');
  const db = new Database(source, { readonly: true, fileMustExist: true });
  try {
    db.pragma('busy_timeout = 5000');
    if (!supportedBackupSchema(db.pragma('user_version', { simple: true })))
      throw new BackupError('UNSUPPORTED_SCHEMA');
    await mkdir(backupRoot, { recursive: true });
    // SQLite on Windows needs room for its own journal suffix. mkdtemp creates
    // the directory exclusively and keeps the sortable timestamp without a long UUID.
    const stamp = new Date().toISOString().replaceAll(':', '-');
    const directory = await mkdtemp(path.resolve(backupRoot, 'manual-' + stamp + '-'));
    const filename = path.join(directory, 'northstar.sqlite');
    const started = Date.now();
    await db.backup(filename, {
      progress: () => {
        if (Date.now() - started > 60000) throw new BackupError('BACKUP_TIMEOUT');
        return 100;
      },
    });
    const inspection = inspectDatabase(filename);
    const manifest = {
      format_version: 1,
      kind: 'manual',
      created_at: new Date().toISOString(),
      ...inspection,
      file_sha256: hash(await readFile(filename)),
    };
    await writeFile(`${filename}.json`, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
    return { filename, manifest };
  } finally {
    db.close();
  }
}

export function backupDatabase(db: Database.Database) {
  if (db.name === ':memory:') return null;
  const directory = path.join(path.dirname(path.resolve(db.name)), 'backups');
  mkdirSync(directory, { recursive: true });
  const target = path.join(
    directory,
    `schema-${db.pragma('user_version', { simple: true })}-${randomBytes(12).toString('base64url')}.sqlite`,
  );
  // SQLite creates a consistent copy including committed WAL data, without copying a live file.
  db.prepare('VACUUM INTO ?').run(target);
  const { schema, serialized_sha256 } = inspectDatabase(target);
  // Preserve the original migration manifest format.
  const metadata = { schema, created_at: new Date().toISOString(), serialized_sha256 };
  writeFileSync(target + '.json', JSON.stringify(metadata, null, 2), { flag: 'wx' });
  return target;
}
