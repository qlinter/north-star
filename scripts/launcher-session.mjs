import { closeSync, openSync, readFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';

// The first actual browser connection arms shutdown. Registering a new connection
// during the grace period cancels it, including reloads and tab handoffs.
export function browserSessions(stop, graceMs = 10_000) {
  let count = 0;
  let timer;
  function check() {
    if (count === 0 && !stop()) timer = setTimeout(check, graceMs);
  }
  return () => {
    clearTimeout(timer);
    count++;
    let connected = true;
    return () => {
      if (!connected) return;
      connected = false;
      if (--count === 0) timer = setTimeout(check, graceMs);
    };
  };
}

// Only the launcher's Next process preloads this module. Take the same exclusive
// lock as start/stop so reopening through the launcher gets time to load the page.
function stopSelf() {
  const local = path.resolve(import.meta.dirname, '../.local/launcher');
  const lock = path.join(local, 'operation.lock');
  const file = path.join(local, 'server.json');
  let handle;
  try {
    handle = openSync(lock, 'wx');
    const state = JSON.parse(readFileSync(file, 'utf8'));
    if (
      state.pid !== process.pid ||
      !process.execArgv.includes(`--title=northstar-${state.run_id}`)
    )
      return true;
    unlinkSync(file);
  } catch (error) {
    if (error.code === 'EEXIST') return false;
    console.error('[Northstar] Could not verify the launcher record. Automatic stop cancelled.');
    return true;
  } finally {
    if (handle !== undefined) {
      closeSync(handle);
      unlinkSync(lock);
    }
  }
  // Let Next finish in-flight requests. Its worker exits on IPC disconnect.
  console.log('[Northstar] Last browser page closed. Stopping this server.');
  if (!process.emit('SIGTERM', 'SIGTERM')) process.exit(0);
  return true;
}

if (process.execArgv.some((arg) => /^--title=northstar-[0-9a-f-]{36}$/.test(arg))) {
  globalThis.northstarBrowserConnected = browserSessions(stopSelf);
}
