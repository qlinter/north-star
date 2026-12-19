import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  inventory,
  contentInventory,
  combinedInventory,
  contentUses,
} from '../src/server/source-inventory.ts';
import { probeSource, scanSources, compareScans } from '../scripts/guide-source-audit.mjs';
import {
  dueReviews,
  reviewDate,
  validateFollowups,
  sourceMaintenanceReport,
} from '../src/shared/source-maintenance.ts';

const manifest = JSON.parse(
  readFileSync(new URL('../docs/validation/public-guide-links.json', import.meta.url), 'utf8'),
);

test('maintenance queue preserves unresolved content with recent evidence, reachable scans and shared contexts', () => {
  const sources = [
    {
      url: 'https://example.com/data',
      checked_at: '2026-10-05',
      uses: [
        { asset: 'btc', category: 'metric', metric: 'fees' },
        { asset: 'btc', category: 'basic', item: 'explorer' },
      ],
    },
    {
      url: 'https://example.com/event',
      checked_at: '2026-10-05',
      uses: [
        {
          asset: 'sol',
          category: 'event',
          item: 'planned',
          status: 'planned',
          date: null,
          reviewed_at: '2026-10-05',
        },
      ],
    },
  ];
  const followups = [
    {
      url: sources[0].url,
      attempted_at: '2026-10-05',
      reason: 'dynamic_content_unverified',
      notes: 'Fields not visible.',
    },
  ];
  const before = JSON.stringify(sources);
  const report = sourceMaintenanceReport(
    sources,
    {
      scanned_at: '2026-10-05T01:00:00Z',
      sources: sources.map((source) => ({ url: source.url, hint: 'reachable_only' })),
    },
    followups,
    new Date('2026-10-05T02:00:00Z'),
  );
  assert.equal(report.scan.status, 'available');
  assert.equal(report.counts.due_urls, 0);
  assert.equal(report.counts.manual_followups, 1);
  assert.equal(report.counts.pending_events, 1);
  assert.equal(report.tasks[0].uses.length, 2);
  assert.deepEqual(report.tasks[0].reasons, ['manual_followup']);
  assert.equal(report.tasks[0].manual.reason, 'dynamic_content_unverified');
  assert.equal(JSON.stringify(sources), before);
});

test('maintenance report distinguishes stale, absent, malformed and network-only scans and new inventory URLs', () => {
  const sources = [
    { url: 'https://example.com/data', checked_at: '2026-09-24', uses: [] },
    { url: 'https://example.com/new', checked_at: '2026-10-05', uses: [] },
  ];
  const now = new Date('2026-10-25T02:00:00Z');
  const scan = {
    scanned_at: '2026-10-05T01:00:00Z',
    sources: [
      { url: sources[0].url, hint: 'reachable_only' },
      { url: 'https://example.com/retired', hint: 'reachable_only' },
    ],
  };
  const stale = sourceMaintenanceReport(sources, scan, [], now);
  assert.equal(stale.scan.status, 'stale');
  assert.equal(stale.scan.retired_urls, 1);
  assert.equal(stale.counts.due_urls, 1);
  assert.equal(stale.counts.not_scanned, 1);
  assert.equal(sourceMaintenanceReport(sources, null, [], now).scan.status, 'missing');
  assert.equal(sourceMaintenanceReport(sources, {}, [], now).scan.status, 'invalid');
  for (const row of [null, {}, { url: '', hint: 'reachable_only' }]) {
    const invalid = sourceMaintenanceReport(sources, { ...scan, sources: [row] }, [], now);
    assert.equal(invalid.scan.status, 'invalid');
    assert.equal(invalid.counts.not_scanned, sources.length);
  }
  assert.equal(
    sourceMaintenanceReport(sources, { ...scan, scanned_at: '9999-01-01T00:00:00Z' }, [], now).scan
      .status,
    'invalid',
  );
  assert.equal(
    sourceMaintenanceReport(
      sources,
      { ...scan, sources: [{ url: sources[0].url, hint: 'network_error_hint' }] },
      [],
      now,
    ).scan.status,
    'network_unavailable',
  );
  assert.equal(
    sourceMaintenanceReport(
      sources,
      { ...scan, sources: [scan.sources[0], scan.sources[0]] },
      [],
      now,
    ).scan.status,
    'invalid',
  );
});

