import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createConnection } from 'node:net';
import { randomUUID } from 'node:crypto';
import { existsSync, openSync, closeSync } from 'node:fs';
import { mkdir, open, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { fingerprint, ownsProcess, shouldRetryBuild, supportedNode } from './launcher-core.mjs';
import { classifyHealth } from './launcher-health.mjs';
import { prepareMarketStartup } from './launcher-market.mjs';
import { writeJsonAtomic as saveJson } from './lib/json-file.mjs';

const exec = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const local = path.join(root, '.local', 'launcher');
const stateFile = path.join(local, 'server.json');
const lockFile = path.join(local, 'operation.lock');
const buildFile = path.join(local, 'build.json');
const dependencyFile = path.join(local, 'dependencies.json');
const entry = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
const url = 'http://127.0.0.1:3000/overview';
const powershell = path.join(
  process.env.SystemRoot || 'C:\\Windows',
  'System32',
  'WindowsPowerShell',
  'v1.0',
  'powershell.exe',
);
const action = process.argv[2] || 'start';
const noBrowser = process.argv.includes('--no-browser');
const log = (message) => console.log(`[Northstar] ${message}`);

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error(`Cannot read ${path.basename(file)}; check .local/launcher.`);
  }
}
async function processInfo(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0 || pid > 2147483647) return null;
  const command = `$ErrorActionPreference='Stop'; $p=Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}'; if($p){ [pscustomobject]@{pid=[int]$p.ProcessId; started_at=$p.CreationDate.ToUniversalTime().ToString('o'); executable=$p.ExecutablePath; command_line=$p.CommandLine} | ConvertTo-Json -Compress }`;
  try {
    const { stdout } = await exec(
      powershell,
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command],
      { windowsHide: true, timeout: 15000, encoding: 'utf8' },
    );
    return stdout.trim() ? JSON.parse(stdout.replace(/^\uFEFF/, '').trim()) : null;
  } catch {
    throw new Error('Cannot verify Windows process ownership. No existing process was stopped.');
  }
}

async function portIsOpen() {
  return new Promise((resolve) => {
    const socket = createConnection({ host: '127.0.0.1', port: 3000 });
    const finish = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.setTimeout(1500, () => finish(true)); // Uncertain ownership is treated as occupied.
  });
}
async function readiness() {
  try {
    const response = await fetch('http://127.0.0.1:3000/api/health', {
      signal: AbortSignal.timeout(2000),
      redirect: 'error',
    });
    return classifyHealth(response.status, await response.json());
  } catch {
    return { state: 'unreachable' };
  }
}

async function openBrowser() {
  if (noBrowser) return;
  try {
    await exec(
      powershell,
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `Start-Process '${url}'`],
      { windowsHide: true, timeout: 15000 },
    );
  } catch {
    log(`Open this address in your browser: ${url}`);
  }
}

async function updateBeforeOpening() {
  log('Checking startup market updates before opening the overview...');
  const result = await prepareMarketStartup();
  log(
    result.state === 'fresh'
      ? 'Startup update checked: current quotes are ready.'
      : 'Startup update is incomplete or waiting for a source; cached timestamps remain unchanged.',
  );
}

async function withLock(run) {
  let handle;
  const token = randomUUID();
  try {
    handle = await open(lockFile, 'wx');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw new Error(
      'Another launcher operation is running. If a previous launch was interrupted, close its window and remove .local/launcher/operation.lock before retrying.',
    );
  }
  try {
    await handle.writeFile(JSON.stringify({ pid: process.pid, token }));
    await handle.close();
    handle = null;
    return await run();
  } finally {
    await handle?.close();
    const recorded = await readJson(lockFile).catch(() => null);
    if (recorded?.token === token) await unlink(lockFile);
  }
}

