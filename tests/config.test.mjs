import test from 'node:test';
import assert from 'node:assert/strict';
import { readDataKeys, readStorageConfig } from '../src/server/config.ts';
import { errorResponse } from '../src/server/http.ts';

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
