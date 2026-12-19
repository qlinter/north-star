import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm, readFile, writeFile, stat, readdir } from 'node:fs/promises';
import path from 'node:path';
import { prepareMarketDatabase, migrate } from '../src/server/db/feed-database.ts';
import { claim, finish } from '../src/server/db/feed-jobs.ts';
import { dashboard, saveSnapshot } from '../src/server/db/feeds.ts';
import { backupDatabase } from '../src/server/db/backup.ts';
import { captureSnapshot, writeNote, readNote } from '../src/server/research/journal.ts';
import { captureHistory } from '../src/server/db/history.ts';
import { readWorkspace, saveLayout } from '../src/server/db/workspace.ts';
import { createStorageBackup, verifyStorageBackup } from '../scripts/storage-backup.mjs';

async function withFixture(run) {
  const root = path.resolve('.local/tests');
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(path.join(root, 'backup-'));
  const db = new Database(path.join(directory, 'northstar.sqlite'));
  try {
    migrate(db);
    await run(db, directory);
  } finally {
    db.close();
    if (path.dirname(path.resolve(directory)) !== root) throw new Error('Unsafe test cleanup path');
    await rm(directory, { recursive: true, force: true });
  }
}

function seed(db, value = '111') {
  const at = '2026-09-24T01:00:00.000Z';
  db.prepare("UPDATE feed_jobs SET next_run='9999-01-01T00:00:00.000Z'").run();
  db.prepare("UPDATE feed_jobs SET next_run=? WHERE id='cmc-quotes'").run(at);
  claim(db, 'backup-test', at);
  finish(
    db,
    'cmc-quotes',
    'backup-test',
    {
      readings: [
        {
          binding_id: 'coinmarketcap:btc:price:v1',
          value,
          observed_at: at,
          source_published_at: at,
          period_start: null,
          period_end: null,
        },
      ],
      hash: 'a'.repeat(64),
      state: 'partial',
      error: null,
    },
    at,
    '2026-09-24T01:00:10.000Z',
  );
  return db
    .prepare('SELECT id, revision FROM feed_observations ORDER BY revision DESC LIMIT 1')
    .get();
}

function noteFixture(db) {
  const observation = seed(db);
  const snapshot = captureSnapshot(db, {
    request_id: randomUUID(),
    data_as_of: '2026-09-24T01:00:10.000Z',
    selections: [
      {
        binding_id: 'coinmarketcap:btc:price:v1',
        observation_id: observation.id,
        revision: observation.revision,
      },
    ],
  });
  const payload = {
    request_id: randomUUID(),
    note_id: randomUUID(),
    expected_revision: 0,
    snapshot_id: snapshot.snapshot_id,
    asset_ids: ['asset:btc'],
    title: 'private-title',
    long_term_facts: '',
    short_term_facts: 'private-content',
    synthesis: '',
    counter_evidence: '',
    evidence_gaps: '',
    review_questions: '',
    next_review_at: null,
    evidence_refs: [
      { kind: 'observation', observation_id: observation.id, revision: observation.revision },
    ],
  };
  return { observation, snapshot, payload };
}

test('online backup includes committed WAL, restores fixed notes, layouts, legacy snapshots and CSV in isolation', async () => {
  await withFixture(async (db, directory) => {
    const { observation, snapshot, payload } = noteFixture(db);
    const note = writeNote(db, payload);
    const workspace = readWorkspace(db, 'btc');
    saveLayout(db, 'btc', {
      request_id: randomUUID(),
      expected_revision: 0,
      profile_version: workspace.profile.version,
      blocks: workspace.defaults,
    });
    captureHistory(db, {
      request_id: randomUUID(),
      days: 7,
      data_as_of: '2026-09-24T01:00:10.000Z',
    });
    saveSnapshot(db, dashboard(db));
    assert.ok((await stat(`${db.name}-wal`)).size > 0);
    const before = db.serialize();
    const backup = await createStorageBackup(directory);
    assert.deepEqual(db.serialize(), before);
    seed(db, '222');
    const immutableBytes = await readFile(backup.filename);
    const restored = await verifyStorageBackup(backup.filename, path.join(directory, 'restores'));
    assert.equal(restored.report.status, 'passed');
    assert.equal(restored.report.compatibility.note_revisions, 1);
    assert.equal(restored.report.compatibility.referenced_observations, 1);
    assert.equal(restored.report.compatibility.history_csv, 1);
    assert.equal(restored.report.compatibility.legacy_dashboard_snapshots, 1);
    assert.equal(restored.report.compatibility.layout_revisions, 1);
    assert.equal(restored.report.compatibility.market_readable, true);
    assert.equal(restored.report.fixed_evidence, 'verified');
    assert.equal(restored.report.source_modified, false);
    assert.equal(restored.report.active_data_directory_switched, false);
    assert.ok(!JSON.stringify(restored.report).includes('private-'));
    const copy = new Database(path.join(restored.directory, 'northstar.sqlite'), {
      readonly: true,
    });
    try {
      assert.equal(readNote(copy, note.note_id).snapshot_id, snapshot.snapshot_id);
      assert.equal(
        copy.prepare('SELECT value FROM feed_observations WHERE id=?').get(observation.id).value,
        '111',
      );
      assert.equal(copy.prepare('SELECT COUNT(*) AS n FROM feed_observations').get().n, 1);
    } finally {
      copy.close();
    }
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM feed_observations').get().n, 2);
    assert.deepEqual(await readFile(backup.filename), immutableBytes);
    assert.notEqual(restored.directory, directory);
  });
});