async function runCommand(args, filename, extraEnv = {}) {
  log(
    `${filename === 'storage.log' ? 'Preparing local storage' : filename === 'install.log' ? 'Installing locked dependencies' : 'Building the application'}... Details: .local/launcher/${filename}`,
  );
  const descriptor = openSync(path.join(local, filename), 'w');
  try {
    const code = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, args, {
        cwd: root,
        windowsHide: true,
        stdio: ['ignore', descriptor, descriptor],
        env: { ...process.env, ...extraEnv, NEXT_TELEMETRY_DISABLED: '1' },
      });
      child.once('error', () => reject(new Error(`Could not run ${filename}; check the log.`)));
      child.once('exit', resolve);
    });
    if (code !== 0) {
      const error = new Error(
        `${filename} failed (exit ${code}). Check .local/launcher/${filename}.`,
      );
      error.exitCode = code;
      throw error;
    }
  } finally {
    closeSync(descriptor);
  }
}

async function prepare() {
  if (!supportedNode(process.versions.node))
    throw new Error(`Node.js 24.14+ within 24.x is required; found ${process.versions.node}.`);
  const dependencyHash = await fingerprint(root, ['package.json', 'package-lock.json', '.npmrc']);
  const dependencies = await readJson(dependencyFile);
  if (
    dependencies?.hash !== dependencyHash ||
    dependencies?.node !== process.versions.node ||
    !existsSync(entry)
  ) {
    const npmCli = path.join(
      path.dirname(process.execPath),
      'node_modules',
      'npm',
      'bin',
      'npm-cli.js',
    );
    if (!existsSync(npmCli))
      throw new Error(
        'npm was not found beside Node.js. Use the standard Node.js 24 installation with npm.',
      );
    await runCommand([npmCli, 'ci', '--no-audit', '--no-fund'], 'install.log');
    await saveJson(dependencyFile, { hash: dependencyHash, node: process.versions.node });
  }
  const hash = await fingerprint(root, [
    'src',
    'public',
    'docs/validation/public-guide-links.json',
    'docs/validation/source-followups.json',
    'package.json',
    'package-lock.json',
    'next.config.mjs',
    'scripts/lib/json-file.mjs',
    'scripts/network-proxy.mjs',
    'tsconfig.json',
    '.npmrc',
  ]);
  const build = await readJson(buildFile);
  if (
    build?.hash !== hash ||
    build?.node !== process.versions.node ||
    !existsSync(path.join(root, '.next', 'BUILD_ID'))
  ) {
    // A failed build can leave a BUILD_ID behind. Only record successful builds.
    if (build) await unlink(buildFile);
    try {
      await runCommand([entry, 'build'], 'build.log');
    } catch (error) {
      const output = await readFile(path.join(local, 'build.log'), 'utf8').catch(() => '');
      if (!shouldRetryBuild(error.exitCode, output)) throw error;
      log('Build exited unexpectedly. Retrying once without the Turbopack disk cache.');
      await runCommand([entry, 'build'], 'build-retry.log', { NORTHSTAR_RETRY_BUILD: '1' });
    }
    if (!existsSync(path.join(root, '.next', 'BUILD_ID')))
      throw new Error('The build did not produce a production application.');
    await saveJson(buildFile, { hash, node: process.versions.node });
  }
}