test('manual source follow-ups must belong to the current inventory and retain valid attempt evidence', () => {
  const sources = inventory(manifest);
  const entry = {
    url: sources[0].url,
    attempted_at: '2026-10-05',
    reason: 'access_restriction',
    notes: 'Anonymous check failed.',
  };
  assert.equal(validateFollowups({ sources: [entry] }, sources, '2026-10-05').length, 1);
  assert.throws(() => validateFollowups({ sources: [entry, entry] }, sources), /duplicate/);
  assert.throws(
    () =>
      validateFollowups({ sources: [{ ...entry, url: 'https://example.com/unused' }] }, sources),
    /Unused/,
  );
  assert.throws(
    () =>
      validateFollowups(
        { sources: [{ ...entry, attempted_at: '2026-10-06' }] },
        sources,
        '2026-10-05',
      ),
    /incomplete/,
  );
  assert.throws(
    () => validateFollowups({ sources: [{ ...entry, notes: '' }] }, sources),
    /incomplete/,
  );
});

test('editorial dates use the Shanghai calendar at the UTC boundary', () => {
  assert.equal(reviewDate(new Date('2026-10-04T16:01:00Z')), '2026-10-05');
  assert.equal(reviewDate(new Date('2026-10-04T15:59:00Z')), '2026-10-04');
});

test('all displayed content links have evidence and preserve duplicate use contexts', () => {
  const contentManifest = JSON.parse(
    readFileSync(new URL('../docs/validation/public-content-links.json', import.meta.url), 'utf8'),
  );
  const content = contentInventory(contentManifest);
  assert.equal(content.length, contentUses().size);
  const sources = combinedInventory(inventory(manifest), content);
  assert.equal(
    sources.length,
    new Set([...inventory(manifest), ...content].map((source) => source.url)).size,
  );
  assert.deepEqual(
    [...new Set(sources.flatMap((source) => source.uses.map((use) => use.category)))].sort(),
    ['basic', 'development', 'ecosystem', 'event', 'metric', 'news', 'supply'],
  );
  const shared = sources.find((source) => source.url === 'https://aave.com/docs/ecosystem/aave');
  assert.ok(shared.uses.some((use) => use.category === 'metric'));
  assert.ok(shared.uses.some((use) => use.category === 'supply'));
  assert.equal(shared.reviews.length, 2);
  const sharedFixture = combinedInventory(
    [{ url: shared.url, checked_at: '2026-10-15', uses: [] }],
    [{ url: shared.url, checked_at: '2026-10-04', uses: [] }],
  )[0];
  assert.equal(sharedFixture.checked_at, '2026-10-04');
  assert.equal(sharedFixture.reviews.length, 2);
  assert.throws(
    () => contentInventory({ ...contentManifest, sources: contentManifest.sources.slice(1) }),
    /no review/,
  );
  assert.throws(
    () =>
      contentInventory({
        ...contentManifest,
        sources: [...contentManifest.sources, contentManifest.sources[0]],
      }),
    /Duplicate/,
  );
  const documented = structuredClone(contentManifest);
  delete documented.sources.find((source) => source.method === 'documented-reference').reference;
  assert.throws(() => contentInventory(documented), /repository reference/);
  const latestReview = sources
    .map((source) => source.checked_at)
    .sort()
    .at(-1);
  const afterReviewWindow = new Date(`${latestReview}T00:00:00.000Z`);
  afterReviewWindow.setUTCDate(afterReviewWindow.getUTCDate() + 366);
  const due = dueReviews(sources, afterReviewWindow.toISOString().slice(0, 10));
  assert.equal(due.length, sources.length);
  assert.ok(due.some((source) => source.uses.some((use) => use.category === 'ecosystem')));
});

test('network-unavailable scans are not baselines for false source recoveries', () => {
  const picked = inventory(manifest).slice(0, 1);
  const result = compareScans(
    picked,
    [{ url: picked[0].url, hint: 'reachable_only' }],
    {
      scanned_at: '2026-10-04T16:00:00Z',
      sources: [{ url: picked[0].url, hint: 'network_error_hint' }],
      probe_status: 'network_unavailable',
    },
    '2026-10-05',
  );
  assert.equal(result.compared_to, null);
  assert.deepEqual(result.recovered, []);
  const planned = [
    {
      url: 'https://example.com/status',
      checked_at: '2026-10-05',
      uses: [{ asset: 'sol', category: 'event', item: 'alpenglow', status: 'planned', date: null }],
    },
  ];
  assert.equal(
    compareScans(planned, [{ hint: 'reachable_only' }], null, '2026-10-05').event_followups.length,
    1,
  );
});

