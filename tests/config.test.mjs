import test from 'node:test';
import assert from 'node:assert/strict';
import { readDataKeys, readStorageConfig } from '../src/server/config.ts';
import { errorResponse } from '../src/server/http.ts';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import path from 'node:path';

test('active data configuration defaults and keys remain server-side', () => {
  assert.deepEqual(readDataKeys({}), { cmc: '', gecko: '', glass: '' });
  assert.equal(readDataKeys({ COINMARKETCAP_API_KEY: ' synthetic ' }).cmc, 'synthetic');
  assert.ok(readStorageConfig({}).dataDirectory.endsWith('northstar'));
});

test('error responses are uncached with stable envelopes', async () => {
  const response = errorResponse('NOT_FOUND', '该接口尚未开放。', 404);
  assert.equal(response.status, 404);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal((await response.json()).error.code, 'NOT_FOUND');
});

test('storage validates its own configuration independently of the inactive model', () => {
  const invalidModel = { DEEPSEEK_BASE_URL: 'https://example.com' };
  assert.deepEqual(readStorageConfig(invalidModel), readStorageConfig({}));
  assert.throws(
    () => readStorageConfig({ NORTHSTAR_DATA_DIR: ' ' }),
    /Invalid local configuration/,
  );
});

test('maintenance commands reject blank data configuration before reading or creating a default directory', async () => {
  const root = path.resolve('.local/tests');
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(path.join(root, 'invalid-config-'));
  try {
    for (const [script, ...args] of [
      ['storage-backup.mjs', 'create'],
      ['storage-report.mjs', '--save'],
      ['runtime-observation.mjs', 'report'],
    ]) {
      const result = spawnSync(
        process.execPath,
        ['--conditions=react-server', path.resolve('scripts', script), ...args],
        {
          cwd: directory,
          env: { ...process.env, NORTHSTAR_DATA_DIR: ' ' },
          encoding: 'utf8',
          timeout: 15000,
          windowsHide: true,
        },
      );
      assert.equal(result.status, 1, script);
      assert.ok(!result.stderr.includes(directory), 'native paths must not leak to logs');
    }
    assert.deepEqual(await readdir(directory), []);
  } finally {
    if (path.dirname(path.resolve(directory)) !== root) throw new Error('Unsafe fixture cleanup');
    await rm(directory, { recursive: true, force: true });
  }
});