test('empty research history is reported as absent rather than verified, and backup destinations are unique', async () => {
  await withFixture(async (_db, directory) => {
    const first = await createStorageBackup(directory);
    const second = await createStorageBackup(directory);
    assert.notEqual(first.filename, second.filename);
    const result = await verifyStorageBackup(first.filename, path.join(directory, 'restores'));
    assert.equal(result.report.fixed_evidence, 'no_records');
    assert.equal(result.report.note_evidence, 'no_records');
  });
});

test('deep Windows backup and restore paths leave space for SQLite journal files', async () => {
  await withFixture(async (_db, directory) => {
    // Reproduce the single-scenario UI run. The previous names made these
    // database paths 253 and 260 characters long on Windows.
    const subdirectory = (size) =>
      path.join(directory, 'd'.repeat(Math.max(1, size - directory.length - 1)));
    const root = subdirectory(167);
    const restores = subdirectory(198);
    const [first, second] = await Promise.all([
      createStorageBackup(directory, root),
      createStorageBackup(directory, root),
    ]);
    assert.notEqual(first.filename, second.filename);
    for (const { filename } of [first, second]) {
      assert.match(path.basename(path.dirname(filename)), /^manual-/);
      assert.ok(filename.length <= root.length + 60);
    }
    const restored = await verifyStorageBackup(first.filename, restores);
    assert.equal(restored.report.status, 'passed');
    assert.equal(restored.report.note_evidence, 'no_records');
    assert.equal(restored.report.source_modified, false);
    assert.match(path.basename(restored.directory), /^restore-/);
    assert.ok(path.join(restored.directory, 'northstar.sqlite').length <= restores.length + 35);
  });
});

test('checksum mismatch and incomplete or future schemas fail without overwriting or initializing data', async () => {
  await withFixture(async (db, directory) => {
    const backup = await createStorageBackup(directory);
    const metadata = { ...backup.manifest, serialized_sha256: '0'.repeat(64) };
    await writeFile(`${backup.filename}.json`, JSON.stringify(metadata));
    await assert.rejects(
      verifyStorageBackup(backup.filename, path.join(directory, 'restores')),
      /CHECKSUM/,
    );
    assert.ok(!(await readdir(directory)).includes('restores'));
    db.pragma('user_version=99');
    await assert.rejects(createStorageBackup(directory), /UNSUPPORTED_SCHEMA/);
    assert.equal(db.pragma('user_version', { simple: true }), 99);
    db.pragma('user_version=4');
    db.exec('DROP TABLE feed_refresh_requests');
    await assert.rejects(createStorageBackup(directory), /SCHEMA_INCOMPLETE/);
    await assert.rejects(createStorageBackup(path.join(directory, 'missing')));
    assert.ok(!(await readdir(directory)).includes('missing'));
  });
});

test('legacy schema backup metadata remains supported, upgrading only the isolated copy', async () => {
  await withFixture(async (db, directory) => {
    seed(db);
    db.pragma('user_version=3');
    const filename = backupDatabase(db);
    const bytes = await readFile(filename);
    const result = await verifyStorageBackup(filename, path.join(directory, 'restores'));
    assert.equal(result.report.backup_schema, 3);
    assert.equal(result.report.restored_schema, 4);
    assert.equal(db.pragma('user_version', { simple: true }), 3);
    assert.deepEqual(await readFile(filename), bytes);
  });
});

test('semantic corruption of a fixed reference is rejected even with a valid SQLite structure and new checksum', async () => {
  await withFixture(async (db, directory) => {
    const observation = seed(db);
    captureSnapshot(db, {
      request_id: randomUUID(),
      data_as_of: '2026-09-24T01:00:10.000Z',
      selections: [
        {
          binding_id: 'coinmarketcap:btc:price:v1',
          observation_id: observation.id,
          revision: observation.revision,
        },
      ],
    });
    for (const [column, value] of [
      ['value', '999'],
      ['source_published_at', '2026-09-24T00:59:00.000Z'],
    ]) {
      const backup = await createStorageBackup(directory);
      const copy = new Database(backup.filename);
      copy.prepare(`UPDATE feed_observations SET ${column}=?`).run(value);
      const metadata = {
        ...backup.manifest,
        serialized_sha256: createHash('sha256').update(copy.serialize()).digest('hex'),
      };
      copy.close();
      metadata.file_sha256 = createHash('sha256')
        .update(await readFile(backup.filename))
        .digest('hex');
      await writeFile(`${backup.filename}.json`, JSON.stringify(metadata));
      await assert.rejects(
        verifyStorageBackup(backup.filename, path.join(directory, 'restores')),
        /SNAPSHOT_REFERENCE_FAILED/,
      );
    }
    assert.equal(
      db.prepare('SELECT value FROM feed_observations WHERE id=?').get(observation.id).value,
      '111',
    );
  });
});

