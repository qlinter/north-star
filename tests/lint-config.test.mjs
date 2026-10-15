import test from 'node:test';
import assert from 'node:assert/strict';
import { ESLint } from 'eslint';

test('lint skips generated files at any depth while checking real script subdirectories', async () => {
  const eslint = new ESLint();
  for (const file of [
    '.next/server/app/page.js',
    'scripts/feasibility/.next/server/app/page.js',
    'scripts/feasibility/.next/types/validator.ts',
    'scripts/feasibility/next-env.d.ts',
    '.local/tests/fixture.ts',
  ])
    assert.equal(await eslint.isPathIgnored(file), true, file);
  for (const file of ['scripts/lib/json-file.mjs', 'src/shared/market-policy.ts'])
    assert.equal(await eslint.isPathIgnored(file), false, file);
});
