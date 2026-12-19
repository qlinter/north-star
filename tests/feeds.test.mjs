import test from 'node:test';
import assert from 'node:assert/strict';
import { withTestDatabase } from './helpers/database.mjs';
import { migrate } from '../src/server/db/feed-database.ts';
import { claim, finish, requestRefresh, heartbeat } from '../src/server/db/feed-jobs.ts';
import { dashboard, saveSnapshot } from '../src/server/db/feeds.ts';
import { decimal, parseExactJson, multiply, shift } from '../src/server/data/decimal.ts';
import { parseFeed, sourceRequest, fetchFeed } from '../src/server/data/adapters.ts';
import { validLocalWrite } from '../src/server/data/request-guard.ts';

const at = '2026-09-22T04:00:00.000Z';
const later = '2026-09-22T04:00:10.000Z';
const hash = 'a'.repeat(64);
test('idle worker heartbeats avoid repeated WAL writes and renew within the online window', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    heartbeat(db, at);
    const changes = () => db.prepare('SELECT total_changes() AS n').get().n;
    const before = changes();
    heartbeat(db, '2026-09-22T04:00:02.000Z', 15);
    heartbeat(db, '2026-09-22T04:00:14.000Z', 15);
    assert.equal(changes(), before);
    heartbeat(db, '2026-09-22T04:00:15.000Z', 15);
    assert.equal(changes(), before + 1);
    // A restarted process publishes immediately even when the last beat is recent.
    heartbeat(db, '2026-09-22T04:00:16.000Z');
    assert.equal(changes(), before + 2);
  });
});

test('a worker heartbeat must fall within the dashboard snapshot window', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const now = Date.now() + 60000;
    const time = (offset) => new Date(now + offset).toISOString();
    for (const [offset, online] of [
      [-45000, false],
      [0, true],
      [1, false],
    ]) {
      heartbeat(db, time(offset));
      assert.equal(dashboard(db, time(0)).worker_online, online);
    }
  });
});

const reading = (value = '123.456') => ({
  binding_id: 'coinmarketcap:btc:price:v1',
  value,
  observed_at: at,
  source_published_at: at,
  period_start: null,
  period_end: null,
});
const result = (value = '123.456') => ({
  readings: [reading(value)],
  hash,
  state: 'partial',
  error: 'Other metrics missing',
});
function forceDue(db, job = 'cmc-quotes') {
  db.prepare("UPDATE feed_jobs SET next_run='9999-01-01T00:00:00.000Z'").run();
  db.prepare("UPDATE feed_jobs SET next_run='1970-01-01T00:00:00.000Z' WHERE id=?").run(job);
}

test('JSON numeric lexemes and arithmetic preserve exact decimals beyond IEEE precision', () => {
  const parsed = parseExactJson('{"value":9007199254740993123.1234567890123456789,"tiny":1.20e-8}');
  assert.equal(parsed.value, '9007199254740993123.1234567890123456789');
  assert.equal(decimal(parsed.tiny), '0.000000012');
  assert.equal(decimal('-0.0000'), '0');
  assert.equal(decimal('1e999'), null);
  assert.equal(decimal(null), null);
  assert.equal(shift('4.56789', -2), '0.0456789');
  assert.equal(multiply('1234567890123.123', '2.1'), '2592592569258.5583');
});
test('CMC selects registered identity and USD quote, preserves null and supply timestamps', () => {
  const input = parseExactJson(
    JSON.stringify({
      status: { error_code: 0 },
      data: [
        {
          id: 1,
          slug: 'bitcoin',
          symbol: 'BTC',
          last_updated: at,
          circulating_supply: 0,
          total_supply: null,
          quote: [
            { symbol: 'EUR', price: 55 },
            { symbol: 'USD', price: 123.45, percent_change_24h: -2.5, last_updated: later },
          ],
        },
      ],
    }),
  );
  const values = parseFeed('cmc-quotes', input, later);
  assert.equal(values.find((row) => row.binding_id.includes(':price:')).value, '123.45');
  assert.equal(values.find((row) => row.binding_id.includes(':change24h:')).value, '-0.025');
  assert.equal(
    values.find((row) => row.binding_id.includes(':circulating:')).source_published_at,
    at,
  );
  assert.equal(
    values.some((row) => row.binding_id.includes(':totalSupply:')),
    false,
  );
  input.data[0].slug = 'fake-bitcoin';
  assert.equal(parseFeed('cmc-quotes', input, later).length, 0);
});
test('daily chain parsing excludes incomplete UTC days and never relabels total24h as a day', () => {
  const yesterday = Date.parse('2026-09-21T00:00:00.000Z') / 1000;
  const today = yesterday + 86400;
  const values = parseFeed(
    'llama-dex-sol',
    {
      total24h: '999',
      totalDataChart: [
        [String(today), '20'],
        [String(yesterday), '10'],
      ],
    },
    at,
  );
  assert.equal(values[0].value, '10');
  assert.equal(values[0].period_start, '2026-09-21T00:00:00.000Z');
  assert.equal(values[0].period_end, '2026-09-22T00:00:00.000Z');
  assert.equal(values[0].source_published_at, null);
  assert.equal(parseFeed('llama-dex-sol', { total24h: '999' }, at).length, 0);
});

