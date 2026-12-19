import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import Database from 'better-sqlite3';
import { assets } from '../src/config/assets.ts';
import { resolveUiBrowser } from './lib/ui-browser.mjs';
import { beginValidationRun } from './lib/validation-run.mjs';
import { writeJsonAtomic } from './lib/json-file.mjs';
import market from './ui/market.mjs';
import news from './ui/news.mjs';
import order from './ui/order.mjs';
import guides from './ui/guides.mjs';
import supply from './ui/supply.mjs';
import settings from './ui/settings.mjs';
import responsive from './ui/responsive.mjs';
import health from './ui/health.mjs';
import research from './ui/research.mjs';
import journal from './ui/journal.mjs';
import appearance from './ui/appearance.mjs';
const scenarios = {
  market,
  news,
  order,
  guides,
  supply,
  research,
  journal,
  settings,
  responsive,
  health,
  appearance,
};
const only = process.argv[2]?.replace(/^--scenario=/, '');
if (only && !Object.hasOwn(scenarios, only))
  throw Error('Choose: ' + Object.keys(scenarios).join(', '));

const root = path.resolve(import.meta.dirname, '..');
const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const chrome = resolveUiBrowser();
const buildId = (await readFile(path.join(root, '.next', 'BUILD_ID'), 'utf8')).trim();
const lockHash = createHash('sha256')
  .update(await readFile(path.join(root, 'package-lock.json')))
  .digest('hex');
