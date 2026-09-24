import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { mkdir, mkdtemp, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { collectStorageReport } from '../scripts/storage-report.mjs';

test('storage report reads counts and references without modifying an isolated database', async () => {
  const root = path.resolve('.local/tests');
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(path.join(root, 'storage-'));
  const filename = path.join(directory, 'northstar.sqlite');
  try {
    const db = new Database(filename);
    db.exec(`
      CREATE TABLE feed_observations (binding_id TEXT, available_at TEXT, supersedes_id TEXT);
      CREATE TABLE research_snapshot_observations (observation_id TEXT);
      INSERT INTO feed_observations VALUES ('btc', '2026-01-01', NULL);
      INSERT INTO research_snapshot_observations VALUES ('fixed-observation');
      PRAGMA user_version = 4;
    `);
    db.close();
    const before = await stat(filename);
    const report = collectStorageReport(directory);
    const after = await stat(filename);
    assert.equal(report.schema_version, 4);
    assert.equal(report.records.feed_observations, 1);
    assert.equal(report.records.research_snapshot_observations, 1);
    assert.equal(report.observations.binding_count, 1);
    assert.equal(report.policy.automatic_row_deletion, false);
    assert.equal(report.integrity, 'ok');
    assert.equal(after.size, before.size);
    assert.equal(after.mtimeMs, before.mtimeMs);
  } finally {
    if (path.dirname(path.resolve(directory)) !== root) throw new Error('Unsafe test cleanup path');
    await rm(directory, { recursive: true, force: true });
  }
});
