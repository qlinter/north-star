import 'server-only';
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';

const state = globalThis as typeof globalThis & {
  northstarWorker?: ChildProcess;
  northstarWorkerRestart?: ReturnType<typeof setTimeout>;
};
export function startDataWorker() {
  if (state.northstarWorker || process.env.NORTHSTAR_DISABLE_WORKER === '1') return;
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
  const restart = () => {
    if (state.northstarWorker !== child) return;
    state.northstarWorker = undefined;
    console.error(
      '[Northstar] Data worker exited; retrying in 30 seconds. Check the local data directory and Node dependencies.',
    );
    state.northstarWorkerRestart = setTimeout(startDataWorker, 30000);
    state.northstarWorkerRestart.unref();
  };
  child.on('error', restart);
  child.on('exit', restart);
  child.unref();
  child.channel?.unref();
}
