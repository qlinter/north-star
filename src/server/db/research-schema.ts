import 'server-only';
import Database from 'better-sqlite3';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';

export function backupDatabase(db: Database.Database) {
  if (db.name === ':memory:') return null;
  const directory = path.join(path.dirname(path.resolve(db.name)), 'backups');
  mkdirSync(directory, { recursive: true });
  const target = path.join(
    directory,
    `schema-${db.pragma('user_version', { simple: true })}-${randomUUID()}.sqlite`,
  );
  // SQLite creates a consistent copy including committed WAL data, without copying a live file.
  db.prepare('VACUUM INTO ?').run(target);
  const copy = new Database(target, { readonly: true, fileMustExist: true });
  try {
    if (
      copy.pragma('integrity_check', { simple: true }) !== 'ok' ||
      (copy.pragma('foreign_key_check') as unknown[]).length
    )
      throw new Error('Backup validation failed');
    const bytes = copy.serialize();
    writeFileSync(
      `${target}.json`,
      JSON.stringify(
        {
          schema: copy.pragma('user_version', { simple: true }),
          created_at: new Date().toISOString(),
          // Hash of SQLite's logical serialized image, verified after opening a restored copy.
          serialized_sha256: createHash('sha256').update(bytes).digest('hex'),
        },
        null,
        2,
      ),
      { flag: 'wx' },
    );
  } finally {
    copy.close();
  }
  return target;
}

export function migrateResearch(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS research_snapshots (
      id TEXT PRIMARY KEY, created_at TEXT NOT NULL, content TEXT NOT NULL, sha256 TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS research_snapshot_observations (
      snapshot_id TEXT NOT NULL REFERENCES research_snapshots(id),
      observation_id TEXT NOT NULL REFERENCES feed_observations(id),
      PRIMARY KEY(snapshot_id, observation_id)
    );
    CREATE TABLE IF NOT EXISTS research_notes (
      note_id TEXT NOT NULL, revision INTEGER NOT NULL, available_at TEXT NOT NULL,
      snapshot_id TEXT NOT NULL REFERENCES research_snapshots(id), content TEXT NOT NULL,
      PRIMARY KEY(note_id, revision)
    );
    CREATE TABLE IF NOT EXISTS research_requests (
      request_id TEXT PRIMARY KEY, operation TEXT NOT NULL, payload_hash TEXT NOT NULL, response TEXT NOT NULL
    );
  `);
  // Append-only records: application bugs must not rewrite existing research evidence.
  for (const table of [
    'research_snapshots',
    'research_snapshot_observations',
    'research_notes',
    'research_requests',
  ]) {
    for (const operation of ['UPDATE', 'DELETE']) {
      db.exec(`CREATE TRIGGER IF NOT EXISTS ${table}_no_${operation.toLowerCase()}
        BEFORE ${operation} ON ${table} BEGIN SELECT RAISE(ABORT, 'Immutable research record'); END;`);
    }
  }
}
