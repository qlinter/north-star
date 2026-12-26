import assert from 'node:assert/strict';
import test from 'node:test';
import { formatted, commonPriceSource } from '../src/components/market/format.ts';
import { withTestDatabase } from './helpers/database.mjs';
import followups from '../docs/validation/source-followups.json' with { type: 'json' };
import evidence from '../docs/validation/public-guide-links.json' with { type: 'json' };
import { researchIndex } from '../src/config/research-index.ts';
import { researchTopics } from '../src/config/research-topics.ts';
import { feedBindings } from '../src/config/feeds.ts';
import { selectMarketRows } from '../src/shared/market-policy.ts';
import { marketBreadth, upcoming, biggestChange } from '../src/shared/overview.ts';
import { expireDirectory } from '../src/shared/directory-quotes.ts';
import { directoryQuotes } from '../src/server/directory-quotes.ts';
import { prepareMarketDatabase } from '../src/server/db/feed-database.ts';

test('all guide metrics are reachable by topic, using original metric and source links', () => {
  const dates = new Map(evidence.sources.map((item) => [item.url, item.checked_at]));
  const pending = new Set(followups.sources.map((item) => item.url));
  for (const { links } of researchIndex)
    for (const link of links) {
      assert.equal(link.checked, dates.get(link.url));
      assert.equal(Boolean(link.pending), pending.has(link.url));
      assert.ok(
        Object.keys(link).every((key) => ['url', 'label', 'checked', 'pending'].includes(key)),
      );
    }
  assert.equal(researchIndex.length, 55);
  assert.equal(new Set(researchIndex.map((r) => r.href)).size, 55);
  assert.ok(
    researchIndex.every(
      (r) => r.topics.length && r.links.every((l) => l.url.startsWith('https://') && l.checked),
    ),
  );
  assert.equal(researchTopics.length, 8);
  assert.ok(researchTopics.every((t) => researchIndex.some((i) => i.topics.includes(t.id))));
  assert.deepEqual(
    researchIndex.filter((i) => i.topics.includes('etf')).map((i) => i.slug),
    ['btc', 'eth'],
  );
  assert.ok(!researchIndex.some((i) => i.slug === 'aave' && i.topics.includes('capital')));
});
test('breadth uses fresh supplements, separates missing and unchanged, and ranks negative returns', () => {
  const make = (asset, value, stale = false, source = 'coinmarketcap', metric = 'change24h') => ({
    ...feedBindings.find((r) => r.asset === asset && r.source === source && r.metric === metric),
    value,
    stale,
  });
  const data = [
    make('btc', '0.6', true),
    make('btc', '0.04', false, 'coingecko'),
    make('eth', '0'),
    make('bnb', '-0.04'),
    make('aave', '0.1', true),
    make('sol', '-0.03', false, 'coinmarketcap', 'change7d'),
    make('eth', '-0.04', false, 'coinmarketcap', 'change7d'),
  ];
  const { up, down, flat, missing, day, week } = marketBreadth(selectMarketRows(data));
  assert.deepEqual({ up, down, flat, missing }, { up: 1, down: 1, flat: 1, missing: 3 });
  assert.equal(day.slug, 'btc');
  assert.equal(day.value.source, 'coingecko');
  assert.equal(week.slug, 'sol');
  assert.equal(marketBreadth(selectMarketRows([])).day, undefined);
});
test('visit changes use absolute relative magnitude, only if comparable', () => {
  const rows = [
    ['btc', '100', '5', '+5.00%'],
    ['eth', '10', '-1', '-10.00%'],
    ['sol', '0', '100', null],
  ].map(([asset, value, delta, percent]) => ({
    asset,
    cells: [{ metric: 'price', before: { value }, change: { delta, percent } }],
  }));
  assert.equal(biggestChange(rows, 'price').asset, 'eth');
  assert.equal(biggestChange(rows, 'marketCap'), undefined);
});
test('event preview includes pending dated records from today through day seven only', () => {
  const events = ['2026-12-12', '2026-12-13', '2026-12-20', '2026-12-21', null].map((date) => ({
    date,
    status: 'planned',
  }));
  events.push({ date: '2026-12-13', status: 'confirmed' });
  assert.deepEqual(upcoming({ asOf: '2026-12-13', events }), events.slice(1, 3));
});
test('directory reads sparse weekly prices from one binding and does not write', () =>
  withTestDatabase((db) => {
    prepareMarketDatabase(db);
    const now = '2026-12-14T00:00:00.000Z';
    const add = db.prepare(
      'INSERT INTO feed_observations (id,binding_id,value,observed_at,source_published_at,fetched_at,available_at,revision,response_sha256,adapter_version) VALUES (?,?,?,?,?,?,?,1,?,?)',
    );
    const seed = (id, age, value, source = 'coinmarketcap', delay = 0) => {
      const stamp = new Date(Date.parse(now) - age * 3600000).toISOString();
      add.run(
        id,
        source + ':btc:price:v1',
        value,
        stamp,
        stamp,
        stamp,
        new Date(Date.parse(stamp) + delay * 3600000).toISOString(),
        'a'.repeat(64),
        'directory-test',
      );
    };
    seed('now', 0, '100');
    seed('other', 8, '190', 'coingecko');
    seed('previous', 15, '90');
    const revised = new Date(Date.parse(now) - 15 * 3600000).toISOString();
    db.prepare(
      'INSERT INTO feed_observations (id,binding_id,value,observed_at,source_published_at,fetched_at,available_at,revision,response_sha256,adapter_version) VALUES (?,?,?,?,?,?,?,2,?,?)',
    ).run(
      'revised',
      'coinmarketcap:btc:price:v1',
      '93',
      revised,
      revised,
      now,
      now,
      'c'.repeat(64),
      'late-test',
    );
    seed('older', 16, '80');
    seed('expired', 169, '120');
    seed('future', 25, '200', 'coinmarketcap', 30);
    db.pragma('query_only=ON');
    const { quotes } = directoryQuotes(db, now);
    assert.equal(quotes.length, 6);
    const btc = quotes.find((q) => q.slug === 'btc');
    assert.equal(btc.price.value, '100');
    assert.equal(btc.points.length, 28);
    assert.equal(btc.coverage.filled, 2);
    assert.equal(btc.coverage.total, 28);
    assert.equal(btc.coverage.latest, btc.price.observed_at);
    const stale = directoryQuotes(
      db,
      new Date(Date.parse(now) + 3600000).toISOString(),
    ).quotes.find((q) => q.slug === 'btc');
    assert.equal(stale.price, undefined);
    assert.deepEqual(stale.points, []);
    assert.equal(stale.coverage.filled, 2);
    assert.equal(stale.coverage.latest, btc.price.observed_at);
    assert.equal(btc.points[26], null);
    assert.deepEqual(
      btc.points.filter(Boolean).map((p) => p.y),
      [90, 100],
    );
    assert.deepEqual(quotes.find((q) => q.slug === 'aave').points, []);
  }));

