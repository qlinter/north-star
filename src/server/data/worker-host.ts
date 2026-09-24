import 'server-only';
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';

const state = globalThis as typeof globalThis & {
  northstarWorker?: ChildProcess;
  northstarWorkerRestart?: ReturnType<typeof setTimeout>;
};
export function startDataWorker() {
  if (
    state.northstarWorker ||
    state.northstarWorkerRestart ||
    process.env.NORTHSTAR_DISABLE_WORKER === '1' ||
    process.env.NEXT_PHASE === 'phase-production-build'
  )
    return;
  const child = spawn(
    process.execPath,
    ['--use-env-proxy', '--conditions=react-server', path.resolve('scripts/data-worker.mjs')],
    {
      cwd: process.cwd(),
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      env: process.env,
    },
  );
  state.northstarWorker = child;
  let failure = 'PROCESS_EXIT';
  child.on('message', (message) => {
    if (
      message &&
      typeof message === 'object' &&
      'type' in message &&
      message.type === 'fatal' &&
      'issue' in message &&
      typeof message.issue === 'string' &&
      [
        'CONFIG_INVALID',
        'SCHEMA_UNSUPPORTED',
        'SCHEMA_INCOMPLETE',
        'DATABASE_UNAVAILABLE',
        'DATABASE_ERROR',
      ].includes(message.issue)
    )
      failure = message.issue;
  });
  const restart = () => {
    if (state.northstarWorker !== child) return;
    state.northstarWorker = undefined;
    console.error(`[Northstar] Data worker exited (${failure}); retrying in 30 seconds.`);
    state.northstarWorkerRestart = setTimeout(() => {
      state.northstarWorkerRestart = undefined;
      startDataWorker();
    }, 30000);
    state.northstarWorkerRestart.unref();
  };
  child.on('error', () => {
    failure = 'PROCESS_START_FAILED';
    restart();
  });
  child.on('exit', restart);
  child.unref();
  child.channel?.unref();
}
