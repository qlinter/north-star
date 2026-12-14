import 'server-only';
import type Database from 'better-sqlite3';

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
