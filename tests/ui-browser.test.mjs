import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { resolveUiBrowser } from '../scripts/lib/ui-browser.mjs';

test('explicit browser path accepts spaces and rejects missing, blank or directory paths without silently falling back', async () => {
  const tempRoot = path.resolve(os.tmpdir());
  const dir = await mkdtemp(path.join(tempRoot, 'northstar-browser-'));
  try {
    const executable = path.join(dir, 'test browser.exe');
    await writeFile(executable, 'test fixture, never executed');
    assert.equal(resolveUiBrowser({ NORTHSTAR_BROWSER_PATH: ` ${executable} ` }), executable);
    for (const value of ['', ' ', dir, path.join(dir, 'missing.exe')])
      assert.throws(
        () => resolveUiBrowser({ NORTHSTAR_BROWSER_PATH: value }),
        /NORTHSTAR_BROWSER_PATH/,
      );
  } finally {
    assert.equal(path.dirname(path.resolve(dir)), tempRoot);
    assert.match(path.basename(dir), /^northstar-browser-/);
    await rm(dir, { recursive: true, force: true });
  }
});
