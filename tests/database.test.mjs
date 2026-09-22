import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { sql } from 'drizzle-orm';
import { withTestDatabase } from './helpers/database.mjs';
import { probeSqlite } from '../src/server/db/probe.ts';

test('temporary SQLite databases are isolated and removed, exact text survives Drizzle', async () => {
  let firstDirectory;
  await withTestDatabase(async (database, directory) => {
    firstDirectory = directory;
    const db = drizzle(database);
    db.run(sql`CREATE TABLE sample (value TEXT NOT NULL)`);
    db.run(sql`INSERT INTO sample VALUES (${'634453713.201713411'})`);
    assert.equal(db.get(sql`SELECT value FROM sample`).value, '634453713.201713411');
    await withTestDatabase((other) =>
      assert.equal(
        other.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'sample'").get().n,
        0,
      ),
    );
  });
  await assert.rejects(access(firstDirectory));
  assert.equal(probeSqlite(), true);
});
test('temporary database cleanup also runs on failure', async () => {
  let directory;
  await assert.rejects(
    withTestDatabase((db, location) => {
      directory = location;
      db.exec('CREATE TABLE example (id INTEGER)');
      throw new Error('synthetic failure');
    }),
    /synthetic failure/,
  );
  await assert.rejects(access(directory));
});