test('directory source selection still accounts for market fields outside the three displayed columns', () =>
  withTestDatabase((db) => {
    prepareMarketDatabase(db);
    const now = '2026-12-14T00:00:00.000Z';
    const insert = db.prepare(
      'INSERT INTO feed_observations (id,binding_id,value,observed_at,fetched_at,available_at,revision,response_sha256,adapter_version) VALUES (?,?,?,?,?,?,1,?,?)',
    );
    for (const [id, value] of [
      ['coinmarketcap:btc:price:v1', '100'],
      ['coingecko:btc:price:v1', '101'],
      ['coingecko:btc:volume24h:v1', '0'],
    ])
      insert.run(id, id, value, now, now, now, 'a'.repeat(64), 'directory-test');
    db.pragma('query_only=ON');
    const btc = directoryQuotes(db, now).quotes.find((quote) => quote.slug === 'btc');
    assert.equal(btc.price.source, 'coingecko');
    assert.equal(btc.price.value, '101');
    assert.deepEqual(btc.points.filter(Boolean), [{ x: 1, y: 101 }]);
  }));

test('price captions combine only one source and one displayed minute without changing quote times', () => {
  const first = { source: 'coinmarketcap', source_published_at: '2026-12-10T05:00:01.000Z' };
  const second = { ...first, source_published_at: '2026-12-10T05:00:59.999Z' };
  assert.match(commonPriceSource([first, second]), /CoinMarketCap · 12\/10 13:00/);
  assert.equal(second.source_published_at, '2026-12-10T05:00:59.999Z');
  assert.equal(commonPriceSource([first, { ...first, source: 'coingecko' }]), null);
  assert.equal(
    commonPriceSource([first, { ...first, source_published_at: '2026-12-10T05:01:00.000Z' }]),
    null,
  );
  assert.equal(commonPriceSource([first, undefined]), null);
  assert.equal(commonPriceSource([{ ...first, source_published_at: null }]), null);
});

test('small changes retain direction while a flat quote stays zero', () => {
  const percent = (value) => formatted({ metric: 'change24h', unit: 'ratio', asset: 'btc', value });
  assert.equal(percent('0.0000312'), '+0.003%');
  assert.equal(percent('-0.0000017'), '-0.0002%');
  assert.equal(percent('0'), '0%');
  assert.equal(percent('0.01745'), '+1.75%');
});

test('directory independently ages prices, changes and trends without a new response', () => {
  const now = Date.now(),
    observed_at = new Date(now).toISOString();
  const price = { value: '12', observed_at, maxAgeSeconds: 900 };
  const data = {
    asOf: observed_at,
    quotes: [
      { price, week: price, day: { ...price, maxAgeSeconds: 1000 }, points: [{ x: 0, y: 1 }] },
    ],
  };
  const at = (offset) => expireDirectory(data, now + offset).quotes[0];
  assert.equal(at(900000).price, price);
  assert.equal(at(900001).price, undefined);
  assert.equal(at(900001).week, undefined);
  assert.equal(at(900001).day.value, '12');
  assert.deepEqual(at(900001).points, []);
  assert.equal(at(-1).price, undefined);
  assert.equal(data.quotes[0].points.length, 1);
});