async function start() {
  const state = await readJson(stateFile);
  const observed = state ? await processInfo(state.pid) : null;
  if (ownsProcess(state, observed, root, entry, process.execPath)) {
    const current = await readiness();
    if (current.state !== 'ready')
      throw new Error(
        `The managed server is running but ${current.state === 'storage_unavailable' ? `storage is unavailable (${current.issue})` : 'the health endpoint is unreachable'}. Check .local/launcher/server-error.log.`,
      );
    log(`Already running (PID ${state.pid}; worker ${current.worker}): ${url}`);
    await updateBeforeOpening();
    await openBrowser();
    return;
  }
  if (await portIsOpen())
    throw new Error(
      'Port 3000 is occupied by an unmanaged process. Stop that service first; this launcher will not terminate it.',
    );
  if (state) await unlink(stateFile);
  await prepare();
  await runCommand(
    [
      '--conditions=react-server',
      '--env-file-if-exists=.env.local',
      'scripts/initialize-storage.mjs',
    ],
    'storage.log',
  );
  // Re-check after the potentially long install/build; never take over another service.
  if (await portIsOpen())
    throw new Error('Port 3000 became occupied during preparation. No server was started.');
  const runId = randomUUID();
  const output = openSync(path.join(local, 'server.log'), 'w');
  const errors = openSync(path.join(local, 'server-error.log'), 'w');
  let child;
  let committed = false;
  try {
    child = spawn(
      process.execPath,
      [`--title=northstar-${runId}`, entry, 'start', '--hostname', '127.0.0.1', '--port', '3000'],
      {
        cwd: root,
        windowsHide: true,
        detached: true,
        stdio: ['ignore', output, errors],
        env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
      },
    );
    await new Promise((resolve, reject) => {
      child.once('spawn', resolve);
      child.once('error', reject);
    });
    const observedStartup = await processInfo(child.pid);
    if (!observedStartup)
      throw new Error('Server exited during startup; check .local/launcher/server-error.log.');
    const launched = {
      version: 1,
      root,
      entry,
      port: 3000,
      pid: child.pid,
      run_id: runId,
      started_at: observedStartup.started_at,
    };
    await saveJson(stateFile, launched);
    const deadline = Date.now() + 120000;
    let ready = null;
    while (Date.now() < deadline && child.exitCode === null && child.signalCode === null) {
      const current = await readiness();
      if (current.state === 'storage_unavailable')
        throw new Error(
          `Server started but storage is unavailable (${current.issue}); check .local/launcher/server-error.log.`,
        );
      if (current.state === 'ready') {
        ready = current;
        break;
      }
      await delay(500);
    }
    if (!ready)
      throw new Error('Server did not become ready; check .local/launcher/server-error.log.');
    if (!ownsProcess(launched, await processInfo(child.pid), root, entry, process.execPath))
      throw new Error('Server identity changed during startup.');
    committed = true;
    child.unref();
    log(`Ready (PID ${child.pid}; worker ${ready.worker}): ${url}`);
    log('The server runs in the background. Use the stop launcher to close it.');
    await updateBeforeOpening();
    await openBrowser();
  } finally {
    closeSync(output);
    closeSync(errors);
    if (!committed && child?.pid) {
      child.kill(); // This exact child was created by this invocation; no port-based killing.
      await unlink(stateFile).catch(() => {});
    }
  }
}

async function stop() {
  const state = await readJson(stateFile);
  if (!state) {
    log('No launcher-managed server is running.');
    return;
  }
  const observed = await processInfo(state.pid);
  if (!observed) {
    await unlink(stateFile);
    log('Removed an expired server record; no process was stopped.');
    return;
  }
  if (!ownsProcess(state, observed, root, entry, process.execPath))
    throw new Error('Server record does not match the live process. Nothing was stopped.');
  process.kill(state.pid);
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      process.kill(state.pid, 0);
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
      await unlink(stateFile);
      log('Stopped the launcher-managed Northstar server.');
      return;
    }
    await delay(200);
  }
  throw new Error('Stop could not be confirmed; the process record was kept.');
}

async function main() {
  if (process.platform !== 'win32')
    throw new Error(
      'This double-click launcher supports Windows. Use npm run dev on other systems.',
    );
  if (
    !['start', 'stop', 'status'].includes(action) ||
    process.argv.slice(3).some((arg) => arg !== '--no-browser')
  )
    throw new Error('Usage: node scripts/launcher.mjs start|stop|status [--no-browser]');
  await mkdir(local, { recursive: true });
  if (action === 'status') {
    const state = await readJson(stateFile);
    const owned = ownsProcess(
      state,
      state ? await processInfo(state.pid) : null,
      root,
      entry,
      process.execPath,
    );
    if (owned) {
      const current = await readiness();
      log(
        `Managed server PID ${state.pid}; ${current.state}${current.issue ? ` (${current.issue})` : ''}${current.worker ? `; worker ${current.worker}` : ''}: ${url}`,
      );
    } else log('No verified launcher-managed server.');
    return;
  }
  await withLock(action === 'stop' ? stop : start);
}
main().catch((error) => {
  log(error.message);
  process.exitCode = 1;
});
