import test from 'node:test';
import assert from 'node:assert/strict';
import { localIssues } from '../src/shared/storage.ts';
import { Health } from '../src/shared/contracts/health.ts';
import { classifyHealth } from '../scripts/launcher-health.mjs';

test('launcher accepts a readable cache even while the worker is offline', () => {
  assert.deepEqual(
    classifyHealth(200, {
      app: 'northstar',
      storage: { state: 'ready', issue: null },
      ingestion: 'worker_offline',
    }),
    { state: 'ready', worker: 'starting_or_offline' },
  );
});

test('launcher reports storage failure even when the app process answers', () => {
  assert.deepEqual(
    classifyHealth(503, {
      app: 'northstar',
      storage: { state: 'unavailable', issue: 'SCHEMA_INCOMPLETE' },
    }),
    { state: 'storage_unavailable', issue: 'SCHEMA_INCOMPLETE' },
  );
  assert.deepEqual(classifyHealth(200, { app: 'different' }), { state: 'unreachable' });
});

test('launcher and API accept only the shared storage issue codes', () => {
  const schema = Health.shape.storage.shape.issue;
  for (const issue of [...localIssues, 'private path', {}, null]) {
    const report = classifyHealth(503, {
      app: 'northstar',
      storage: { state: 'unavailable', issue },
    });
    assert.equal(report.issue, localIssues.includes(issue) ? issue : 'DATABASE_ERROR');
    assert.equal(schema.safeParse(issue).success, issue === null || localIssues.includes(issue));
  }
});
