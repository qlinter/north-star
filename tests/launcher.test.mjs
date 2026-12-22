import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript';
import tsconfig from '../tsconfig.json' with { type: 'json' };
import {
  findLauncherPort,
  launcherOrigin,
  serverArgs,
  supportedNode,
  fingerprint,
  ownsProcess,
  shouldRetryBuild,
} from '../scripts/launcher-core.mjs';

test('launcher uses the first available loopback port for both Next and the browser', async () => {
  assert.equal(await findLauncherPort(() => true), 3000);
  assert.equal(launcherOrigin(), 'http://127.0.0.1:3000');
  const tried = [];
  const port = await findLauncherPort((candidate) => {
    tried.push(candidate);
    return candidate === 3002;
  });
  assert.deepEqual(tried, [3000, 3001, 3002]);
  assert.equal(launcherOrigin(port), 'http://127.0.0.1:3002');
  assert.deepEqual(serverArgs(port), ['start', '--hostname', '127.0.0.1', '--port', '3002']);
});

test('launcher stops looking when all ports are unavailable and propagates unexpected errors', async () => {
  await assert.rejects(
    findLauncherPort(() => false),
    /No available port.*3000-3099/,
  );
  await assert.rejects(
    findLauncherPort(async () => {
      throw new Error('probe failed');
    }),
    /probe failed/,
  );
});

test('launcher only accepts the supported Node 24 runtime', () => {
  for (const version of ['24.14.0', 'v24.15.1']) assert.equal(supportedNode(version), true);
  for (const version of ['22.0.0', '24.13.0', '25.0.0', '24.14.0-rc.1', 'invalid'])
    assert.equal(supportedNode(version), false);
});

test('only an unexpected build exit after the route table or a Turbopack failure gets a retry', () => {
  const summary =
    'Finalizing page optimization ...\r\n\r\n\u001b[1mRoute (app)\u001b[0m\r\n├ ƒ /overview';
  assert.equal(shouldRetryBuild(1, summary), true);
  assert.equal(shouldRetryBuild(1, 'Error [TurbopackInternalError]: cache read failed'), true);
  for (const code of [0, 2, null, undefined]) assert.equal(shouldRetryBuild(code, summary), false);
  for (const output of [
    '',
    'Next.js (Turbopack)\nCreating an optimized production build ...',
    'Unable to acquire lock',
    'Failed to compile.',
    summary + '\nerror TS2307: Cannot find module',
    'Type error: Invalid props\n' + summary,
  ]) {
    assert.equal(shouldRetryBuild(1, output), false);
  }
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
  const fallback = { ...state, port: 3001 };
  const running = { ...observed, command_line: observed.command_line.replace('3000', '3001') };
  assert.equal(ownsProcess(fallback, running, root, entry, executable), true);
  assert.equal(ownsProcess(fallback, observed, root, entry, executable), false);
  assert.equal(ownsProcess(state, running, root, entry, executable), false);
  for (const port of [0, 2999, 3100, 3001.5, '3001', null]) {
    const processInfo = {
      ...observed,
      command_line: observed.command_line.replace('3000', String(port)),
    };
    assert.equal(ownsProcess({ ...state, port }, processInfo, root, entry, executable), false);
  }
  for (const patch of [
    { pid: 999 },
    { started_at: 'new process' },
    { executable: 'C:\\other.exe' },
    { command_line: observed.command_line.replace(state.run_id, 'another-run') },
    { command_line: observed.command_line.replace(entry, entry + '-other') },
    { command_line: observed.command_line + '1' },
    { command_line: observed.command_line.replace('127.0.0.1', '0.0.0.0') },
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

async function launcherDirectory(t) {
  const parent = path.resolve(import.meta.dirname, '../.local/tests');
  await mkdir(parent, { recursive: true });
  const root = await mkdtemp(path.join(parent, 'launcher-'));
  t.after(async () => {
    if (path.dirname(path.resolve(root)) !== parent) throw new Error('Unsafe fixture cleanup');
    await rm(root, { recursive: true, force: true });
  });
  return root;
}

test('production type checking includes current routes and leaves stale dev validators out', async (t) => {
  const root = await launcherDirectory(t);
  const page = 'src/app/page.tsx';
  const production = '.next/types/validator.ts';
  const dev = '.next/dev/types/validator.ts';
  for (const file of [page, production, dev]) {
    const target = path.join(root, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, 'export {};');
  }
  const { fileNames, errors } = ts.parseJsonConfigFileContent(tsconfig, ts.sys, root);
  assert.deepEqual(errors, []);
  const files = fileNames.map((file) => path.relative(root, file).replaceAll(path.sep, '/'));
  assert.ok(files.includes(page));
  assert.ok(files.includes(production));
  assert.ok(!files.includes(dev));
});

test('build fingerprint tracks changed, added and removed inputs, but not unrelated notes', async (t) => {
  const root = await launcherDirectory(t);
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
});

test('batched file reads keep existing fingerprints, including empty files and absent inputs', async (t) => {
  const root = await launcherDirectory(t);
  const expected = createHash('sha256').update('missing:missing\0');
  await mkdir(path.join(root, 'src'));
  for (let i = 0; i < 19; i++) {
    const name = `src/${String(i).padStart(2, '0')}.ts`;
    const contents = '行情'.repeat(i * 17);
    await writeFile(path.join(root, name), contents);
    expected.update(name).update('\0').update(contents).update('\0');
  }
  assert.equal(await fingerprint(root, ['src', 'missing']), expected.digest('hex'));
});

test('a top-level link cannot redirect the launcher to a different input directory', async (t) => {
  const root = await launcherDirectory(t);
  const target = path.join(root, 'real');
  await mkdir(target);
  await symlink(target, path.join(root, 'alias'), 'junction');
  await assert.rejects(fingerprint(root, ['alias']), /Symbolic links/);
});