test('AAVE quotes use verified provider identities and preserve separate supply timestamps', () => {
  const keys = { cmc: '', glass: '', gecko: '' };
  assert.ok(
    new URL(sourceRequest('cmc-quotes', keys).url).searchParams
      .get('id')
      .split(',')
      .includes('7278'),
  );
  assert.ok(
    new URL(sourceRequest('cg-quotes', keys).url).searchParams
      .get('ids')
      .split(',')
      .includes('aave'),
  );
  const row = {
    id: '7278',
    slug: 'aave',
    symbol: 'AAVE',
    last_updated: at,
    circulating_supply: '15430000.123456789',
    total_supply: '16000000',
    quote: [
      {
        symbol: 'USD',
        price: '180.123456789',
        market_cap: '2777400000',
        volume_24h: '0',
        percent_change_24h: '-2',
        percent_change_7d: '3',
        last_updated: later,
      },
    ],
  };
  const input = { status: { error_code: 0 }, data: [row] };
  const readings = parseFeed('cmc-quotes', input, later);
  assert.equal(readings.length, 7);
  assert.equal(
    readings.find((r) => r.binding_id.includes(':circulating:')).source_published_at,
    at,
  );
  assert.equal(readings.find((r) => r.binding_id.includes(':price:')).value, '180.123456789');
  assert.equal(readings.find((r) => r.binding_id.includes(':volume24h:')).value, '0');
  assert.equal(
    parseFeed('cmc-quotes', { ...input, data: [{ ...row, slug: 'aave-old' }] }, later).length,
    0,
  );
  assert.equal(parseFeed('cmc-quotes', { ...input, data: [row, row] }, later).length, 0);
  const cg = {
    id: 'aave',
    symbol: 'aave',
    current_price: '179.987',
    market_cap: '2770000000',
    total_volume: '0',
    circulating_supply: '15430000.123456789',
    total_supply: '16000000',
    price_change_percentage_24h: '-2',
    price_change_percentage_7d_in_currency: '3',
    last_updated: at,
  };
  const fallback = parseFeed('cg-quotes', [cg], later);
  assert.equal(fallback.length, 7);
  assert.ok(
    fallback.every(
      (r) => r.binding_id.startsWith('coingecko:aave:') && r.source_published_at === at,
    ),
  );
  assert.equal(parseFeed('cg-quotes', [{ ...cg, symbol: 'other' }], later).length, 0);
});
test('stablecoin scope stays peggedUSD and Hyperliquid does not become cross-exchange OI', () => {
  const values = parseFeed(
    'llama-stables',
    [{ name: 'Solana', totalCirculatingUSD: { peggedUSD: '12', peggedEUR: '999' } }],
    at,
  );
  assert.equal(values[0].value, '12');
  const hl = parseFeed(
    'hl-perps',
    [
      { universe: [{ name: 'BTC' }] },
      [{ openInterest: '3.123', markPx: '10', funding: '-0.001', dayNtlVlm: '12' }],
    ],
    at,
  );
  assert.equal(hl[0].binding_id, 'hyperliquid:btc:openInterest:v1');
  assert.equal(hl[0].value, '31.23');
  assert.equal(hl[1].value, '-0.001');
});
test('public CMC requests omit keys; CoinGlass blocks without calling transport', () => {
  const keys = { cmc: '', glass: '', gecko: '' };
  const spec = sourceRequest('cmc-quotes', keys);
  assert.match(spec.url, /\/public-api\/v3/);
  assert.equal(spec.headers['X-CMC_PRO_API_KEY'], undefined);
  assert.throws(() => sourceRequest('glass-markets', keys), /未配置/);
  assert.throws(() => sourceRequest('unregistered-job', keys), /未注册/);
});
test('HTTP and application errors cannot become observations or expose raw secrets', async () => {
  const keys = { cmc: '', glass: 'synthetic-key', gecko: '' };
  await assert.rejects(
    fetchFeed(
      'glass-markets',
      keys,
      async () => new Response('{"code":"401","msg":"synthetic-key"}'),
    ),
    /CoinGlass 拒绝/,
  );
  await assert.rejects(
    fetchFeed('cmc-quotes', keys, async () => new Response('synthetic-key', { status: 429 })),
    /HTTP 429/,
  );
});
test('migration is repeatable and newer schema is rejected without a downgrade', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    migrate(db);
    assert.equal(db.prepare('SELECT count(*) n FROM feed_sources').get().n, 7);
    db.pragma('user_version=5');
    assert.throws(() => migrate(db), /Unsupported/);
    assert.equal(db.pragma('user_version', { simple: true }), 5);
  });
});
test('lease prevents duplicate work, expires after crash and fences old owner writes', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    forceDue(db);
    assert.equal(claim(db, 'first', at).id, 'cmc-quotes');
    assert.equal(claim(db, 'second', later), null);
    assert.equal(claim(db, 'second', '2026-09-22T04:01:01.000Z').id, 'cmc-quotes');
    assert.equal(
      finish(db, 'cmc-quotes', 'first', result(), at, '2026-09-22T04:01:02.000Z'),
      false,
    );
    assert.equal(
      finish(db, 'cmc-quotes', 'second', result(), at, '2026-09-22T04:01:02.000Z'),
      true,
    );
    assert.equal(dashboard(db, '2026-09-22T04:01:03.000Z').observation_count, 1);
  });
});
test('repeated data deduplicates; revisions including reversion preserve immutable snapshots', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    for (const value of ['123.456', '123.456', '200', '123.456']) {
      forceDue(db);
      claim(db, 'owner', at);
      finish(db, 'cmc-quotes', 'owner', result(value), at, later);
    }
    assert.equal(dashboard(db, later).observation_count, 3);
    const before = dashboard(db, later),
      snapshotId = saveSnapshot(db, before);
    forceDue(db);
    claim(db, 'owner', at);
    finish(db, 'cmc-quotes', 'owner', result('300'), at, later);
    const saved = JSON.parse(
      db.prepare('SELECT content FROM feed_snapshots WHERE id=?').get(snapshotId).content,
    );
    assert.equal(saved.values.find((row) => row.id === reading().binding_id).value, '123.456');
    assert.equal(dashboard(db, at).observation_count, 0);
    assert.equal(
      dashboard(db, at).values.find((row) => row.id === reading().binding_id).value,
      null,
    );
  });
});
test('failed refresh retains old timestamps, derives stale and cannot bypass backoff', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    forceDue(db);
    claim(db, 'owner', at);
    finish(db, 'cmc-quotes', 'owner', result(), at, later);
    const failedAt = '2026-09-22T04:30:00.000Z';
    forceDue(db);
    claim(db, 'owner', failedAt);
    finish(
      db,
      'cmc-quotes',
      'owner',
      { readings: [], hash: null, state: 'failed', error: 'offline' },
      failedAt,
      '2026-09-22T04:30:01.000Z',
    );
    const row = dashboard(db, '2026-09-22T04:31:00.000Z').values.find(
      (value) => value.id === reading().binding_id,
    );
    assert.equal(row.stale, true);
    assert.equal(row.fetched_at, later);
    assert.equal(row.issue, 'offline');
    const next = db.prepare("SELECT next_run FROM feed_jobs WHERE id='cmc-quotes'").get().next_run;
    assert.equal(requestRefresh(db, 'same-request', failedAt), true);
    assert.equal(requestRefresh(db, 'same-request', failedAt), false);
    assert.equal(
      db.prepare("SELECT next_run FROM feed_jobs WHERE id='cmc-quotes'").get().next_run,
      next,
    );
  });
});
test('quote fallback retries transient failures on its normal cadence and honors rate limits', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    for (let i = 0; i < 3; i++) {
      const started = `2026-09-22T04:0${i}:00.000Z`;
      const finished = `2026-09-22T04:0${i}:10.000Z`;
      db.prepare("UPDATE feed_jobs SET next_run=? WHERE id='cg-quotes'").run(started);
      assert.equal(claim(db, 'backup', started, ['cg-quotes']).id, 'cg-quotes');
      finish(
        db,
        'cg-quotes',
        'backup',
        { readings: [], hash: null, state: 'failed', error: 'network timeout' },
        started,
        finished,
      );
      assert.equal(
        db.prepare("SELECT next_run FROM feed_jobs WHERE id='cg-quotes'").get().next_run,
        `2026-09-22T04:0${i + 5}:10.000Z`,
      );
    }
    const started = '2026-09-22T04:10:00.000Z';
    db.prepare("UPDATE feed_jobs SET next_run=? WHERE id='cg-quotes'").run(started);
    assert.equal(claim(db, 'backup', started, ['cg-quotes']).id, 'cg-quotes');
    finish(
      db,
      'cg-quotes',
      'backup',
      { readings: [], hash: null, state: 'failed', error: 'HTTP 429', source_backoff_seconds: 900 },
      started,
      '2026-09-22T04:10:10.000Z',
    );
    assert.ok(
      db.prepare("SELECT next_run FROM feed_jobs WHERE id='cg-quotes'").get().next_run >=
        '2026-09-22T04:25:10.000Z',
    );
  });
});
test('invalid binding rolls back the entire publication batch', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    forceDue(db);
    claim(db, 'owner', at);
    assert.throws(
      () =>
        finish(
          db,
          'cmc-quotes',
          'owner',
          { ...result(), readings: [reading(), { ...reading(), binding_id: 'unknown' }] },
          at,
          later,
        ),
      /Invalid/,
    );
    assert.equal(dashboard(db, later).observation_count, 0);
  });
});
test('429 pauses all jobs from the same source while other sources can run', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    assert.equal(claim(db, 'owner', at).id, 'cmc-quotes');
    finish(
      db,
      'cmc-quotes',
      'owner',
      { readings: [], hash: null, state: 'failed', error: 'HTTP 429', source_backoff_seconds: 900 },
      at,
      later,
    );
    const next = claim(db, 'other', later);
    assert.notEqual(next.source, 'coinmarketcap');
    const cmc = dashboard(db, later).jobs.filter((job) => job.source === 'coinmarketcap');
    assert.ok(cmc.every((job) => job.next_run >= '2026-09-22T04:15:10.000Z'));
  });
});
test('partial data keeps normal cadence; presentation link repair retains stored observations', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    forceDue(db);
    claim(db, 'owner', at);
    finish(db, 'cmc-quotes', 'owner', result(), at, later);
    assert.equal(
      dashboard(db, later).jobs.find((job) => job.id === 'cmc-quotes').next_run,
      '2026-09-22T04:05:10.000Z',
    );
    const stored = JSON.parse(
      db.prepare('SELECT definition FROM feed_bindings WHERE id=?').get(reading().binding_id)
        .definition,
    );
    stored.url = 'https://example.com/obsolete';
    db.prepare('UPDATE feed_bindings SET definition=? WHERE id=?').run(
      JSON.stringify(stored),
      reading().binding_id,
    );
    migrate(db);
    assert.equal(dashboard(db, later).observation_count, 1);
    assert.match(
      dashboard(db, later).values.find((value) => value.id === reading().binding_id).url,
      /coinmarketcap/,
    );
  });
});
test('write guard rejects cross-origin, missing token, remote hosts and Unicode mismatch', () => {
  const token = 'abcd';
  const req = (
    origin = 'http://127.0.0.1:3000',
    supplied = token,
    url = 'http://127.0.0.1:3000/api/data/refresh',
  ) => new Request(url, { headers: { origin, 'x-northstar-token': supplied } });
  assert.equal(validLocalWrite(req(), token), true);
  assert.equal(
    validLocalWrite(
      new Request('http://localhost:3000/api/data/refresh', {
        headers: {
          host: '127.0.0.1:3000',
          origin: 'http://127.0.0.1:3000',
          'x-northstar-token': token,
        },
      }),
      token,
    ),
    true,
  );
  assert.equal(validLocalWrite(req('https://evil.example'), token), false);
  assert.equal(validLocalWrite(req(undefined, ''), token), false);
  assert.equal(
    validLocalWrite(req('http://example.test', token, 'http://example.test/api'), token),
    false,
  );
  assert.equal(validLocalWrite(req(undefined, 'éééé'), token), false);
});

test('clock skew never publishes quotes early and rejects either timestamp over one minute ahead', async () => {
  for (const delta of [30000, 60000, 60001])
    await withTestDatabase((db) => {
      migrate(db);
      const job = claim(db, 'skew', at, ['cmc-quotes']);
      const observed = new Date(Date.parse(at) + delta).toISOString();
      const input = result();
      input.readings[0].source_published_at = observed;
      const commit = () => finish(db, job.id, 'skew', input, at, at);
      if (delta > 60000) {
        assert.throws(commit, /Future observation/);
        return;
      }
      input.readings[0].observed_at = observed;
      commit();
      const current = (now) =>
        dashboard(db, now).values.find((v) => v.id === input.readings[0].binding_id);
      assert.equal(current(at).value, null);
      assert.equal(current(observed).value, '123.456');
    });
});
