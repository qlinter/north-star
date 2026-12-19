import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, copyFile, writeFile, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  contentMaintenanceList,
  readContentMaintenance,
} from '../src/server/content-maintenance.ts';
import { assetEvents } from '../src/config/asset-events.ts';
import { isPendingEvent } from '../src/shared/asset-events.ts';
import { sourceMaintenanceReport } from '../src/shared/source-maintenance.ts';

test('content tasks merge URL contexts and reasons, sort overdue events first and share CLI counts', () => {
  const sources = [
    {
      url: 'https://example.com/data',
      checked_at: '2026-09-24',
      uses: [
        { asset: 'btc', category: 'metric', metric: 'hodl' },
        { asset: 'eth', category: 'ecosystem', item: 'aave' },
      ],
    },
    {
      url: 'https://example.com/event',
      checked_at: '2026-10-15',
      uses: [
        { asset: 'sol', category: 'event', item: 'event', status: 'planned', date: '2026-10-21' },
      ],
    },
    { url: 'https://example.com/ready', checked_at: '2026-10-15', uses: [] },
  ];
  const followups = [
    {
      url: sources[0].url,
      attempted_at: '2026-10-15',
      reason: 'dynamic_content_unverified',
      notes: 'dynamic fields',
    },
  ];
  const before = JSON.stringify({ sources, followups });
  const now = new Date('2026-10-28T05:00:00Z');
  const cli = sourceMaintenanceReport(sources, null, followups, now);
  const result = contentMaintenanceList(sources, followups, now);
  assert.equal(result.as_of, '2026-10-28');
  assert.equal(result.tasks[0].checked_at, '2026-10-15');
  assert.equal(result.tasks.length, 2);
  assert.equal(result.tasks[0].url, sources[1].url);
  assert.deepEqual(result.tasks[1].reasons, ['manual_followup', 'review_due']);
  assert.equal(result.tasks[1].uses.length, 2);
  assert.equal(result.tasks[1].due_at, '2026-10-24');
  assert.equal(result.counts.due, cli.counts.due_urls);
  assert.equal(result.counts.manual, cli.counts.manual_followups);
  assert.equal(result.counts.events, cli.counts.pending_events);
  assert.ok(result.tasks.every((task) => !task.reasons.includes('not_scanned')));
  assert.equal(JSON.stringify({ sources, followups }), before);
});

test('content due dates use the Shanghai day boundary and keep planned events pending independently', () => {
  const sources = [{ url: 'https://example.com', checked_at: '2026-09-24', uses: [] }];
  assert.equal(contentMaintenanceList(sources, [], new Date('2026-10-23T15:59:59Z')).counts.due, 0);
  assert.equal(contentMaintenanceList(sources, [], new Date('2026-10-23T16:00:00Z')).counts.due, 1);
  assert.equal(contentMaintenanceList([], [], new Date('2026-10-28')).tasks.length, 0);
});

test('settings reads current records without writing or fetching and degrades clearly on broken records', async () => {
  const parent = path.resolve('.local/tests');
  await mkdir(parent, { recursive: true });
  const root = await mkdtemp(path.join(parent, 'content-maintenance-'));
  const directory = path.join(root, 'docs', 'validation');
  await mkdir(directory, { recursive: true });
  const names = ['public-guide-links.json', 'public-content-links.json', 'source-followups.json'];
  try {
    for (const name of names)
      await copyFile(path.join('docs/validation', name), path.join(directory, name));
    // Keep the I/O fixture independent of normal editorial evidence updates.
    // Boundary and ordering rules are covered by the fixed synthetic cases above.
    for (const name of names.slice(0, 2)) {
      const manifest = JSON.parse(await readFile(path.join(directory, name), 'utf8'));
      for (const source of manifest.sources)
        source.checked_at =
          source.url === 'https://mempool.space/mining' ? '2098-11-01' : '2099-01-01';
      await writeFile(path.join(directory, name), JSON.stringify(manifest));
    }
    await writeFile(
      path.join(directory, names[2]),
      JSON.stringify({
        sources: [
          {
            url: 'https://mempool.space/mining',
            attempted_at: '2099-01-01',
            reason: 'dynamic_content_unverified',
            notes: 'Fixture: verify dynamic mining fields.',
          },
        ],
      }),
    );
    const content = JSON.parse(await readFile(path.join(directory, names[1]), 'utf8'));
    for (const reference of new Set(content.sources.map((row) => row.reference).filter(Boolean)))
      await writeFile(path.join(root, reference), 'fixture source identity');
    const before = await Promise.all(
      names.map(async (name) => ({
        text: await readFile(path.join(directory, name), 'utf8'),
        modified: (await stat(path.join(directory, name))).mtimeMs,
      })),
    );
    const report = await readContentMaintenance(new Date('2099-01-01T05:00:00Z'), root);
    assert.equal(report.state, 'ready');
    const pending = Object.values(assetEvents)
      .flat()
      .filter((event) => isPendingEvent(event.status));
    assert.deepEqual(report.data.counts, {
      total: 1 + new Set(pending.map((event) => event.source.url)).size,
      due: 1,
      manual: 1,
      events: pending.length,
    });
    assert.ok(!JSON.stringify(report).includes(root));
    for (let i = 0; i < names.length; i++) {
      assert.equal(await readFile(path.join(directory, names[i]), 'utf8'), before[i].text);
      assert.equal((await stat(path.join(directory, names[i]))).mtimeMs, before[i].modified);
    }
    await writeFile(path.join(directory, names[2]), '{');
    assert.deepEqual(await readContentMaintenance(new Date('2099-01-01'), root), {
      state: 'unavailable',
    });
  } finally {
    assert.equal(path.dirname(path.resolve(root)), parent);
    await rm(root, { recursive: true, force: true });
  }
});
