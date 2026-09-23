import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import Database from 'better-sqlite3';

const root = path.resolve(import.meta.dirname, '..');
const testRoot = path.join(root, '.local', 'tests');
const output = path.join(root, '.local', 'validation', 'guide-ui');
await mkdir(testRoot, { recursive: true });
await mkdir(output, { recursive: true });
const profile = await mkdtemp(path.join(testRoot, 'guide-browser-'));
const dataDir = await mkdtemp(path.join(output, 'data-'));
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
    {
      cwd: root,
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
      env: { ...process.env, NORTHSTAR_DATA_DIR: dataDir, NORTHSTAR_DISABLE_WORKER: '1' },
    },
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
  const fixture = new Database(path.join(dataDir, 'northstar.sqlite'));
  const stamp = new Date().toISOString();
  fixture
    .prepare(
      'INSERT INTO feed_observations (id,binding_id,value,observed_at,source_published_at,fetched_at,available_at,revision,response_sha256,adapter_version) VALUES (?,?,?,?,?,?,?,1,?,?)',
    )
    .run(
      crypto.randomUUID(),
      'coinmarketcap:btc:price:v1',
      '12345.6789',
      stamp,
      stamp,
      stamp,
      stamp,
      'a'.repeat(64),
      'ui-fixture',
    );
  fixture.close();
  const checks = [];
  async function navigate(route, selector) {
    await cdp('Page.navigate', { url: base + route });
    await until(
      () =>
        evaluate(
          `!!document.querySelector(${JSON.stringify(selector)}) && document.readyState === 'complete' && location.href === ${JSON.stringify(base + route)}`,
        ),
      route,
    );
  }
  await navigate('/overview', '.feed-panel');
  await until(
    () => evaluate("document.body.innerText.includes('12,345.68')"),
    'cached price fixture',
  );
  assert.equal(await evaluate("document.querySelectorAll('tbody tr').length"), 5);
  assert.equal(await evaluate("document.querySelectorAll('.primary-nav a').length"), 2);
  assert.equal(await evaluate("document.querySelectorAll('.source-card').length"), 2);
  assert.equal(await evaluate("!!document.querySelector('[role=tablist]')"), false);
  await evaluate("document.querySelector('.feed-value summary').click()");
  assert.equal(
    await evaluate("document.querySelector('.feed-value[open]').innerText.includes('12345.6789')"),
    true,
  );
  await screenshot('overview-desktop.png');
  checks.push(
    'five quotes, exact cached value/source disclosure, two active sources, guide navigation',
  );
  const payload = await fetch(base + '/api/dashboard').then((r) => r.json());
  assert.deepEqual(payload.dashboard.jobs.map((j) => j.id).sort(), ['cg-quotes', 'cmc-quotes']);
  assert.ok(payload.dashboard.values.every((v) => ['cg-quotes', 'cmc-quotes'].includes(v.job)));
  // Navigate via the user's entry point, then check each asset and legacy query strings.
  await evaluate('document.querySelector(\'tbody a[href="/assets/btc"]\').click()');
  await until(() => evaluate("!!document.querySelector('.guide-card')"), 'asset link');
  for (const [asset, count] of [
    ['btc', 4],
    ['eth', 6],
    ['bnb', 4],
    ['sol', 4],
    ['hype', 6],
  ]) {
    await navigate(`/assets/${asset}?view=long&chart=old-snapshot`, '.guide-card');
    assert.equal(await evaluate("document.querySelectorAll('.guide-card').length"), count);
    assert.equal(await evaluate("document.querySelectorAll('.guide-group').length"), 3);
    assert.equal(await evaluate("document.querySelectorAll('.guide-explanation[open]').length"), 0);
    assert.equal(
      await evaluate(
        "document.querySelectorAll('.history-panel,.asset-workspace,.feed-value').length",
      ),
      0,
    );
    assert.equal(
      await evaluate(
        "[...document.querySelectorAll('.guide-links a')].every(a=>a.href.startsWith('https://') && a.target==='_blank' && a.rel.includes('noopener'))",
      ),
      true,
    );
    await evaluate("document.querySelector('.guide-explanation summary').focus()");
    await cdp('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13,
      text: '\r',
    });
    await cdp('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13,
      text: '\r',
    });
    assert.equal(await evaluate("document.querySelector('.guide-explanation').open"), true);
    assert.equal(
      await evaluate(
        "document.querySelector('.guide-explanation[open]').innerText.includes('容易误读的地方')",
      ),
      true,
    );
    await cdp('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13,
      text: '\r',
    });
    await cdp('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13,
      text: '\r',
    });
    assert.equal(await evaluate("document.querySelector('.guide-explanation').open"), false);
  }
  checks.push(
    '24 core cards across five assets, external links, default collapsed explanations, Enter expands/collapses, old queries show guides',
  );
  await navigate('/assets/btc', '.guide-card');
  await evaluate("document.querySelector('.guide-explanation summary').click()");
  await screenshot('btc-guide-desktop.png');
  await evaluate('document.querySelector(\'.guide-jump a[href="#group-3"]\').click()');
  await until(() => evaluate("location.hash === '#group-3'"), 'group navigation');
  assert.equal(await evaluate("document.querySelector('#group-3 h2').innerText"), '长期持有结构');
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: false,
  });
  for (const route of ['/overview', '/assets/btc', '/assets/eth', '/assets/hype']) {
    await navigate(route, route === '/overview' ? '.feed-panel' : '.guide-card');
    if (route !== '/overview')
      await evaluate("document.querySelector('.guide-explanation summary').click()");
    const dimensions = await evaluate(
      '({content:document.documentElement.scrollWidth,viewport:innerWidth})',
    );
    assert.ok(dimensions.content <= dimensions.viewport, route + JSON.stringify(dimensions));
  }
  await screenshot('hype-guide-mobile.png');
  checks.push('group anchors, 390px overview and expanded BTC/ETH/HYPE with no page overflow');
  const refreshed = await fetch(base + '/api/data/refresh', {
    method: 'POST',
    headers: {
      origin: base,
      'content-type': 'application/json',
      'x-northstar-token': payload.token,
    },
    body: JSON.stringify({ request_id: crypto.randomUUID() }),
  });
  assert.equal(refreshed.status, 202);
  assert.deepEqual(errors, []);
  const report = {
    checked_at: new Date().toISOString(),
    isolated_data: dataDir,
    worker_disabled: true,
    checks,
    browser_errors: errors,
  };
  await writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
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
  await rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 300 });
}
