import 'server-only';
import Database from 'better-sqlite3';

// This health probe cannot create or modify a user's persistent database.
export function probeSqlite() {
  let db: Database.Database | undefined;
  try {
    db = new Database(':memory:');
    const row = db.prepare('SELECT 1 AS ready').get() as { ready: number };
    return row.ready === 1;
  } finally {
    db?.close();
  }
}
