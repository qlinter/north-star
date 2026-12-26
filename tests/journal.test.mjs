import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { copyFile, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import Database from 'better-sqlite3';
import { withTestDatabase } from './helpers/database.mjs';
import { migrate } from '../src/server/db/feed-database.ts';
import { claim, finish } from '../src/server/db/feed-jobs.ts';
import { backupDatabase } from '../src/server/db/backup.ts';
import {
  captureSnapshot,
  readSnapshot,
  writeNote,
  readNote,
  listNotes,
  dueNotes,
} from '../src/server/research/journal.ts';

const at = '2026-09-22T01:00:00.000Z';
const known = '2026-09-22T01:00:10.000Z';
const revised = '2026-09-22T01:00:20.000Z';
const binding = 'coinmarketcap:btc:price:v1';
function seed(db, value = '100', finished = known) {
  db.prepare("UPDATE feed_jobs SET next_run='9999-01-01T00:00:00.000Z'").run();
  db.prepare('UPDATE feed_jobs SET next_run=? WHERE id=?').run(at, 'cmc-quotes');
  claim(db, 'test', at);
  finish(
    db,
    'cmc-quotes',
    'test',
    {
      readings: [
        {
          binding_id: binding,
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
    finished,
  );
  return db
    .prepare('SELECT id, revision FROM feed_observations ORDER BY revision DESC LIMIT 1')
    .get();
}
function capture(db, row, extra = {}) {
  return captureSnapshot(db, {
    request_id: randomUUID(),
    data_as_of: known,
    selections: [{ binding_id: binding, observation_id: row.id, revision: row.revision }],
    ...extra,
  });
}
function noteInput(snapshot, extra = {}) {
  return {
    request_id: randomUUID(),
    note_id: randomUUID(),
    expected_revision: 0,
    snapshot_id: snapshot.snapshot_id,
    asset_ids: ['asset:btc'],
    title: '隔离研究笔记',
    long_term_facts: '',
    short_term_facts: '引用当时的观测',
    synthesis: '',
    counter_evidence: '',
    evidence_gaps: '',
    review_questions: '检查新证据',
    next_review_at: null,
    evidence_refs: snapshot.entries
      .filter((entry) => entry.observation)
      .map((entry) => ({
        kind: 'observation',
        observation_id: entry.observation.id,
        revision: entry.observation.revision,
      })),
    ...extra,
  };
}

test('snapshots preserve selected revision, definition, missingness and cutoff after new data arrives', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    const row = seed(db);
    const snapshot = capture(db, row);
    seed(db, '200', revised);
    const definition = JSON.parse(
      db.prepare('SELECT definition FROM feed_bindings WHERE id=?').get(binding).definition,
    );
    definition.label = 'Later label';
    db.prepare('UPDATE feed_bindings SET definition=? WHERE id=?').run(
      JSON.stringify(definition),
      binding,
    );
    assert.deepEqual(readSnapshot(db, snapshot.snapshot_id), snapshot);
    assert.equal(snapshot.entries[0].observation.value, '100');
    assert.equal(snapshot.entries[0].binding.label, '价格');
    const oldKnown = capture(db, row);
    assert.equal(oldKnown.entries[0].observation.revision, 1);
    const gap = captureSnapshot(db, {
      request_id: randomUUID(),
      data_as_of: at,
      selections: [{ binding_id: binding, observation_id: null, revision: null }],
    });
    assert.equal(gap.entries[0].quality, 'missing');
    assert.throws(
      () =>
        captureSnapshot(db, {
          ...{ request_id: randomUUID(), data_as_of: known },
          selections: [{ binding_id: binding, observation_id: null, revision: null }],
        }),
      /缺口/,
    );
    assert.throws(
      () => db.prepare('DELETE FROM research_snapshots WHERE id=?').run(snapshot.snapshot_id),
      /Immutable/,
    );
  });
});

test('snapshot validates observation identity, revision, cutoff, duplicates and future cutoff atomically', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    const row = seed(db);
    for (const change of [
      { data_as_of: at },
      { data_as_of: '2999-01-01T00:00:00.000Z' },
      { selections: [{ binding_id: binding, observation_id: row.id, revision: 99 }] },
      { selections: [{ binding_id: 'unknown', observation_id: row.id, revision: 1 }] },
      { selections: Array(2).fill({ binding_id: binding, observation_id: row.id, revision: 1 }) },
    ])
      assert.throws(() => capture(db, row, change));
    assert.equal(db.prepare('SELECT count(*) n FROM research_snapshots').get().n, 0);
    assert.equal(db.prepare('SELECT count(*) n FROM research_requests').get().n, 0);
  });
});

