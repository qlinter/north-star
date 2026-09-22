import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { supportedNode, fingerprint, ownsProcess } from '../scripts/launcher-core.mjs';

test('launcher only accepts the supported Node 24 runtime', () => {
  for (const version of ['24.14.0', 'v24.15.1']) assert.equal(supportedNode(version), true);
  for (const version of ['22.0.0', '24.13.0', '25.0.0', '24.14.0-rc.1', 'invalid'])
    assert.equal(supportedNode(version), false);
});

test('stop requires matching project, executable, start time, PID and unique command marker', () => {
  const root = 'F:\\Project with spaces\\north-star';
  const entry = root + '\\node_modules\\next\\dist\\bin\\next';
  const executable = 'D:\\Node.js\\node.exe';
  const state = {
    version: 1,
    root,
    entry,
    port: 3000,
    pid: 4242,
    started_at: '2026-09-21T01:02:03Z',
    run_id: '0e27edab-5f22-42cf-b064-74129348e203',
  };
  const observed = {
    pid: state.pid,
    started_at: state.started_at,
    executable,
    command_line: `"${executable}" --title=northstar-${state.run_id} "${entry}" start --hostname 127.0.0.1 --port 3000`,
  };
  assert.equal(ownsProcess(state, observed, root, entry, executable), true);
  for (const patch of [
    { pid: 999 },
    { started_at: 'new process' },
    { executable: 'C:\\other.exe' },
    { command_line: observed.command_line.replace(state.run_id, 'another-run') },
    { command_line: observed.command_line.replace(entry, entry + '-other') },
  ]) {
    assert.equal(ownsProcess(state, { ...observed, ...patch }, root, entry, executable), false);
  }
  assert.equal(
    ownsProcess({ ...state, root: 'F:\\another-project' }, observed, root, entry, executable),
    false,
  );
  assert.equal(ownsProcess(null, observed, root, entry, executable), false);
  assert.equal(ownsProcess(state, null, root, entry, executable), false);
});

test('build fingerprint tracks changed, added and removed inputs, but not unrelated notes', async () => {
  const parent = path.resolve(import.meta.dirname, '../.local/tests');
  await mkdir(parent, { recursive: true });
  const root = await mkdtemp(path.join(parent, 'launcher-'));
  try {
    await mkdir(path.join(root, 'src'));
    await writeFile(path.join(root, 'src', 'page.tsx'), 'first');
    const initial = await fingerprint(root, ['src', 'public']);
    assert.equal(await fingerprint(root, ['public', 'src']), initial);
    await writeFile(path.join(root, 'notes.md'), 'private notes are not build inputs');
    assert.equal(await fingerprint(root, ['src', 'public']), initial);
    await writeFile(path.join(root, 'src', 'page.tsx'), 'changed');
    assert.notEqual(await fingerprint(root, ['src', 'public']), initial);
    await writeFile(path.join(root, 'src', 'page.tsx'), 'first');
    await writeFile(path.join(root, 'src', 'extra.ts'), 'new');
    assert.notEqual(await fingerprint(root, ['src', 'public']), initial);
    await rm(path.join(root, 'src', 'extra.ts'));
    assert.equal(await fingerprint(root, ['src', 'public']), initial);
    await assert.rejects(fingerprint(root, ['../outside']), /Invalid input path/);
  } finally {
    if (path.dirname(path.resolve(root)) !== parent) throw new Error('Unsafe fixture cleanup');
    await rm(root, { recursive: true, force: true });
  }
});
