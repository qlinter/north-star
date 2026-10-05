import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { writeJsonAtomic } from '../scripts/lib/json-file.mjs';

async function withDirectory(run) {
  const root = path.resolve('.local/tests');
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(path.join(root, 'json-report-'));
  try {
    await run(directory);
  } finally {
    if (path.dirname(path.resolve(directory)) !== root) throw new Error('Unsafe fixture cleanup');
    await rm(directory, { recursive: true, force: true });
  }
}

test('concurrent report writes leave one complete JSON document and no temporary files', async () => {
  await withDirectory(async (directory) => {
    const filename = path.join(directory, 'reports', 'report.json');
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, (_, id) =>
        writeJsonAtomic(filename, { id, text: '完整报告'.repeat(1000) }),
      ),
    );
    assert.ok(results.every((result) => result.status === 'fulfilled'));
    const value = JSON.parse(await readFile(filename, 'utf8'));
    assert.ok(Number.isInteger(value.id) && value.id >= 0 && value.id < 10);
    assert.equal(value.text, '完整报告'.repeat(1000));
    assert.deepEqual(await readdir(path.dirname(filename)), ['report.json']);
  });
});

test('failed report replacement cleans its temporary file and preserves the destination', async () => {
  await withDirectory(async (directory) => {
    const filename = path.join(directory, 'report.json');
    await mkdir(filename);
    await writeFile(path.join(filename, 'keep.txt'), 'original');
    await assert.rejects(writeJsonAtomic(filename, { changed: true }));
    assert.deepEqual(await readdir(directory), ['report.json']);
    assert.equal(await readFile(path.join(filename, 'keep.txt'), 'utf8'), 'original');
  });
});
