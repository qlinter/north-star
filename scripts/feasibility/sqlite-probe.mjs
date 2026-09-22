import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { sql } from 'drizzle-orm';

const root = fileURLToPath(new URL('../../', import.meta.url));
const output = path.join(root, '.local/feasibility/sqlite', new Date().toISOString().replaceAll(':', '-'));
await mkdir(output, { recursive:true });
const require = createRequire(import.meta.url);
const db = new Database(path.join(output, 'probe.db'));
const orm = drizzle(db);
const checks = [];
const check = (name, fn) => { fn(); checks.push({ name, passed:true }); };
try {
  check('WAL and foreign keys', () => {
    assert.equal(db.pragma('journal_mode = WAL', { simple:true }), 'wal');
    db.pragma('foreign_keys = ON');
    assert.equal(db.pragma('foreign_keys', { simple:true }), 1);
  });
  check('Drizzle migration and repeat migration', () => {
    const config = { migrationsFolder:fileURLToPath(new URL('./migrations', import.meta.url)) };
    migrate(orm, config); migrate(orm, config);
    assert.equal(orm.get(sql`select count(*) as count from __drizzle_migrations`).count, 1);
  });
  check('Exact decimal text, idempotence, revision and pinned reference', () => {
    const insert = db.prepare('INSERT OR IGNORE INTO probe_observation VALUES (?, ?, ?, ?, ?)');
    const original = '9007199254740993.123456789';
    insert.run('old', 'synthetic:btc:sample', 1, original, null);
    insert.run('duplicate', 'synthetic:btc:sample', 1, original, null);
    db.prepare('INSERT INTO probe_snapshot VALUES (?, ?)').run('pinned', 'old');
    insert.run('new', 'synthetic:btc:sample', 2, '9007199254740994.123456789', 'old');
    assert.equal(db.prepare('SELECT count(*) AS n FROM probe_observation').get().n, 2);
    assert.equal(db.prepare('SELECT value FROM probe_observation JOIN probe_snapshot ON observation_id = probe_observation.id').get().value, original);
  });
  check('Foreign key rejects broken research reference', () => {
    assert.throws(() => db.prepare('INSERT INTO probe_snapshot VALUES (?, ?)').run('broken', 'absent'), /FOREIGN KEY/);
  });
  check('Concurrent WAL reader and bounded writer contention', () => {
    const peer = new Database(path.join(output, 'probe.db'), { timeout:100 });
    try {
      db.exec('BEGIN IMMEDIATE');
      assert.equal(peer.prepare('SELECT count(*) AS n FROM probe_observation').get().n, 2);
      assert.throws(() => peer.exec('BEGIN IMMEDIATE'), error => error.code === 'SQLITE_BUSY');
    } finally { if (db.inTransaction) db.exec('ROLLBACK'); peer.close(); }
  });
  const backupPath = path.join(output, 'consistent-backup.db');
  await db.backup(backupPath);
  checks.push({ name:'Online consistent backup while WAL connection is open', passed:true });
  check('Failed migration rolls back schema and data', () => {
    assert.throws(() => db.transaction(() => {
      db.exec('ALTER TABLE probe_observation ADD COLUMN should_rollback TEXT');
      db.exec('UPDATE probe_observation SET value = \'corrupt\'');
      db.exec('INVALID MIGRATION SQL');
    })(), /syntax/);
    assert.equal(db.pragma('table_info(probe_observation)').some(x => x.name === 'should_rollback'), false);
    assert.equal(db.prepare("SELECT value FROM probe_observation WHERE id='old'").get().value, '9007199254740993.123456789');
  });
  // Restore to a NEW path using the backup API; never overwrite a live/unique copy.
  const backup = new Database(backupPath, { readonly:true });
  try { await backup.backup(path.join(output, 'restored.db')); } finally { backup.close(); }
  check('Restored database integrity, versions, and research references', () => {
    const restored = new Database(path.join(output, 'restored.db'), { readonly:true });
    try {
      assert.equal(restored.pragma('integrity_check', { simple:true }), 'ok');
      assert.deepEqual(restored.pragma('foreign_key_check'), []);
      assert.deepEqual(restored.prepare('SELECT * FROM probe_observation ORDER BY id').all(), db.prepare('SELECT * FROM probe_observation ORDER BY id').all());
      assert.equal(restored.prepare('SELECT value FROM probe_observation JOIN probe_snapshot ON observation_id = probe_observation.id').get().value, '9007199254740993.123456789');
    } finally { restored.close(); }
  });
  const report = { tested_at:new Date().toISOString(), node:process.version, platform:process.platform, arch:process.arch, os_release:os.release(), sqlite:db.prepare('select sqlite_version() as version').get().version, better_sqlite3:require('better-sqlite3/package.json').version,
    test_scope:'Synthetic data; feasibility primitives only, not production application acceptance', output:path.relative(root, output).replaceAll('\\','/'), checks };
  await writeFile(path.join(output, 'result.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally { db.close(); }
