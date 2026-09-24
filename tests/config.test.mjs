import test from 'node:test';
import assert from 'node:assert/strict';
import { publicConfiguration, readServerConfig, readStorageConfig } from '../src/server/config.ts';
import { errorResponse } from '../src/server/http.ts';

test('empty environment is valid and does not enable paid calls', () => {
  assert.equal(readServerConfig({}).ok, true);
  assert.deepEqual(publicConfiguration({}), {
    provider: 'deepseek',
    key_configured: false,
    model_configured: false,
    configuration_valid: true,
    calls_enabled: false,
  });
});
test('only configuration presence crosses the server boundary', () => {
  const environment = {
    DEEPSEEK_API_KEY: 'synthetic-private-key',
    DEEPSEEK_MODEL: 'test-model',
    NORTHSTAR_DATA_DIR: 'synthetic-private-directory',
  };
  const publicValue = publicConfiguration(environment);
  assert.equal(publicValue.key_configured, true);
  assert.equal(publicValue.calls_enabled, false);
  assert.doesNotMatch(JSON.stringify(publicValue), /synthetic-private|test-model/);
  const bad = readServerConfig({
    ...environment,
    DEEPSEEK_BASE_URL: 'https://example.com/private',
  });
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.fields, ['DEEPSEEK_BASE_URL']);
  assert.doesNotMatch(JSON.stringify(bad), /synthetic-private|example.com/);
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
  assert.equal(readServerConfig(invalidModel).ok, false);
  assert.throws(
    () => readStorageConfig({ NORTHSTAR_DATA_DIR: ' ' }),
    /Invalid local configuration/,
  );
});