test('snapshot and note retries return original response; changed payload or operation conflicts', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    const row = seed(db),
      request_id = randomUUID();
    const snapshot = capture(db, row, { request_id });
    assert.deepEqual(capture(db, row, { request_id }), snapshot);
    assert.throws(() => capture(db, row, { request_id, data_as_of: revised }), /不同内容/);
    const input = noteInput(snapshot);
    const note = writeNote(db, input);
    assert.deepEqual(writeNote(db, input), note);
    assert.throws(() => writeNote(db, { ...input, title: 'Changed' }), /不同内容/);
    assert.throws(() => writeNote(db, { ...input, request_id }), /不同内容/);
    assert.equal(listNotes(db).items.length, 1);
  });
});

test('note updates append versions; optimistic conflict and invalid references preserve old note', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    const snapshot = capture(db, seed(db));
    const input = noteInput(snapshot);
    const first = writeNote(db, input);
    const second = writeNote(db, {
      ...input,
      request_id: randomUUID(),
      expected_revision: 1,
      title: '修订判断',
    });
    assert.equal(second.revision, 2);
    assert.deepEqual(readNote(db, first.note_id, 1), first);
    assert.deepEqual(readNote(db, first.note_id), second);
    assert.throws(
      () => writeNote(db, { ...input, request_id: randomUUID(), expected_revision: 1 }),
      /第 2 版/,
    );
    for (const change of [
      { asset_ids: ['asset:eth'] },
      { evidence_refs: [{ kind: 'observation', observation_id: 'missing', revision: 1 }] },
      {
        evidence_refs: [
          { kind: 'observation', observation_id: snapshot.entries[0].observation.id, revision: 2 },
        ],
      },
      { evidence_refs: [{ kind: 'event', event_id: 'anything', revision: 1 }] },
    ])
      assert.throws(() => writeNote(db, noteInput(snapshot, change)));
    assert.equal(listNotes(db).items.length, 1);
    assert.throws(() => db.prepare('UPDATE research_notes SET content=?').run('{}'), /Immutable/);
    assert.throws(() => db.prepare('DELETE FROM feed_observations').run(), /FOREIGN KEY/);
  });
});

test('v1 upgrade backs up before additive migration; restored backup retains notes and evidence', async () => {
  await withTestDatabase(async (db, directory) => {
    migrate(db);
    const row = seed(db);
    db.exec(
      'DROP TABLE research_requests; DROP TABLE research_notes; DROP TABLE research_snapshot_observations; DROP TABLE research_snapshots; PRAGMA user_version=1',
    );
    migrate(db);
    assert.equal(db.pragma('user_version', { simple: true }), 4);
    assert.equal(db.prepare('SELECT id FROM feed_observations').get().id, row.id);
    const backups = (await readdir(path.join(directory, 'backups'))).filter((file) =>
      file.endsWith('.sqlite'),
    );
    assert.equal(backups.length, 1);
    const old = new Database(path.join(directory, 'backups', backups[0]), { readonly: true });
    assert.equal(old.pragma('user_version', { simple: true }), 1);
    old.close();
    const snapshot = capture(db, row),
      note = writeNote(db, noteInput(snapshot));
    const backup = backupDatabase(db);
    const restoredPath = path.join(directory, 'restored.sqlite');
    await copyFile(backup, restoredPath);
    const restored = new Database(restoredPath);
    try {
      const manifest = JSON.parse(await readFile(`${backup}.json`, 'utf8'));
      assert.equal(
        createHash('sha256').update(restored.serialize()).digest('hex'),
        manifest.serialized_sha256,
      );
      migrate(restored);
      assert.equal(restored.pragma('integrity_check', { simple: true }), 'ok');
      assert.equal(restored.pragma('foreign_key_check').length, 0);
      assert.deepEqual(readNote(restored, note.note_id), note);
      assert.deepEqual(readSnapshot(restored, snapshot.snapshot_id), snapshot);
    } finally {
      restored.close();
    }
  });
});

