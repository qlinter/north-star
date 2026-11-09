import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assetEvents } from '../src/config/asset-events.ts';
import { researchNews } from '../src/config/research-news.ts';
import { feedAssets } from '../src/config/market-catalog.ts';
import { recentObservations, observationDate } from '../src/shared/recent-observations.ts';

const now = new Date('2026-10-28T05:00:00Z');
const date = (offset) =>
  new Date(Date.parse('2026-10-28T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
const event = (id, status, when, reviewedAt = '2026-10-28') => ({
  id,
  title: id,
  summary: id,
  status,
  date: when,
  reviewedAt,
  dateKind:
    status === 'confirmed' ? 'occurred' : status === 'announced' ? 'announcement' : 'expected',
  source: { label: 'Official', url: `https://example.com/${id}` },
});
const news = (id, publishedAt, reviewedAt = '2026-10-28', url = `https://example.com/${id}`) => ({
  id,
  title: id,
  summary: id,
  assets: ['eth'],
  kind: 'official',
  publishedAt,
  reviewedAt,
  source: { label: 'Official', url },
});

test('observation windows follow Shanghai days, retain unresolved plans and exclude future evidence', () => {
  assert.equal(observationDate(new Date('2026-10-27T15:59:59Z')), '2026-10-27');
  assert.equal(observationDate(new Date('2026-10-27T16:00:00Z')), '2026-10-28');
  const items = [
    event('edge', 'confirmed', date(-30)),
    event('old', 'confirmed', date(-31)),
    event('next', 'planned', date(60)),
    event('far', 'planned', date(61)),
    event('past-plan', 'planned', date(-300)),
    event('unknown', 'planned', null),
    event('future-review', 'confirmed', date(-1), date(1)),
    event('future-confirmed', 'confirmed', date(1)),
    event('announcement', 'announced', date(-2)),
    event('cancelled', 'cancelled', date(-3)),
  ];
  const result = recentObservations(now, { eth: items }, []);
  assert.deepEqual(
    new Set(result.events.map((row) => row.id)),
    new Set(['edge', 'next', 'past-plan', 'unknown', 'announcement', 'cancelled']),
  );
  assert.equal(result.pending, 3);
  assert.equal(result.events.find((row) => row.id === 'past-plan').status, 'planned');
  assert.equal(result.events.find((row) => row.id === 'past-plan').overdue, true);
  assert.equal(result.events.find((row) => row.id === 'unknown').overdue, false);
});

test('postponed, overdue, upcoming and undated plans precede recent history without mutating catalogs', () => {
  const entries = {
    eth: [
      event('recent', 'confirmed', date(-1)),
      event('undated', 'planned', null),
      event('later', 'planned', date(10)),
      event('soon', 'planned', date(1)),
      event('due', 'planned', date(-1)),
      event('postponed', 'postponed', null),
      event('older', 'confirmed', date(-3)),
    ],
  };
  const before = JSON.stringify(entries);
  assert.deepEqual(
    recentObservations(now, entries, []).events.map((row) => row.id),
    ['postponed', 'due', 'soon', 'later', 'undated', 'recent', 'older'],
  );
  assert.equal(JSON.stringify(entries), before);
  assert.deepEqual(recentObservations(now, {}, []), {
    asOf: '2026-10-28',
    events: [],
    news: [],
    pending: 0,
  });
});

test('news uses publication dates, rejects future or old material and deduplicates event and article URLs', () => {
  const items = [
    news('edge', date(-30)),
    news('old', date(-31)),
    news('future', date(1)),
    news('unchecked', date(-1), date(1)),
    news('invalid-order', date(-1), date(-2)),
    news('new', date(-1)),
    news('copy', date(-2), '2026-10-28', 'https://example.com/new'),
    news('already-event', date(-1), '2026-10-28', 'https://example.com/confirmed'),
  ];
  const original = JSON.stringify(items);
  const result = recentObservations(
    now,
    { eth: [event('confirmed', 'confirmed', date(-2))] },
    items,
  );
  assert.deepEqual(
    result.news.map((row) => row.id),
    ['new', 'edge'],
  );
  assert.equal(JSON.stringify(items), original);
  assert.equal(
    result.news[1].publishedAt,
    date(-30),
    'review date must not make an older article appear new',
  );
});

test('curated news has canonical public sources, supported assets and dated content evidence', async () => {
  const manifest = JSON.parse(
    await readFile(
      new URL('../docs/validation/public-content-links.json', import.meta.url),
      'utf8',
    ),
  );
  assert.equal(new Set(researchNews.map((item) => item.id)).size, researchNews.length);
  assert.equal(new Set(researchNews.map((item) => item.source.url)).size, researchNews.length);
  for (const item of researchNews) {
    assert.match(item.id, /^[a-z][a-z0-9-]+$/);
    assert.ok(item.title && item.summary && item.source.label);
    assert.ok(item.assets.length && new Set(item.assets).size === item.assets.length);
    assert.ok(item.assets.every((asset) => feedAssets.some((row) => row.slug === asset)));
    const url = new URL(item.source.url);
    assert.equal(url.protocol, 'https:');
    assert.equal(url.search + url.hash + url.username + url.password, '');
    for (const value of [item.publishedAt, item.reviewedAt]) {
      assert.match(value, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(new Date(value).toISOString().slice(0, 10), value);
    }
    assert.ok(item.publishedAt <= item.reviewedAt);
    assert.ok(
      manifest.sources.some(
        (row) => row.url === item.source.url && row.checked_at >= item.reviewedAt,
      ),
    );
  }
});

test('current evidence separates completed Votor from undated Rotor and withdrawn Hoodi scheduling', () => {
  const votor = assetEvents.sol.find((row) => row.id === 'alpenglow');
  assert.equal(votor.status, 'confirmed');
  assert.equal(votor.dateKind, 'occurred');
  const rotor = assetEvents.sol.find((row) => row.id === 'alpenglow-rotor');
  assert.equal(rotor.status, 'planned');
  assert.equal(rotor.date, null);
  const hoodi = assetEvents.eth.find((row) => row.id === 'glamsterdam-hoodi');
  assert.equal(hoodi.status, 'postponed');
  assert.equal(hoodi.date, null);
  assert.match(hoodi.summary, /测试网/);
  const evidenceDate = [votor, rotor, hoodi]
    .map((row) => row.reviewedAt)
    .sort()
    .at(-1);
  const result = recentObservations(new Date(`${evidenceDate}T05:00:00Z`));
  assert.ok(result.events.some((row) => row.id === rotor.id && row.status === 'planned'));
  assert.ok(result.events.some((row) => row.id === hoodi.id && row.status === 'postponed'));
  assert.ok(
    result.events
      .filter((row) => ['planned', 'postponed'].includes(row.status))
      .every((row) => row.id !== votor.id),
  );
});
