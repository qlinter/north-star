import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withTestDatabase } from './helpers/database.mjs';
import { migrate } from '../src/server/db/feed-database.ts';
import { claim, requestRefresh } from '../src/server/db/feed-jobs.ts';
import { dashboard, guideDashboard } from '../src/server/db/feeds.ts';
import { workOnce } from '../src/server/data/worker.ts';
import { metricGuides, guideReviewedAt } from '../src/config/metric-guide.ts';
import { assets } from '../src/config/assets.ts';

test('current guides cover three dimensions and only reviewed public source pages', () => {
  const review = JSON.parse(
    readFileSync(new URL('../docs/validation/public-guide-links.json', import.meta.url), 'utf8'),
  );
  const reviewed = new Map(review.sources.map((source) => [source.url, source]));
  const used = new Set();
  assert.equal(review.reviewed_at, guideReviewedAt);
  assert.deepEqual(Object.keys(metricGuides).sort(), assets.map((a) => a.slug).sort());
  for (const asset of assets) {
    const actual = metricGuides[asset.slug];
    assert.ok(actual.length >= 8);
    assert.deepEqual([...new Set(actual.map((m) => m.group))].sort(), [1, 2, 3]);
    assert.equal(new Set(actual.map((m) => m.key)).size, actual.length);
    for (const metric of actual) {
      assert.ok(metric.definition && metric.reading && metric.caution && metric.purpose);
      assert.ok(metric.links.length);
      for (const source of metric.links) {
        assert.equal(new URL(source.url).protocol, 'https:');
        assert.ok(source.note);
        const entry = reviewed.get(source.url);
        assert.equal(entry?.access, 'public', source.url);
        assert.ok(entry.evidence && entry.method);
        used.add(source.url);
      }
    }
  }
  assert.deepEqual([...used].sort(), [...reviewed.keys()].sort());
});

test('shared sources within an asset distinguish the target and explain how to view it', () => {
  for (const [asset, metrics] of Object.entries(metricGuides)) {
    const uses = new Map();
    for (const metric of metrics)
      for (const source of metric.links)
        uses.set(source.url, [...(uses.get(source.url) ?? []), { ...source, metric: metric.key }]);
    for (const [url, group] of uses) {
      if (group.length < 2) continue;
      assert.equal(
        new Set(group.map((source) => source.note)).size,
        group.length,
        `${asset}: ${url}`,
      );
      assert.equal(
        new Set(group.map((source) => source.steps?.join('\n'))).size,
        group.length,
        `${asset}: different metrics need different operations`,
      );
      for (const source of group)
        assert.ok(source.steps?.length >= 2, `${asset}/${source.metric}: viewing steps missing`);
    }
  }
});

test('default worker skips every legacy job even after refresh and restart registration', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    const calls = [];
    const transport = async (url) => {
      calls.push(String(url));
      throw new Error('offline fixture');
    };
    assert.equal(await workOnce(db, 'guide-test', transport), true);
    assert.equal(await workOnce(db, 'guide-test', transport), true);
    assert.equal(await workOnce(db, 'guide-test', transport), false);
    assert.equal(calls.length, 2);
    const runs = db.prepare('SELECT job_id FROM feed_runs ORDER BY job_id').all();
    assert.deepEqual(
      runs.map((r) => r.job_id),
      ['cg-quotes', 'cmc-quotes'],
    );
    const legacy = dashboard(db).jobs.filter((j) => !['cg-quotes', 'cmc-quotes'].includes(j.id));
    assert.ok(legacy.length > 0);
    assert.ok(legacy.every((j) => j.last_attempt === null));
    requestRefresh(db, 'guide-refresh', new Date().toISOString());
    migrate(db);
    assert.equal(await workOnce(db, 'restarted', transport), false);
    assert.equal(calls.length, 2);
    assert.deepEqual(
      dashboard(db).jobs.filter((j) => !['cg-quotes', 'cmc-quotes'].includes(j.id)),
      legacy,
    );
  });
});

test('public dashboard excludes paused jobs/values while internal archive remains intact', async () => {
  await withTestDatabase(async (db) => {
    migrate(db);
    const now = new Date().toISOString();
    const all = dashboard(db, now),
      visible = guideDashboard(db, now);
    assert.equal(visible.jobs.length, 2);
    assert.ok(visible.values.length > 0 && visible.values.length < all.values.length);
    assert.ok(visible.values.every((v) => ['cmc-quotes', 'cg-quotes'].includes(v.job)));
    assert.deepEqual(visible.source_reviews, []);
    assert.ok(all.source_reviews.length > 0);
    assert.deepEqual(visible, {
      ...all,
      values: all.values.filter((v) => ['cmc-quotes', 'cg-quotes'].includes(v.job)),
      jobs: all.jobs.filter((j) => ['cmc-quotes', 'cg-quotes'].includes(j.id)),
      source_reviews: [],
    });
    db.prepare(
      "UPDATE feed_jobs SET next_run='9999-01-01T00:00:00.000Z' WHERE id IN ('cmc-quotes','cg-quotes')",
    ).run();
    assert.equal(claim(db, 'guide', new Date().toISOString()), null);
    assert.equal(claim(db, 'empty', new Date().toISOString(), []), null);
  });
});
