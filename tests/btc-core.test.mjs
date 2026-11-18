import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { withTestDatabase } from './helpers/database.mjs';
import { migrate } from '../src/server/db/feed-database.ts';
import { finish } from '../src/server/db/feed-jobs.ts';
import { dashboard } from '../src/server/db/feeds.ts';
import { parseBtcCost, fetchBtcCost, reserveCoreRequest } from '../src/server/data/btc-core.ts';
import { readSourceReviews, saveSourceReview } from '../src/server/db/source-reviews.ts';
import { readWorkspace, saveLayout } from '../src/server/db/workspace.ts';
import { legacyAssetProfiles } from '../src/config/asset-workspace.ts';
import { defaultBlocks } from '../src/shared/contracts/workspace.ts';
import { captureSnapshot, readSnapshot } from '../src/server/research/journal.ts';
import { workOnce } from '../src/server/data/worker.ts';
import { BTC_CORE_JOB } from '../src/config/btc-core.ts';

const now = '2026-09-23T08:00:00.000Z';
const data = (day = '2026-09-16') => {
  const base = { d: day, unixTs: Date.parse(day) / 1000 };
  return {
    'realized-cap': JSON.stringify([{ ...base, realizedCap: '1000000000000.12345678' }]),
    'market-cap': JSON.stringify([{ ...base, marketCap: '1500000000000.18518517' }]),
    mvrv: JSON.stringify([{ ...base, mvrv: '1.5000' }]),
  };
};
test('cost parser preserves decimals and dates, verifies same-day inputs and marks delayed free data partial', () => {
  const result = parseBtcCost(data(), now);
  assert.equal(result.state, 'partial');
  assert.equal(result.readings.length, 3);
  assert.equal(result.readings[0].value, '1000000000000.12345678');
  assert.equal(result.readings[2].value, '1.5');
  assert.ok(
    result.readings.every(
      (r) => r.observed_at === '2026-09-16T00:00:00.000Z' && r.source_published_at === null,
    ),
  );
  assert.equal(parseBtcCost(data('2026-09-22'), now).state, 'succeeded');
});
test('missing, mismatched, negative, future, invalid calendar and conflicting dates never create qualified MVRV', () => {
  for (const change of [
    (x) => (x['market-cap'] = '[]'),
    (x) => (x.mvrv = x.mvrv.replace('1.5000', '2.0')),
    (x) => (x['realized-cap'] = x['realized-cap'].replace('1000000000000.12345678', '-1')),
    (x) => (x.mvrv = x.mvrv.replace('2026-09-16', '2026-09-17')),
  ]) {
    const x = data();
    change(x);
    const result = parseBtcCost(x, now);
    assert.ok(!result.readings.some((r) => r.binding_id.endsWith(':mvrv:v1')));
  }
  assert.throws(() => parseBtcCost(data('2026-09-24'), now));
  assert.throws(() => parseBtcCost(data('2026-02-30'), now));
  const x = data();
  const rows = JSON.parse(x.mvrv);
  rows.push({ ...rows[0], mvrv: '2' });
  x.mvrv = JSON.stringify(rows);
  assert.throws(() => parseBtcCost(x, now), /冲突/);
  assert.throws(() => parseBtcCost({ ...data(), mvrv: '{"code":401}' }, now), /非序列/);
});
test('multi-day ingest appends revisions, retries deduplicate and fixed evidence retains old cost values', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const raw = data();
    for (const key of Object.keys(raw))
      raw[key] = JSON.stringify([...JSON.parse(raw[key]), ...JSON.parse(data('2026-09-17')[key])]);
    const write = (result) => {
      db.prepare("UPDATE feed_jobs SET owner='test', lease_until=? WHERE id=?").run(
        '2026-09-24T00:00:00.000Z',
        BTC_CORE_JOB,
      );
      assert.equal(finish(db, BTC_CORE_JOB, 'test', result, now, now), true);
    };
    write(parseBtcCost(raw, now));
    write(parseBtcCost(raw, now));
    assert.equal(dashboard(db, now).values.filter((r) => r.source === 'bgeometrics').length, 3);
    assert.equal(db.prepare('SELECT count(*) n FROM feed_observations').get().n, 6);
    const row = dashboard(db, now).values.find((r) => r.id === 'bgeometrics:btc:mvrv:v1');
    assert.equal(row.stale, true);
    const snapshot = captureSnapshot(db, {
      request_id: randomUUID(),
      data_as_of: now,
      selections: [
        { binding_id: row.id, observation_id: row.observation_id, revision: row.revision },
      ],
    });
    write({
      ...parseBtcCost(raw, now),
      readings: [{ ...parseBtcCost(raw, now).readings.at(-1), value: '1.6' }],
    });
    assert.equal(db.prepare('SELECT count(*) n FROM feed_observations').get().n, 7);
    assert.deepEqual(readSnapshot(db, snapshot.snapshot_id), snapshot);
    assert.equal(
      db.prepare('SELECT adapter_version FROM feed_observations LIMIT 1').get().adapter_version,
      'btc-cost-v1',
    );
  });
});
test('persistent per-request quota survives reopen and blocks rolling hourly and daily overspend', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const at = Date.parse(now);
    for (let i = 0; i < 8; i++) reserveCoreRequest(db, at);
    assert.throws(() => reserveCoreRequest(db, at), /预算/);
    const second = new Database(db.name);
    try {
      assert.throws(() => reserveCoreRequest(second, at), /预算/);
    } finally {
      second.close();
    }
    for (let i = 0; i < 7; i++) reserveCoreRequest(db, at + 3600001);
    assert.throws(() => reserveCoreRequest(db, at + 7200000), /预算/);
    reserveCoreRequest(db, at + 86400001);
  });
});
test('HTTP 429 stops the batch, reserves attempted requests and imposes a full-day source backoff', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    let calls = 0;
    await assert.rejects(
      fetchBtcCost(
        db,
        async () => {
          calls++;
          return new Response('', { status: 429 });
        },
        now,
      ),
      (e) => e.sourceBackoffSeconds === 86400,
    );
    assert.equal(calls, 1);
    assert.equal(db.prepare('SELECT count(*) n FROM feed_observations').get().n, 0);
    assert.equal(
      JSON.parse(
        db.prepare("SELECT value FROM feed_meta WHERE key='bgeo_request_budget'").get().value,
      ).length,
      1,
    );
  });
});
test('actual worker routes cost batch atomically, uses three requests and never retries delayed values every six hours', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    db.prepare('UPDATE feed_jobs SET next_run=?').run('2099-01-01T00:00:00.000Z');
    db.prepare('UPDATE feed_jobs SET next_run=? WHERE id=?').run(
      '2000-01-01T00:00:00.000Z',
      BTC_CORE_JOB,
    );
    const day = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10),
      raw = data(day),
      urls = [];
    await workOnce(
      db,
      'core-test',
      async (url) => {
        urls.push(url);
        const key = new URL(url).pathname.split('/').at(-1);
        return new Response(raw[key]);
      },
      [BTC_CORE_JOB],
    );
    assert.equal(urls.length, 3);
    assert.ok(urls.every((url) => url.startsWith('https://bitcoin-data.com/v1/')));
    const job = dashboard(db).jobs.find((j) => j.id === BTC_CORE_JOB);
    assert.equal(job.state, 'partial');
    assert.ok(Date.parse(job.next_run) - Date.parse(job.last_success) >= 86400000);
    assert.equal(db.prepare('SELECT count(*) n FROM feed_observations').get().n, 3);
  });
});
test('source evidence is persistent, idempotent, immutable, targeted and permits append-only later reviews', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const reviews = readSourceReviews(db);
    assert.equal(reviews.length, 4);
    const etf = reviews.find((r) => r.module_id === 'btc:etf:v1');
    assert.equal(etf.status, 'external');
    assert.ok(etf.attempts.some((a) => a.outcome === 'incompatible'));
    saveSourceReview(db, etf);
    assert.throws(() => saveSourceReview(db, { ...etf, conclusion: 'changed' }), /Immutable/);
    assert.throws(() => db.exec('DELETE FROM metric_source_reviews'), /Immutable/);
    assert.throws(() => saveSourceReview(db, { ...etf, asset: 'eth' }), /target/);
    assert.throws(() =>
      saveSourceReview(db, {
        ...etf,
        external_links: [
          { ...etf.external_links[0], page_url: 'https://example.com/?api_key=secret' },
        ],
      }),
    );
    saveSourceReview(db, {
      ...etf,
      review_id: 'new-review',
      checked_at: '2026-09-24T00:00:00Z',
      conclusion: 'Later review',
    });
    assert.equal(
      readSourceReviews(db).find((r) => r.module_id === etf.module_id).conclusion,
      'Later review',
    );
    assert.equal(db.prepare('SELECT count(*) n FROM metric_source_reviews').get().n, 5);
  });
});
test('schema v3 upgrade backs up old profile/layout intact, retains v1 and allows saving against BTC v2', async () => {
  await withTestDatabase((db, directory) => {
    migrate(db);
    const profile = legacyAssetProfiles.find((p) => p.asset === 'btc');
    const layout = {
      asset: 'btc',
      revision: 1,
      profile_version: 1,
      blocks: defaultBlocks(profile),
      updated_at: now,
    };
    db.prepare('INSERT INTO asset_layouts VALUES (?,?,?,?)').run(
      'btc',
      1,
      1,
      JSON.stringify(layout),
    );
    db.exec('DROP TABLE metric_source_reviews; PRAGMA user_version=3');
    migrate(db);
    assert.equal(db.pragma('user_version', { simple: true }), 4);
    assert.deepEqual(readWorkspace(db, 'btc').layout, layout);
    assert.equal(readWorkspace(db, 'btc').profile.version, 2);
    assert.deepEqual(
      JSON.parse(
        db.prepare('SELECT content FROM asset_profiles WHERE asset=? AND version=1').get('btc')
          .content,
      ),
      profile,
    );
    const backup = readdirSync(path.join(directory, 'backups')).find((f) => f.endsWith('.sqlite'));
    const copy = new Database(path.join(directory, 'backups', backup), { readonly: true });
    try {
      assert.equal(copy.pragma('user_version', { simple: true }), 3);
      assert.deepEqual(readWorkspace(copy, 'btc').layout, layout);
    } finally {
      copy.close();
    }
    const input = {
      request_id: randomUUID(),
      expected_revision: 1,
      profile_version: 2,
      blocks: layout.blocks,
    };
    assert.equal(saveLayout(db, 'btc', input).revision, 2);
    assert.throws(
      () =>
        saveLayout(db, 'btc', {
          ...input,
          request_id: randomUUID(),
          expected_revision: 2,
          profile_version: 1,
        }),
      { code: 'CONFLICT' },
    );
  });
});