test('schema preflight distinguishes absent legacy tables from lost records before opening or backing up', async () => {
  for (const version of [1, 2, 3, 4])
    await withFixture(async (db, directory) => {
      db.pragma('user_version=' + version);
      if (version < 4) db.exec('DROP TABLE metric_source_reviews');
      if (version < 3)
        db.exec('DROP TABLE layout_requests;DROP TABLE asset_layouts;DROP TABLE asset_profiles');
      if (version < 2)
        db.exec(
          'DROP TABLE research_requests;DROP TABLE research_notes;DROP TABLE research_snapshot_observations;DROP TABLE research_snapshots',
        );
      const backup = await createStorageBackup(directory);
      const restored = await verifyStorageBackup(backup.filename, path.join(directory, 'restores'));
      assert.equal(restored.report.backup_schema, version);
      const table = version === 1 ? 'feed_snapshots' : 'research_notes';
      db.exec('DROP TABLE ' + table);
      await assert.rejects(createStorageBackup(directory), /SCHEMA_INCOMPLETE/);
      assert.throws(() => migrate(db), /schema incomplete/);
      if (version < 4) assert.throws(() => prepareMarketDatabase(db), /schema incomplete/);
      assert.equal(db.pragma('user_version', { simple: true }), version);
      assert.equal(db.prepare('SELECT name FROM sqlite_master WHERE name=?').get(table), undefined);
    });
});
test('incomplete columns and future versions never change journal mode', async () => {
  await withFixture(async (db, directory) => {
    db.pragma('journal_mode=DELETE');
    db.pragma('user_version=5');
    for (const open of [migrate, prepareMarketDatabase]) {
      assert.throws(() => open(db), /Unsupported database version/);
      assert.equal(db.pragma('journal_mode', { simple: true }), 'delete');
    }
    db.exec('PRAGMA user_version=4;ALTER TABLE research_notes RENAME COLUMN content TO missing');
    assert.throws(() => migrate(db), /incomplete/);
    await assert.rejects(createStorageBackup(directory), /SCHEMA_INCOMPLETE/);
  });
});
test('orphaned requests fail replay and backup even with valid foreign keys', async () => {
  await withFixture(async (db, directory) => {
    const input = {
      request_id: randomUUID(),
      data_as_of: '2026-09-24T01:00:10.000Z',
      selections: [
        { binding_id: 'coinmarketcap:btc:price:v1', observation_id: null, revision: null },
      ],
    };
    captureSnapshot(db, input);
    db.exec('DROP TRIGGER research_snapshots_no_delete; DELETE FROM research_snapshots');
    assert.throws(() => captureSnapshot(db, input), /Missing research record/);
    await assert.rejects(createStorageBackup(directory), /REQUEST_REFERENCE_FAILED/);
  });
});

test('a missing note revision cannot become an apparent saved version through retry or v2 restore', async () => {
  await withFixture(async (db, directory) => {
    const { payload } = noteFixture(db);
    const note = writeNote(db, payload);
    const later = writeNote(db, {
      ...payload,
      request_id: randomUUID(),
      expected_revision: 1,
      title: 'later',
    });
    assert.equal(later.revision, 2);
    assert.deepEqual(writeNote(db, payload), note);
    db.exec(
      'DROP TRIGGER research_notes_no_delete; DELETE FROM research_notes WHERE revision=1; PRAGMA user_version=2',
    );
    assert.deepEqual(db.pragma('foreign_key_check'), []);
    assert.throws(() => writeNote(db, payload), /Missing research record/);
    assert.throws(() => migrate(db), /Missing research record/);
    assert.equal(db.pragma('user_version', { simple: true }), 2);
    await assert.rejects(createStorageBackup(directory), /REQUEST_REFERENCE_FAILED/);
    assert.equal(readNote(db, note.note_id).revision, 2);
  });
});

test('a missing saved layout cannot be replayed or presented as a successful v3 migration', async () => {
  await withFixture(async (db, directory) => {
    const workspace = readWorkspace(db, 'btc');
    const payload = {
      request_id: randomUUID(),
      expected_revision: 0,
      profile_version: workspace.profile.version,
      blocks: workspace.defaults,
    };
    const saved = saveLayout(db, 'btc', payload);
    assert.deepEqual(saveLayout(db, 'btc', payload), saved);
    db.exec(
      'DROP TRIGGER asset_layouts_no_delete; DELETE FROM asset_layouts; PRAGMA user_version=3',
    );
    assert.deepEqual(db.pragma('foreign_key_check'), []);
    assert.throws(() => saveLayout(db, 'btc', payload), /Missing layout record/);
    assert.throws(() => prepareMarketDatabase(db), /Missing layout record/);
    assert.equal(db.pragma('user_version', { simple: true }), 3);
    await assert.rejects(createStorageBackup(directory), /REQUEST_REFERENCE_FAILED/);
  });
});