const testRoot = path.join(root, '.local', 'tests');
const validationRoot = path.join(root, '.local', 'validation', 'guide-ui');
const run = await beginValidationRun(only ? path.join(validationRoot, only) : validationRoot, {
  version,
  build_id: buildId,
  browser: path.basename(chrome),
});
const output = run.directory;
const base = 'http://127.0.0.1:3107';
let server, browser, socket, profile, dataDir;
let outcome = 'failed';
let finalReport = null;
const errors = [];
const requests = [];
const pausedRequests = [];
const cancelledRequests = [];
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
async function evaluate(expression, userGesture = false) {
  const result = await cdp('Runtime.evaluate', {
    expression,
    userGesture,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails)
    throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
}
async function screenshot(name, captureBeyondViewport = true) {
  const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport });
  await writeFile(path.join(output, name), Buffer.from(shot.data, 'base64'));
}
try {
  await mkdir(testRoot, { recursive: true });
  profile = await mkdtemp(path.join(testRoot, 'guide-browser-'));
  dataDir = await mkdtemp(path.join(output, 'data-'));
  try {
    await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(500) });
    throw new Error('Port 3107 is occupied; this check will not stop an existing service');
  } catch (error) {
    if (error.message.startsWith('Port 3107')) throw error;
  }
  server = spawn(
    process.execPath,
    [
      '--import',
      './tests/fixtures/ui-worker.mjs',
      'node_modules/next/dist/bin/next',
      'start',
      '--hostname',
      '127.0.0.1',
      '--port',
      '3107',
    ],
    {
      cwd: root,
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
      env: {
        ...process.env,
        NORTHSTAR_DATA_DIR: dataDir,
        NORTHSTAR_DISABLE_WORKER: '0',
        NORTHSTAR_DISABLE_NEWS: '1',
      },
    },
  );
  server.stderr.on('data', (chunk) => errors.push(String(chunk)));
  await until(
    async () => (await fetch(`${base}/assets/btc`, { signal: AbortSignal.timeout(2000) })).ok,
    'static guide ready',
  );
  assert.equal(
    existsSync(path.join(dataDir, 'northstar.sqlite')),
    false,
    'static guide must not create a database',
  );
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
  let debugPort;
  await until(async () => {
    // Chrome can create the file before releasing its Windows write lock.
    debugPort = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8'))
      .split('\n')[0]
      .trim();
    return /^\d+$/.test(debugPort);
  }, 'headless browser port');
  const targets = await fetch(`http://127.0.0.1:${debugPort}/json/list`, {
    signal: AbortSignal.timeout(10000),
  }).then((response) => response.json());
  socket = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const finish = (error) => {
      clearTimeout(timeout);
      socket.removeEventListener('open', opened);
      socket.removeEventListener('error', failed);
      socket.removeEventListener('close', closed);
      if (error) reject(error);
      else resolve();
    };
    const opened = () => finish();
    const failed = () => finish(new Error('Browser connection failed'));
    const closed = () => finish(new Error('Browser closed before connecting'));
    const timeout = setTimeout(() => finish(new Error('Browser connection timed out')), 15000);
    socket.addEventListener('open', opened);
    socket.addEventListener('error', failed);
    socket.addEventListener('close', closed);
  });
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const request = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    } else if (message.method === 'Network.requestWillBeSent')
      requests.push({ ...message.params.request, documentURL: message.params.documentURL });
    else if (
      message.method === 'Page.javascriptDialogOpening' &&
      message.params.type === 'beforeunload'
    )
      void cdp('Page.handleJavaScriptDialog', { accept: true }).catch((e) =>
        errors.push(e.message),
      );
    else if (message.method === 'Fetch.requestPaused') pausedRequests.push(message.params);
    else if (message.method === 'Network.loadingFailed' && message.params.canceled)
      cancelledRequests.push(message.params.requestId);
    else if (message.method === 'Runtime.exceptionThrown')
      errors.push(message.params.exceptionDetails.text);
    else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error')
      errors.push(message.params.entry.text);
  });
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Log.enable');
  await cdp('Network.enable');
  await cdp('Page.bringToFront');
  await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1100,
    deviceScaleFactor: 1,
    mobile: false,
  });
  // Visiting a guide first must not subscribe to cache polling or prefetch quote routes.
  await cdp('Page.navigate', { url: base + '/assets/btc' });
  await until(() => evaluate("!!document.querySelector('.guide-card')"), 'initial static guide');
  if (!only) await delay(31000);
  assert.equal(requests.filter((r) => new URL(r.url).pathname.startsWith('/api/')).length, 0);
  assert.equal(existsSync(path.join(dataDir, 'northstar.sqlite')), false);
  const coldHealth = await fetch(base + '/api/health');
  assert.equal(coldHealth.status, 503);
  assert.equal((await coldHealth.json()).storage.state, 'not_initialized');
  const coldSupply = await fetch(base + '/api/assets/btc/supply');
  assert.equal(coldSupply.status, 503);
  assert.equal(
    existsSync(path.join(dataDir, 'northstar.sqlite')),
    false,
    'explicit supply read must not initialize cold storage',
  );
  const smoke = spawn(process.execPath, ['scripts/smoke.mjs', base], {
    cwd: root,
    windowsHide: true,
    stdio: 'inherit',
    timeout: 90000,
  });
  assert.equal(await new Promise((resolve) => smoke.on('exit', resolve)), 0);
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
  const supplyFixture = new Database(path.join(dataDir, 'northstar.sqlite'));
  const insertSupply = supplyFixture.prepare(
    'INSERT INTO feed_observations (id,binding_id,value,observed_at,source_published_at,fetched_at,available_at,revision,response_sha256,adapter_version) VALUES (?,?,?,?,?,?,?,1,?,?)',
  );
  for (const [metric, value] of [
    ['circulating', '20999999.12345678'],
    ['totalSupply', '20999999.9'],
  ])
    insertSupply.run(
      crypto.randomUUID(),
      `coinmarketcap:btc:${metric}:v1`,
      value,
      stamp,
      stamp,
      stamp,
      stamp,
      'a'.repeat(64),
      'ui-fixture',
    );
  for (const [metric, value] of [
    ['circulating', '15430000.123456789'],
    ['totalSupply', '16000000'],
  ])
    insertSupply.run(
      crypto.randomUUID(),
      `coinmarketcap:aave:${metric}:v1`,
      value,
      stamp,
      stamp,
      stamp,
      stamp,
      'a'.repeat(64),
      'ui-fixture',
    );
  supplyFixture
    .prepare(
      "UPDATE feed_jobs SET state='succeeded', last_attempt=?, last_success=?, next_run=?, error=NULL WHERE id IN ('cmc-quotes','cg-quotes')",
    )
    .run(stamp, stamp, new Date(Date.now() + 3600000).toISOString());
  supplyFixture.close();
  const newsStamp = new Date().toISOString();
  await writeFile(
    path.join(dataDir, 'news-cache.v1.json'),
    JSON.stringify({
      format_version: 1,
      sources: ['cointelegraph', 'coindesk'].map((id) => ({
        id,
        attempted_at: newsStamp,
        succeeded_at: newsStamp,
        next_attempt_at: new Date(Date.now() + 3600000).toISOString(),
        error: null,
        etag: null,
        modified: null,
        items: Array.from({ length: 12 }, (_, index) => ({
          source: index % 2 ? 'coindesk' : 'cointelegraph',
          title:
            [
              index === 0 ? 'BTC security exploit report' : 'Security exploit report',
              'Regulatory policy update',
              'Protocol mainnet upgrade',
              'Market liquidity report',
              'Industry company news',
            ][index % 5] +
            ' ' +
            index,
          url:
            (index % 2
              ? 'https://www.coindesk.com/markets/ui-fixture-'
              : 'https://cointelegraph.com/news/ui-fixture-') + index,
          published_at: new Date(Date.now() - (index + 1) * 60000).toISOString(),
          topic: ['security', 'regulation', 'technology', 'market', 'industry'][index % 5],
        })).filter((item) => item.source === id),
      })),
    }),
  );
  const checks = [
    only
      ? 'cold health and guide do not initialize storage'
      : 'static guide first visit: no database creation and no API requests over 31 seconds',
  ];
  async function navigate(route, selector) {
    // A reload of the current URL can still match the outgoing page's selector.
    const previous = await evaluate('performance.timeOrigin');
    const { loaderId } = await cdp('Page.navigate', { url: base + route });
    if (loaderId)
      await until(
        () => evaluate('performance.timeOrigin !== ' + previous),
        'new document for ' + route,
      );
    await until(
      () =>
        evaluate(
          `!!document.querySelector(${JSON.stringify(selector)}) && document.readyState === 'complete' && location.href === ${JSON.stringify(base + route)}`,
        ),
      route,
    );
  }
  const marketOrder =
    "[...document.querySelectorAll('.market-quotes-table .market-asset-order')].map(a => a.getAttribute('href').split('/').pop())";
  const directoryOrder =
    "[...document.querySelectorAll('.asset-card-link')].map(a => a.getAttribute('href').split('/').pop())";
  const defaultOrder = assets.map((asset) => asset.slug);
  async function keyPress(key) {
    const code = {
      ' ': 32,
      Tab: 9,
      Enter: 13,
      Escape: 27,
      ArrowDown: 40,
      ArrowUp: 38,
      ArrowRight: 39,
    }[key];
    for (const type of ['keyDown', 'keyUp']) {
      await cdp('Input.dispatchKeyEvent', {
        type,
        key,
        code: key === ' ' ? 'Space' : key,
        windowsVirtualKeyCode: code,
        text: key === 'Enter' ? '\r' : undefined,
      });
    }
  }
  async function dragAsset(
    id,
    target,
    { touch = false, cancel = false, outside = false, shot = null } = {},
  ) {
    // Startup notices and quote labels can shift all rows during hydration.
    await until(
      () =>
        evaluate(
          "!document.querySelector('.feed-panel') || (!!document.querySelector('.refresh-button:enabled') && /首次查看|上次查看/.test(document.querySelector('.market-visit-baseline')?.textContent ?? ''))",
        ),
      'stable market rows before drag',
    );
    const points = await evaluate(`(() => {
      const item = document.querySelector('[data-order-id="${id}"]');
      const source = (item.matches('.asset-drag-surface') ? item : item.querySelector('.asset-drag-surface')).getBoundingClientRect();
      const target = document.querySelector('[data-order-id="${target}"]').getBoundingClientRect();
      return { from: { x: source.x + source.width / 2, y: source.y + source.height / 2 },
        to: { x: target.x + Math.min(target.width / 2, 150), y: target.y + target.height / 2 } };
    })()`);
    if (outside) points.to = { x: 12, y: 100 };
    const { from, to } = points;
    if (touch) {
      await cdp('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ ...from, id: 1 }],
      });
      await delay(350);
      await cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...to, id: 1 }] });
    } else {
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', ...from });
      await cdp('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        ...from,
        button: 'left',
        buttons: 1,
        clickCount: 1,
      });
      await cdp('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        ...to,
        button: 'left',
        buttons: 1,
      });
    }
    await until(() => evaluate("!!document.querySelector('[data-dragging]')"), 'drag visual');
    if (!outside)
      assert.equal(
        await evaluate("document.querySelector('[data-drop-position]')?.dataset.orderId"),
        target,
      );
    if (cancel && !touch) await keyPress('Escape');
    if (touch) {
      await cdp('Input.dispatchTouchEvent', {
        type: cancel ? 'touchCancel' : 'touchEnd',
        touchPoints: [],
      });
    } else {
      await cdp('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        ...to,
        button: 'left',
        buttons: 0,
        clickCount: 1,
      });
    }
    await until(() => evaluate("!document.querySelector('[data-dragging]')"), 'drag cleanup');
    // Full-page capture can adjust Chrome's viewport. Capture only after pointer release.
    if (shot) await screenshot(shot, false);
  }
  const context = {
    fullRun: !only,
    base,
    root,
    output,
    version,
    dataDir,
    checks,
    requests,
    errors,
    pausedRequests,
    cancelledRequests,
    cdp,
    evaluate,
    screenshot,
    navigate,
    until,
    keyPress,
    dragAsset,
    marketOrder,
    directoryOrder,
    defaultOrder,
    stamp,
    newsStamp,
    chrome,
  };
  for (const [name, scenario] of Object.entries(scenarios)) {
    if (name === 'settings') {
      server.send('pause-collection');
      await until(
        async () => (await (await fetch(base + '/api/dashboard')).json()).dashboard.worker_disabled,
        'paused mode',
      );
    }
    if (only && name !== only) continue;
    console.log('UI:', name);
    await scenario(context);
  }
  assert.deepEqual(errors, []);
  const report = {
    run_id: run.id,
    checked_at: new Date().toISOString(),
    version,
    build_id: buildId,
    lock_sha256: lockHash,
    browser: path.basename(chrome),
    isolated_data: dataDir,
    external_collection: false,
    worker_disabled: true,
    scenarios: only ? [only] : Object.keys(scenarios),
    checks,
    browser_errors: errors,
  };
  await writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
  finalReport = report;
  outcome = 'passed';
} catch (error) {
  if (socket?.readyState === WebSocket.OPEN) {
    await screenshot('failure.png', false).catch(() => {});
  }
  await writeFile(
    path.join(output, 'failure.json'),
    JSON.stringify(
      {
        failed_at: new Date().toISOString(),
        version,
        build_id: buildId,
        message: error.message,
        page:
          socket?.readyState === WebSocket.OPEN
            ? await evaluate(
                `({url:location.href,focused:document.activeElement.outerHTML,tooltip:document.querySelector('[role=tooltip]')?.outerHTML, errors:${JSON.stringify(errors)}})`,
              ).catch(() => null)
            : null,
      },
      null,
      2,
    ),
  ).catch(() => {});
  throw error;
} finally {
  try {
    if (socket?.readyState === WebSocket.OPEN) {
      await cdp('Browser.close').catch(() => {});
    }
    socket?.close();
    server?.kill();
    browser?.kill();
    await delay(500);
    if (profile) {
      if (path.dirname(path.resolve(profile)) !== testRoot)
        throw new Error('Unsafe browser cleanup path');
      await rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 300 });
    }
  } catch (error) {
    outcome = 'failed';
    await writeJsonAtomic(path.join(output, 'failure.json'), {
      failed_at: new Date().toISOString(),
      version,
      build_id: buildId,
      message: `Cleanup failed: ${error.message}`,
    });
    throw error;
  } finally {
    await run.complete(outcome, outcome === 'passed' ? 'report.json' : 'failure.json');
  }
}
// Compatibility summary only; original reports/screenshots remain under runs/<id>/.
await writeJsonAtomic(path.join(validationRoot, only ? only + '-report.json' : 'report.json'), {
  ...finalReport,
  artifacts: path.relative(validationRoot, output).split(path.sep).join('/'),
});
console.log(JSON.stringify({ ...finalReport, artifacts: output }, null, 2));
