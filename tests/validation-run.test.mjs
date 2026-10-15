import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { beginValidationRun } from '../scripts/lib/validation-run.mjs';

test('validation attempts retain previous artifacts and keep successful and failed latest indexes separate', async () => {
  const parent = path.resolve('.local/tests');
  await mkdir(parent, { recursive: true });
  const base = await mkdtemp(path.join(parent, 'validation-runs-'));
  const identity = { version: '0.1.4', build_id: 'same-build', browser: 'test-browser' };
  try {
    const now = new Date('2026-10-15T00:00:00Z');
    const first = await beginValidationRun(base, identity, now);
    await writeFile(path.join(first.directory, 'report.json'), 'first report');
    await writeFile(path.join(first.directory, 'screen.png'), 'first image');
    await first.complete('passed', 'report.json');
    const second = await beginValidationRun(base, identity, now);
    assert.notEqual(first.directory, second.directory);
    await writeFile(path.join(second.directory, 'report.json'), 'second report');
    await second.complete('passed', 'report.json');
    const failed = await beginValidationRun(base, identity, now);
    await failed.complete('failed');
    const read = async (name) => JSON.parse(await readFile(path.join(base, name), 'utf8'));
    assert.equal((await read('latest.json')).run_id, second.id);
    assert.equal((await read('latest-failed.json')).run_id, failed.id);
    assert.equal(await readFile(path.join(first.directory, 'report.json'), 'utf8'), 'first report');
    assert.equal(await readFile(path.join(first.directory, 'screen.png'), 'utf8'), 'first image');
    assert.equal((await read(`runs/${first.id}/run.json`)).status, 'passed');
    await assert.rejects(() => second.complete('failed'), /completion/);
    await assert.rejects(
      () => beginValidationRun(base, { ...identity, build_id: '../escape' }),
      /identity/,
    );
  } finally {
    assert.equal(path.dirname(path.resolve(base)), parent);
    await rm(base, { recursive: true, force: true });
  }
});