test('every current guide link has a dated source review and affected metrics', () => {
  const sources = inventory(manifest);
  assert.equal(sources.length, 41);
  assert.equal(
    sources.reduce((sum, source) => sum + source.uses.length, 0),
    62,
  );
  assert.ok(sources.every((source) => source.checked_at >= manifest.reviewed_at));
  assert.equal(sources.filter((source) => source.replaces).length, 6);

  assert.throws(() => inventory({ ...manifest, sources: manifest.sources.slice(1) }), /no review/);
  assert.throws(
    () => inventory({ ...manifest, sources: [...manifest.sources, manifest.sources[0]] }),
    /Duplicate source/,
  );
  assert.throws(
    () =>
      inventory({
        ...manifest,
        sources: [{ ...manifest.sources[0], checked_at: '' }, ...manifest.sources.slice(1)],
      }),
    /review is incomplete/,
  );
  assert.throws(
    () =>
      inventory({
        ...manifest,
        sources: [
          { ...manifest.sources[0], url: 'https://127.0.0.1/private' },
          ...manifest.sources.slice(1),
        ],
      }),
    /Unsafe source URL/,
  );
});

test('transport scan reports hints without certifying data access', async () => {
  const source = { url: 'https://example.com/chart' };
  const ok = await probeSource(source, async (_url, init) => {
    assert.equal(init.redirect, 'manual');
    assert.equal(init.credentials, 'omit');
    return new Response('<html>Empty chart</html>', { status: 200 });
  });
  assert.equal(ok.hint, 'reachable_only');
  const login = await probeSource(
    source,
    async () =>
      new Response('', {
        status: 302,
        headers: { location: 'https://example.com/login?return_token=private' },
      }),
  );
  assert.deepEqual(login, {
    url: source.url,
    status: 302,
    hint: 'login_redirect_hint',
    redirect_url: 'https://example.com/login',
  });
  const blocked = await probeSource(source, async () => new Response('', { status: 403 }));
  assert.equal(blocked.hint, 'access_block_hint');
  const offline = await probeSource(source, async () => {
    throw new Error('private path');
  });
  assert.deepEqual(offline, { url: source.url, status: null, hint: 'network_error_hint' });
  const results = await scanSources(
    [source, { url: 'https://example.com/other' }],
    async (url) => new Response('', { status: url.endsWith('other') ? 404 : 200 }),
    2,
  );
  assert.deepEqual(
    results.map((row) => row.hint),
    ['reachable_only', 'missing_page_hint'],
  );
});

test('review queue distinguishes new page failures, network failures, recovery and due dates', () => {
  const picked = ['first', 'second', 'third'].map((name) => ({
    url: 'https://example.com/' + name,
    checked_at: '2026-09-24',
    uses: [{ asset: 'btc', category: 'metric', metric: name }],
  }));
  const previous = {
    scanned_at: '2026-09-29T00:00:00.000Z',
    sources: [
      { url: picked[0].url, hint: 'reachable_only' },
      { url: picked[1].url, hint: 'reachable_only' },
      { url: picked[2].url, hint: 'missing_page_hint' },
    ],
  };
  const result = compareScans(
    picked,
    [
      { url: picked[0].url, hint: 'network_error_hint' },
      { url: picked[1].url, hint: 'missing_page_hint' },
      { url: picked[2].url, hint: 'reachable_only' },
    ],
    previous,
    '2026-10-24',
  );
  assert.deepEqual(
    result.new_anomalies.map((row) => row.kind),
    ['network', 'page_or_access'],
  );
  assert.deepEqual(
    result.recovered.map((row) => row.url),
    [picked[2].url],
  );
  assert.equal(result.due_reviews.length, 3);
  assert.equal(result.due_reviews[0].due_at, '2026-10-24');
  assert.equal(result.pending_review.length, 3);
  assert.deepEqual(result.pending_review[2].reasons, ['recovery', 'review_due']);
  assert.deepEqual(dueReviews(picked, '2026-10-23'), []);
  assert.equal(
    compareScans(
      picked,
      [{ hint: 'reachable_only' }, { hint: 'reachable_only' }, { hint: 'reachable_only' }],
      null,
      '2026-09-30',
    ).pending_review.length,
    0,
  );
});
