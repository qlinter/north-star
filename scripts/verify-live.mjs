import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import Database from 'better-sqlite3';

const root = path.resolve(import.meta.dirname, '..');
const testRoot = path.join(root, '.local', 'tests');
const output = path.join(root, '.local', 'validation', 'live-data');
await mkdir(testRoot, { recursive: true });
await mkdir(output, { recursive: true });
const profile = await mkdtemp(path.join(testRoot, 'browser-'));
const chrome = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);
if (!chrome) throw new Error('A local Chrome or Edge installation is required');
const base = 'http://127.0.0.1:3107';
let server, browser, socket;
const errors = [];
let serial = 0;
const pending = new Map();
async function until(check, description, attempts = 100) {
  for (let i = 0; i < attempts; i++) {
    try {
      if (await check()) return;
    } catch {}
    await delay(200);
  }
  throw new Error(`Timed out: ${description}`);
}
function cdp(method, params = {}) {
  const id = ++serial;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP timeout: ${method}`));
    }, 15000);
    pending.set(id, {
      resolve: (result) => {
        clearTimeout(timeout);
        resolve(result);
      },
      reject: (error) => {
        clearTimeout(timeout);
        reject(error);
      },
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await cdp('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}
async function screenshot(name) {
  const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  await writeFile(path.join(output, name), Buffer.from(shot.data, 'base64'));
}
try {
  try {
    await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(500) });
    throw new Error('Port 3107 is occupied; this check will not stop an existing service');
  } catch (error) {
    if (error.message.startsWith('Port 3107')) throw error;
  }
  server = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '3107'],
    { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  server.stderr.on('data', (chunk) => errors.push(String(chunk)));
  await until(async () => (await fetch(`${base}/api/health`)).ok, 'server ready');
  const smoke = spawn(process.execPath, ['scripts/smoke.mjs', base], {
    cwd: root,
    windowsHide: true,
    stdio: 'inherit',
  });
  assert.equal(await new Promise((resolve) => smoke.on('exit', resolve)), 0);
  browser = spawn(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--no-proxy-server',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { windowsHide: true, stdio: 'ignore' },
  );
  await until(() => existsSync(path.join(profile, 'DevToolsActivePort')), 'headless browser');
  const debugPort = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split(
    '\n',
  )[0];
  const targets = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then((response) =>
    response.json(),
  );
  socket = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve);
    socket.addEventListener('error', reject);
  });
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const request = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown')
      errors.push(message.params.exceptionDetails.text);
    else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error')
      errors.push(message.params.entry.text);
  });
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Log.enable');
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1100,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await cdp('Page.navigate', { url: `${base}/overview` });
  await until(
    () =>
      evaluate(
        "document.querySelectorAll('tbody tr').length === 5 && document.body.innerText.includes('核心观察')",
      ),
    'overview rows',
  );
  await delay(800);
  assert.equal(await evaluate("document.querySelectorAll('.primary-nav a').length"), 3);
  assert.equal(await evaluate("document.querySelectorAll('.source-card').length"), 5);
  await screenshot('overview-desktop.png');
  await evaluate("document.querySelector('#feed-tab-derivatives').click()");
  await until(
    () => evaluate("document.body.innerText.includes('当前小时资金费率')"),
    'derivative panel',
  );
  assert.equal(await evaluate("document.body.innerText.includes('不代表全市场')"), true);
  await screenshot('derivatives-desktop.png');
  await evaluate("document.querySelector('#feed-tab-chain').click()");
  await until(() => evaluate("document.body.innerText.includes('美元锚定稳定币')"), 'chain panel');
  await screenshot('chain-desktop.png');
  await evaluate("document.querySelector('#feed-panel .feed-value summary').click()");
  assert.equal(await evaluate("document.querySelector('#feed-panel .feed-value').open"), true);
  await evaluate("document.querySelector('.assistant-button').click()");
  assert.equal(await evaluate("document.querySelector('dialog').open"), true);
  await cdp('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
  });
  await until(() => evaluate("!document.querySelector('dialog').open"), 'close assistant');
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await evaluate("document.querySelector('#feed-tab-market').click()");
  await delay(300);
  const dimensions = await evaluate(
    '({content: document.documentElement.scrollWidth, viewport: window.innerWidth})',
  );
  assert.ok(dimensions.content <= dimensions.viewport, JSON.stringify(dimensions));
  await screenshot('overview-mobile.png');
  const refresh = await evaluate(
    `(async()=>{const d=await fetch('/api/dashboard').then(r=>r.json());const r=await fetch('/api/data/refresh',{method:'POST',headers:{'content-type':'application/json','x-northstar-token':d.token},body:JSON.stringify({request_id:crypto.randomUUID()})});return r.status})()`,
  );
  assert.equal(refresh, 202);
  const health = await fetch(`${base}/api/health`).then((response) => response.json());
  assert.equal(health.ingestion, 'worker_online');
  // The exact process started here is stopped; IPC should also stop its worker.
  server.kill();
  await delay(1500);
  const db = new Database(path.join(root, '.local', 'northstar', 'northstar.sqlite'), {
    readonly: true,
  });
  const beat = () =>
    db.prepare("SELECT value FROM feed_meta WHERE key='worker_heartbeat'").get()?.value;
  const firstBeat = beat();
  await delay(3000);
  assert.equal(beat(), firstBeat);
  db.close();
  const report = {
    checked_at: new Date().toISOString(),
    pages: 28,
    desktop: '1440x1100',
    mobile: dimensions,
    browser_errors: errors,
    refresh_status: refresh,
    worker_exit_verified: true,
    health,
  };
  await writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(report, null, 2));
} finally {
  if (socket?.readyState === WebSocket.OPEN) {
    await cdp('Browser.close').catch(() => {});
    socket.close();
  }
  server?.kill();
  browser?.kill();
  await delay(500);
  if (path.dirname(path.resolve(profile)) !== testRoot)
    throw new Error('Unsafe browser cleanup path');
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
