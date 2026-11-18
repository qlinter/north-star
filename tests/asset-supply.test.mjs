import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { feedBindings } from '../src/config/feeds.ts';
import { selectAssetSupply, supplyNumber, SupplySnapshot } from '../src/shared/asset-supply.ts';
import { migrate } from '../src/server/db/feed-database.ts';
import { GET } from '../src/app/api/assets/[id]/supply/route.ts';
import { withTestDatabase } from './helpers/database.mjs';

const now = '2026-10-04T13:00:00.000Z';
function readings(source, metrics = ['circulating', 'totalSupply'], at = now, stale = false) {
  return feedBindings
    .filter(
      (binding) =>
        binding.asset === 'btc' && binding.source === source && metrics.includes(binding.metric),
    )
    .map((binding) => ({
      ...binding,
      value: '20999999.12345678',
      observed_at: at,
      source_published_at: at,
      fetched_at: at,
      observation_id: binding.id,
      period_start: null,
      period_end: null,
      revision: 1,
      stale,
      issue: null,
    }));
}
test('supply prefers a complete fresh source and preserves decimals, timestamps and zero', () => {
  const partial = readings('coinmarketcap', ['circulating']);
  const complete = readings('coingecko').map((row) =>
    row.metric === 'circulating' ? { ...row, value: '0' } : row,
  );
  const snapshot = SupplySnapshot.parse(selectAssetSupply([...partial, ...complete], 'btc', now));
  assert.equal(snapshot.source, 'coingecko');
  assert.equal(snapshot.circulating.value, '0');
  assert.equal(snapshot.totalSupply.value, '20999999.12345678');
  assert.equal(snapshot.totalSupply.source_published_at, now);
  assert.equal(supplyNumber(snapshot.totalSupply.value), '20,999,999.12345678');
  assert.equal(supplyNumber('0'), '0');
  assert.equal(supplyNumber(null), '未提供');
  assert.equal(
    supplyNumber('9007199254740993.123456789012345678'),
    '9,007,199,254,740,993.123456789012345678',
  );
});
test('supply retains one scope for complementary fields, prefers newer cache, and reports missing and stale separately', () => {
  const snapshot = selectAssetSupply(
    [...readings('coinmarketcap', ['circulating']), ...readings('coingecko', ['totalSupply'])],
    'btc',
    now,
  );
  assert.equal(snapshot.source, 'coinmarketcap');
  assert.equal(snapshot.totalSupply.value, null);
  const old = readings('coinmarketcap', undefined, '2026-10-03T00:00:00.000Z', true);
  const newer = readings('coingecko', undefined, '2026-10-03T12:00:00.000Z', true).map((row) => ({
    ...row,
    issue: 'SECRET',
  }));
  const cached = selectAssetSupply([...old, ...newer], 'btc', now);
  assert.equal(cached.source, 'coingecko');
  assert.equal(cached.totalSupply.stale, true);
  assert.equal(cached.delayed, true);
  assert.equal(JSON.stringify(cached).includes('SECRET'), false);
  assert.equal(
    selectAssetSupply([...readings('coinmarketcap', ['circulating']), ...newer], 'btc', now).source,
    'coinmarketcap',
  );
  assert.equal(selectAssetSupply([...old, ...newer], 'eth', now).circulating.value, null);
  const missingTime = selectAssetSupply(
    readings('coinmarketcap').map((row) => ({ ...row, source_published_at: null })),
    'btc',
    now,
  );
  assert.equal(missingTime.circulating.source_published_at, null);
});
test('supply switches away from failed collection and uses latest acquisition to break timestamp ties', () => {
  const primary = readings('coinmarketcap').map((row) => ({ ...row, issue: 'HTTP 429' }));
  const fallback = readings('coingecko');
  const selected = selectAssetSupply([...primary, ...fallback], 'btc', now);
  assert.equal(selected.source, 'coingecko');
  assert.equal(selected.delayed, false);
  const newerFallback = fallback.map((row) => ({ ...row, fetched_at: '2026-10-04T13:01:00.000Z' }));
  assert.equal(
    selectAssetSupply([...readings('coinmarketcap'), ...newerFallback], 'btc', now).source,
    'coingecko',
  );
  const restored = readings('coinmarketcap').map((row) => ({
    ...row,
    fetched_at: '2026-10-04T13:02:00.000Z',
  }));
  assert.equal(
    selectAssetSupply([...restored, ...newerFallback], 'btc', now).source,
    'coinmarketcap',
  );
});

test('supply API is read-only on cold, ready and incompatible storage and excludes job errors and tokens', async () => {
  await withTestDatabase(async (_, directory) => {
    const previous = process.env.NORTHSTAR_DATA_DIR;
    const call = (id = 'btc') =>
      GET(new Request(`http://localhost/api/assets/${id}/supply`), {
        params: Promise.resolve({ id }),
      });
    try {
      process.env.NORTHSTAR_DATA_DIR = path.join(directory, 'missing');
      assert.equal((await call('unknown')).status, 404);
      assert.equal((await call()).status, 503);
      assert.equal((await call('aave')).status, 503);
      assert.equal(existsSync(process.env.NORTHSTAR_DATA_DIR), false);
      process.env.NORTHSTAR_DATA_DIR = directory;
      const db = new Database(path.join(directory, 'northstar.sqlite'));
      try {
        migrate(db);
        db.prepare(
          "UPDATE feed_jobs SET error='SECRET /private/path', state='failed' WHERE id='cmc-quotes'",
        ).run();
        const before = db.prepare('SELECT * FROM feed_jobs').all();
        const response = await call();
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        const text = await response.text();
        const snapshot = SupplySnapshot.parse(JSON.parse(text));
        assert.equal(snapshot.circulating.value, null);
        assert.equal(snapshot.totalSupply.value, null);
        assert.equal(snapshot.delayed, true);
        for (const secret of ['SECRET', directory, 'csrf', 'worker_heartbeat'])
          assert.equal(text.includes(secret), false);
        assert.deepEqual(db.prepare('SELECT * FROM feed_jobs').all(), before);
        const addedAsset = await call('aave');
        assert.equal(addedAsset.status, 200);
        const aaveSupply = SupplySnapshot.parse(await addedAsset.json());
        assert.equal(aaveSupply.asset, 'aave');
        assert.equal(aaveSupply.totalSupply.value, null);
        assert.deepEqual(db.prepare('SELECT * FROM feed_jobs').all(), before);
        assert.equal(db.prepare('SELECT count(*) AS n FROM feed_refresh_requests').get().n, 0);
        assert.equal(
          db.prepare("SELECT value FROM feed_meta WHERE key='worker_heartbeat'").get(),
          undefined,
        );
        for (const version of [3, 99]) {
          db.pragma(`user_version = ${version}`);
          assert.equal((await call()).status, 503);
          assert.equal(db.pragma('user_version', { simple: true }), version);
        }
      } finally {
        db.close();
      }
    } finally {
      if (previous === undefined) delete process.env.NORTHSTAR_DATA_DIR;
      else process.env.NORTHSTAR_DATA_DIR = previous;
    }
  });
});