test('latest notes use a stable time and ID cursor across tied timestamps and updates', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    const snapshot = capture(db, seed(db));
    const stamp = '2026-10-01T00:00:00.000Z';
    const ids = Array.from({ length: 28 }, () => randomUUID())
      .sort()
      .reverse();
    const insert = db.prepare('INSERT INTO research_notes VALUES (?,?,?,?,?)');
    for (const id of ids) {
      const { request_id, expected_revision, ...body } = noteInput(snapshot, { note_id: id });
      assert.ok(request_id && expected_revision === 0);
      insert.run(
        id,
        1,
        stamp,
        snapshot.snapshot_id,
        JSON.stringify({ ...body, available_at: stamp, revision: 1 }),
      );
    }
    const first = listNotes(db);
    assert.equal(first.items.length, 25);
    const last = listNotes(db, first.next_cursor);
    assert.equal(last.next_cursor, null);
    assert.deepEqual(
      [...first.items, ...last.items].map((n) => n.note_id),
      ids,
    );
    assert.throws(() => listNotes(db, 'invalid'));
    const update = writeNote(
      db,
      noteInput(snapshot, { note_id: ids.at(-1), expected_revision: 1 }),
    );
    const refreshed = listNotes(db);
    assert.deepEqual(refreshed.items[0], update);
    assert.equal(
      new Set(
        [...refreshed.items, ...listNotes(db, refreshed.next_cursor).items].map((x) => x.note_id),
      ).size,
      28,
    );
  });
});
test('Shanghai calendar review filters and totals only include latest revisions across pages', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    const snapshot = capture(db, seed(db));
    const now = new Date('2026-12-25T16:00:00Z');
    const add = (date) => writeNote(db, noteInput(snapshot, { next_review_at: date }));
    const replaced = add('2026-12-20T00:00:00Z');
    writeNote(db, noteInput(snapshot, { note_id: replaced.note_id, expected_revision: 1 }));
    for (let i = 0; i < 26; i++) add('2026-12-26T15:59:59.999Z');
    add('2026-12-26T16:00:00Z');
    add('2027-01-02T15:59:59Z');
    add('2027-01-02T16:00:00Z');
    const query = (filter, asset = 'btc', cursor = '') => listNotes(db, cursor, filter, asset, now);
    assert.equal(dueNotes(db, now), 26);
    assert.equal(query('due').items.length, 25);
    assert.equal(query('due', 'btc', query('due').next_cursor).items.length, 1);
    assert.equal(query('due', 'eth').items.length, 0);
    assert.equal(query('week').items.length, 2);
    assert.equal(query('unscheduled').items[0].revision, 2);
    assert.equal(query('unscheduled').items.length, 1);
  });
});
test('review appends a different evidence snapshot without changing the earlier note', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    const first = capture(db, seed(db));
    const original = writeNote(db, noteInput(first));
    const second = capture(db, seed(db, '125', revised), { data_as_of: revised });
    const review = writeNote(
      db,
      noteInput(second, { note_id: original.note_id, expected_revision: 1 }),
    );
    assert.equal(readNote(db, original.note_id).snapshot_id, second.snapshot_id);
    assert.equal(review.revision, 2);
    assert.deepEqual(readNote(db, original.note_id, 1), original);
    assert.equal(readSnapshot(db, original.snapshot_id).entries[0].observation.value, '100');
    assert.equal(second.entries[0].observation.value, '125');
  });
});
