import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import Database from 'better-sqlite3';
import { assets } from '../src/config/assets.ts';
import { metricGuides } from '../src/config/metric-guide.ts';
import { assetEvents } from '../src/config/asset-events.ts';
import { recentObservations } from '../src/shared/recent-observations.ts';
import { assetEcosystem } from '../src/config/asset-ecosystem.ts';
import { assetDevelopment } from '../src/config/asset-development.ts';
import { assetInfo } from '../src/config/asset-info.ts';
import { feedBindings } from '../src/config/feeds.ts';
import { readingGuides } from '../src/config/reading-guide.ts';
import { guideGlossary } from '../src/config/guide-glossary.ts';
import {
  inventory,
  contentInventory,
  contentUses,
  combinedInventory,
  sourceMaintenanceReport,
} from './lib/source-maintenance.mjs';
import { marketColumns, overviewColumns } from '../src/shared/market-policy.ts';
import { resolveUiBrowser } from './lib/ui-browser.mjs';
import { beginValidationRun } from './lib/validation-run.mjs';
import { writeJsonAtomic } from './lib/json-file.mjs';

const root = path.resolve(import.meta.dirname, '..');
const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const chrome = resolveUiBrowser();
const buildId = (await readFile(path.join(root, '.next', 'BUILD_ID'), 'utf8')).trim();
const lockHash = createHash('sha256')
  .update(await readFile(path.join(root, 'package-lock.json')))
  .digest('hex');
const testRoot = path.join(root, '.local', 'tests');
const validationRoot = path.join(root, '.local', 'validation', 'guide-ui');
const run = await beginValidationRun(validationRoot, {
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
async function evaluate(expression) {
  const result = await cdp('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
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
    ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '3107'],
    {
      cwd: root,
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
      env: { ...process.env, NORTHSTAR_DATA_DIR: dataDir, NORTHSTAR_DISABLE_WORKER: '1' },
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
  await delay(31000);
  assert.equal(requests.filter((r) => new URL(r.url).pathname.startsWith('/api/')).length, 0);
  assert.equal(existsSync(path.join(dataDir, 'northstar.sqlite')), false);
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
              'Security exploit report',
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
    'static guide first visit: no database creation and no API requests over 31 seconds',
  ];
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
  // First launch with stale cache: register an update without showing expired values.
  const staleStartup = new Database(path.join(dataDir, 'northstar.sqlite'));
  const oldStartupTime = new Date(Date.now() - 86400000).toISOString();
  staleStartup
    .prepare(
      'UPDATE feed_observations SET observed_at=?,source_published_at=?,fetched_at=?,available_at=?',
    )
    .run(oldStartupTime, oldStartupTime, oldStartupTime, oldStartupTime);
  staleStartup.close();
  await cdp('Fetch.enable', {
    patterns: [{ urlPattern: `${base}/api/data/refresh`, requestStage: 'Request' }],
  });
  await navigate('/overview', '.feed-panel');
  await until(() => pausedRequests.length === 1, 'automatic startup registration');
  assert.equal(
    await evaluate("document.querySelector('tbody tr [data-metric=price]').innerText"),
    '更新中…',
  );
  assert.equal(await evaluate("document.querySelectorAll('.feed-warning').length"), 0);
  assert.equal(await evaluate("document.querySelector('.refresh-button').disabled"), true);
  assert.equal(
    await evaluate("document.querySelector('.market-provenance').innerText"),
    '正在更新行情…',
  );
  assert.equal(
    await evaluate("localStorage.getItem('northstar.market-visit.v1')"),
    null,
    'startup placeholders are not viewed observations',
  );
  await screenshot('overview-startup.png', false);
  const recoveredStartup = new Database(path.join(dataDir, 'northstar.sqlite'));
  const startupTime = new Date().toISOString();
  recoveredStartup
    .prepare(
      'UPDATE feed_observations SET observed_at=?,source_published_at=?,fetched_at=?,available_at=?',
    )
    .run(startupTime, startupTime, startupTime, startupTime);
  recoveredStartup.close();
  await cdp('Fetch.continueRequest', { requestId: pausedRequests[0].requestId });
  await cdp('Fetch.disable');
  pausedRequests.length = 0;
  await until(
    () => evaluate("!document.querySelector('.refresh-button').disabled"),
    'startup check complete',
  );
  const startupWrites = requests.filter(
    (r) => r.method === 'POST' && new URL(r.url).pathname === '/api/data/refresh',
  ).length;
  assert.equal(startupWrites, 1, 'one initial registration per market visit');
  await evaluate("for(let i=0;i<5;i++) document.dispatchEvent(new Event('visibilitychange'))");
  await delay(200);
  assert.equal(
    requests.filter((r) => r.method === 'POST' && new URL(r.url).pathname === '/api/data/refresh')
      .length,
    startupWrites,
  );
  checks.push(
    'stale startup cache is held behind updating placeholders, automatic same-origin registration runs once, recovered values replace the placeholders without a click',
  );
  // A successful cache poll must also replace the status of the previous snapshot.
  const pollFrame = await (await fetch(base + '/api/dashboard')).json();
  async function deliverDashboard(dashboard) {
    await cdp('Fetch.enable', {
      patterns: [{ urlPattern: `${base}/api/dashboard`, requestStage: 'Request' }],
    });
    await evaluate("document.dispatchEvent(new Event('visibilitychange'))");
    await until(() => pausedRequests.length === 1, 'dashboard status fixture');
    await cdp('Fetch.fulfillRequest', {
      requestId: pausedRequests[0].requestId,
      responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
      body: Buffer.from(JSON.stringify({ ...pollFrame, dashboard })).toString('base64'),
    });
    pausedRequests.length = 0;
    await cdp('Fetch.disable');
  }
  const completePoll = {
    ...pollFrame.dashboard,
    as_of: new Date().toISOString(),
    values: pollFrame.dashboard.values.map((value) =>
      value.source === 'coinmarketcap' && overviewColumns.includes(value.metric)
        ? {
            ...value,
            value: '0',
            stale: false,
            issue: null,
            source_published_at: new Date().toISOString(),
          }
        : value,
    ),
  };
  await deliverDashboard(completePoll);
  await until(
    () => evaluate("document.querySelector('.refresh-control [role=status]').textContent === ''"),
    'recovery clears old refresh warning',
  );
  assert.equal(await evaluate("document.querySelectorAll('.market-gap').length"), 0);
  assert.equal(
    await evaluate("document.querySelector('.market-coverage').innerText"),
    '6 / 6 个标的有有效价格',
    'real zero is counted as a fresh price',
  );
  await deliverDashboard({
    ...completePoll,
    as_of: new Date().toISOString(),
    values: completePoll.values.map((value) => ({ ...value, stale: true })),
  });
  await until(
    () =>
      evaluate(
        "document.querySelector('.refresh-feedback')?.innerText.includes('部分数据暂未更新')",
      ),
    'later stale cache creates a new warning',
  );
  assert.equal(
    await evaluate(
      "document.querySelectorAll('.market-quotes-table td:not(:first-child) .market-gap').length",
    ),
    0,
  );
  assert.equal(await evaluate("document.querySelectorAll('.market-gap').length"), 6);
  assert.equal(
    await evaluate("document.querySelector('.market-coverage').innerText"),
    '0 / 6 个标的有有效价格',
    'stale quotes do not count toward price coverage',
  );
  assert.equal(
    await evaluate("getComputedStyle(document.querySelector('.refresh-feedback')).position"),
    'static',
  );
  await deliverDashboard({ ...pollFrame.dashboard, as_of: new Date().toISOString() });
  checks.push(
    'background cache recovery clears refresh notices, later stale data restores them, gaps are consolidated once per asset and refresh feedback does not overlay the table',
  );
  await until(
    () => evaluate("document.body.innerText.includes('12,345.68')"),
    'cached price fixture',
  );
  await until(
    () => requests.some((request) => new URL(request.url).pathname === '/api/dashboard'),
    'overview client mounted',
  );
  assert.equal(
    await evaluate("document.querySelectorAll('.market-quotes-table tbody tr').length"),
    assets.length,
  );
  assert.equal(await evaluate("document.querySelectorAll('.market-provenance').length"), 1);
  assert.equal(
    await evaluate("document.querySelectorAll('.market-quotes-table thead th').length"),
    7,
  );
  assert.equal(await evaluate("document.querySelectorAll('.market-source').length"), 0);
  assert.equal(await evaluate("document.querySelectorAll('.primary-nav a').length"), 2);
  assert.equal(await evaluate("document.querySelectorAll('.header-actions a').length"), 1);
  assert.equal(await evaluate("document.body.innerText.includes('浏览标的')"), false);
  assert.equal(
    await evaluate("document.querySelector('.brand').innerText.includes('NorthStar')"),
    true,
  );
  assert.equal(
    await evaluate("document.querySelector('.brand-caption').innerText"),
    'CRYPTO RESEARCH WORKSPACE',
  );
  assert.equal(
    await evaluate("document.querySelector('footer > span').innerText.trim()"),
    `NorthStar v${version}`,
  );
  assert.equal(
    await evaluate(
      "document.querySelectorAll('.page-heading,.feed-panel .section-heading').length",
    ),
    1,
  );
  assert.equal(
    await evaluate("document.querySelector('.market-quotes-table thead th:last-child').innerText"),
    '24h 成交额',
  );
  assert.equal(
    await evaluate("document.querySelector('.refresh-button').getAttribute('aria-label')"),
    '刷新行情',
  );
  assert.equal(
    await evaluate("document.querySelector('.header-actions a').getAttribute('href')"),
    '/settings',
  );
  assert.equal(await evaluate("document.querySelectorAll('.source-card').length"), 0);
  assert.equal(
    await evaluate(
      "document.querySelector('.market-quotes-table tbody tr td:last-child').innerText.includes('备用')",
    ),
    false,
  );
  await until(
    () =>
      evaluate(
        "[...document.querySelectorAll('.market-quotes-table tbody .coin-image')].every(img => img.complete && img.naturalWidth > 0)",
      ),
    'quote asset icons',
  );
  assert.equal(await evaluate("!!document.querySelector('[role=tablist]')"), false);
  await evaluate("document.querySelector('.feed-value').click()");
  assert.equal(
    await evaluate(
      "document.querySelectorAll('.feed-value summary,.feed-value .value-evidence').length",
    ),
    0,
  );
  assert.equal(
    await evaluate("document.querySelector('.feed-value > span').title.includes('12345.6789')"),
    true,
  );
  await evaluate("document.querySelector('.market-asset-order').focus()");
  await keyPress('Tab');
  if (await evaluate("document.activeElement.matches('.market-gap > summary')")) {
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.market-gap').open"), true);
    await keyPress('Enter');
    await keyPress('Tab');
  }
  assert.equal(
    await evaluate("document.activeElement.matches('.feed-value > [tabindex]')"),
    true,
    'Tab reaches quote',
  );
  await until(
    () =>
      evaluate("document.querySelector('[role=tooltip]')?.textContent.includes('12345.6789 USD')"),
    'keyboard exact quote',
  );
  assert.equal(
    await evaluate(
      "document.activeElement.getAttribute('aria-describedby') === document.querySelector('[role=tooltip]').id",
    ),
    true,
  );
  await screenshot('overview-exact-keyboard.png', false);
  await keyPress('Escape');
  assert.equal(await evaluate("!!document.querySelector('[role=tooltip]')"), false);
  assert.equal(await evaluate("document.activeElement.matches('.feed-value > span')"), true);
  await keyPress('Tab');
  assert.equal(
    await evaluate("!!document.querySelector('.overview-toolbar .refresh-button')"),
    true,
  );
  await screenshot('overview-desktop.png');
  checks.push(
    'seven-column quotes including circulating supply, toolbar refresh, keyboard exact decimal tooltip with Escape and centralized source time',
  );
  await until(
    () => evaluate("!!localStorage.getItem('northstar.market-visit.v1')"),
    'record first valid overview',
  );
  assert.equal(await evaluate("document.querySelector('.market-changes').open"), false);
  assert.equal(
    await evaluate(
      "document.querySelector('.market-visit-baseline').innerText.includes('首次查看')",
    ),
    true,
  );
  await navigate('/assets', '.asset-grid');
  const previousView = await evaluate(
    "JSON.parse(localStorage.getItem('northstar.market-visit.v1'))",
  );
  previousView.viewed_at = new Date(Date.parse(previousView.viewed_at) - 60000).toISOString();
  for (const observation of previousView.observations) {
    observation.published_at = new Date(Date.parse(observation.published_at) - 60000).toISOString();
    if (observation.asset === 'btc' && observation.metric === 'price')
      observation.value = '12335.6789';
    if (observation.asset === 'btc' && observation.metric === 'circulating')
      observation.value = '0';
  }
  await evaluate(
    'localStorage.setItem("northstar.market-visit.v1",' +
      JSON.stringify(JSON.stringify(previousView)) +
      ')',
  );
  await navigate('/overview', '.market-changes');
  await until(
    () => evaluate("!document.querySelector('.refresh-button').disabled"),
    'comparison startup settled',
  );
  await evaluate("document.querySelector('.market-changes > summary').focus()");
  await keyPress('Enter');
  assert.equal(await evaluate("document.querySelector('.market-changes').open"), true);
  assert.equal(await evaluate("!!document.querySelector('.feed-panel > .market-changes')"), true);
  await until(
    () =>
      evaluate(
        "document.querySelector('.market-quotes-table [data-inline-change=price]')?.innerText.includes('+0.08%')",
      ),
    'inline last-visit price change',
  );
  assert.equal(
    await evaluate(
      "document.querySelector('.market-quotes-table [data-inline-change=price]').title.includes('+10 USD')",
    ),
    true,
  );
  assert.equal(
    await evaluate(
      "document.querySelector('.changes-content').innerText.includes('按各字段的同源行情时点比较')",
    ),
    false,
  );
  await until(
    () =>
      evaluate(
        "document.querySelector('.changes-table [data-change-metric=price]').innerText.includes('+10 USD')",
      ),
    'same-source viewed difference',
  );
  assert.equal(
    await evaluate(
      "document.querySelector('.changes-table [data-change-metric=circulating]').innerText.includes('基准为 0')",
    ),
    true,
  );
  assert.equal(
    await evaluate("document.querySelectorAll('.changes-table tbody tr').length"),
    assets.length,
  );
  const fixedComparison = await evaluate(
    "document.querySelector('.market-visit-baseline').innerText",
  );
  await evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await delay(250);
  assert.equal(
    await evaluate("document.querySelector('.market-visit-baseline').innerText"),
    fixedComparison,
  );
  assert.equal(
    await evaluate(
      "document.querySelector('.changes-table [data-change-metric=price]').innerText.includes('+10 USD')",
    ),
    true,
    'polling cannot advance this visit baseline',
  );
  await evaluate("document.querySelector('.market-changes').scrollIntoView({block:'start'})");
  await screenshot('overview-changes-desktop.png', false);
  await evaluate("document.querySelector('.change-evidence > summary').focus()");
  await keyPress('Enter');
  assert.equal(
    await evaluate("document.querySelector('.change-evidence').innerText.includes('12335.6789')"),
    true,
  );
  await screenshot('overview-changes-evidence-desktop.png', false);
  await keyPress('Enter');
  await evaluate("document.querySelector('.market-changes > summary').focus()");
  await keyPress('Enter');
  await navigate('/assets', '.asset-grid');
  previousView.observations.find((row) => row.asset === 'btc' && row.metric === 'price').source =
    'coingecko';
  previousView.observations.find((row) => row.asset === 'btc' && row.metric === 'price').binding =
    'coingecko:btc:price:v1';
  await evaluate(
    'localStorage.setItem("northstar.market-visit.v1",' +
      JSON.stringify(JSON.stringify(previousView)) +
      ')',
  );
  await navigate('/overview', '.market-changes');
  await until(
    () => evaluate("!document.querySelector('.refresh-button').disabled"),
    'switched comparison startup',
  );
  await evaluate("document.querySelector('.market-changes > summary').click()");
  await until(
    () =>
      evaluate(
        "document.querySelector('.changes-table [data-change-metric=price]').innerText.includes('来源已切换')",
      ),
    'source changes are not price changes',
  );
  await navigate('/assets', '.asset-grid');
  await evaluate('localStorage.setItem("northstar.market-visit.v1","{")');
  await navigate('/overview', '.market-changes');
  await evaluate("document.querySelector('.market-changes > summary').click()");
  await until(
    () =>
      evaluate("document.querySelector('.market-changes').innerText.includes('原查看记录不可用')"),
    'invalid history fallback',
  );
  await until(
    () => evaluate("!document.querySelector('.refresh-button').disabled"),
    'recovered comparison startup',
  );
  await evaluate("document.querySelector('.market-changes > summary').click()");
  checks.push(
    'view history is local, frozen within a visit and saved for the next; exact delta and zero baseline, keyboard disclosure, source/time evidence, source switch and corrupt history fallback',
  );
  const observationDay = await evaluate(
    "document.querySelector('.overview-observations').dataset.observationDate",
  );
  const observed = recentObservations(new Date(observationDay + 'T04:00:00Z'));
  assert.equal(await evaluate("document.querySelectorAll('.overview-disclosure').length"), 0);
  assert.equal(
    await evaluate("document.querySelectorAll('.recent-events .observation-summary').length"),
    observed.events.length,
  );
  assert.equal(await evaluate("document.querySelectorAll('.observation-window').length"), 0);
  assert.ok(
    requests.some((request) => new URL(request.url).pathname === '/api/news'),
    'overview automatically reads news',
  );
  for (const name of ['recent-events', 'research-news']) {
    assert.equal(await evaluate(`document.querySelector('.${name}').tagName`), 'SECTION');
    assert.equal(
      await evaluate(`document.querySelector('.${name} .module-heading').checkVisibility()`),
      true,
    );
  }
  assert.equal(
    await evaluate("document.querySelectorAll('[data-observed-event]').length"),
    observed.events.length,
  );
  if (observed.pending)
    assert.ok(
      await evaluate("document.querySelector('.observation-group h3').innerText === '待关注'"),
    );
  assert.equal(
    await evaluate("document.querySelectorAll('.research-news .observation-list > li').length"),
    observed.news.length,
  );
  await until(
    () => evaluate("!document.querySelector('.refresh-button').disabled"),
    'observation startup settled',
  );
  await until(
    () => evaluate("document.querySelectorAll('.industry-list > li').length === 8"),
    'cached industry news loads automatically',
  );
  assert.equal(
    await evaluate("document.querySelector('.research-news .module-meta').innerText"),
    '8 / 12 条',
  );
  await evaluate("document.querySelector('.news-more').click()");
  assert.equal(await evaluate("document.querySelectorAll('.industry-list > li').length"), 12);
  await evaluate(
    "document.querySelector('select[aria-label=新闻主题]').value='security';document.querySelector('select[aria-label=新闻主题]').dispatchEvent(new Event('change',{bubbles:true}))",
  );
  assert.equal(await evaluate("document.querySelectorAll('.industry-list > li').length"), 3);
  assert.equal(
    await evaluate("document.querySelector('.research-news .module-meta').innerText"),
    '3 条',
  );
  await evaluate(
    "document.querySelector('select[aria-label=新闻来源]').value='coindesk';document.querySelector('select[aria-label=新闻来源]').dispatchEvent(new Event('change',{bubbles:true}))",
  );
  assert.equal(await evaluate("document.querySelectorAll('.industry-list > li').length"), 1);
  assert.equal(
    await evaluate("document.querySelector('.research-news .module-meta').innerText"),
    '1 条',
  );
  await evaluate(
    "{ const a=document.querySelector('.industry-list .observation-title a'); a.addEventListener('click', e=>e.preventDefault(), {once:true}); a.click(); }",
  );
  await until(
    () => evaluate("document.querySelectorAll('.industry-list .news-read').length === 1"),
    'opened headline marked read',
  );
  await navigate('/assets', '.asset-grid');
  await navigate('/overview', '.research-news');
  await until(
    () => evaluate("document.querySelectorAll('.industry-list .news-read').length === 1"),
    'session filter and read state restored',
  );
  assert.equal(
    await evaluate("document.querySelector('select[aria-label=新闻主题]').value"),
    'security',
  );
  assert.equal(
    await evaluate("document.querySelector('select[aria-label=新闻来源]').value"),
    'coindesk',
  );
  await evaluate(
    "for(const select of document.querySelectorAll('.news-filters select')) {select.value='all';select.dispatchEvent(new Event('change',{bubbles:true}));}",
  );
  await until(
    () => evaluate("document.querySelectorAll('.industry-list > li').length === 8"),
    'news filters reset',
  );
  await cdp('Fetch.enable', {
    patterns: [{ urlPattern: `${base}/api/news`, requestStage: 'Request' }],
  });
  await evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await until(() => pausedRequests.length === 1, 'news failure fixture');
  await cdp('Fetch.fulfillRequest', {
    requestId: pausedRequests[0].requestId,
    responseCode: 200,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
    body: Buffer.from('{"unexpected":true}').toString('base64'),
  });
  pausedRequests.length = 0;
  await cdp('Fetch.disable');
  await until(
    () =>
      evaluate(
        "document.querySelector('.research-news [role=status]').innerText.includes('新闻读取失败')",
      ),
    'news failure retains visible stories',
  );
  assert.equal(await evaluate("document.querySelectorAll('.industry-list > li').length"), 8);
  // New stories should wait for an explicit insertion, preserving the current reading position.
  const updatedNews = await (await fetch(base + '/api/news')).json();
  updatedNews.items.unshift({
    ...updatedNews.items[0],
    title: 'New security fixture',
    url: 'https://cointelegraph.com/news/new-reading-fixture',
    published_at: new Date().toISOString(),
    source: 'cointelegraph',
    topic: 'security',
  });
  const firstHeadline = await evaluate(
    "document.querySelector('.industry-list .observation-title').innerText",
  );
  await cdp('Fetch.enable', {
    patterns: [{ urlPattern: `${base}/api/news`, requestStage: 'Request' }],
  });
  await evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await until(() => pausedRequests.length === 1, 'incoming story fixture');
  await cdp('Fetch.fulfillRequest', {
    requestId: pausedRequests[0].requestId,
    responseCode: 200,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
    body: Buffer.from(JSON.stringify(updatedNews)).toString('base64'),
  });
  pausedRequests.length = 0;
  await cdp('Fetch.disable');
  await until(
    () => evaluate("document.querySelector('.news-incoming')?.innerText.includes('1 条新内容')"),
    'new story awaits insertion',
  );
  assert.equal(
    await evaluate("document.querySelector('.industry-list .observation-title').innerText"),
    firstHeadline,
  );
  await evaluate("document.querySelector('.news-incoming').click()");
  await until(
    () =>
      evaluate(
        "document.querySelector('.industry-list .observation-title').innerText.includes('New security fixture')",
      ),
    'insert new story on request',
  );
  checks.push(
    'news counts follow filters and pagination, session filters and read headlines survive navigation, new stories are inserted only on request',
  );
  await until(
    () => evaluate("!document.querySelector('.refresh-button').disabled"),
    'news navigation startup settled',
  );
  const beforeObservations = requests.filter((r) => r.method === 'POST').length;
  assert.equal(
    await evaluate(
      "[...document.querySelectorAll('.overview-observations a[target=_blank]')].every(a=>a.rel.includes('noopener') && a.href.startsWith('https://'))",
    ),
    true,
  );
  await evaluate(
    "document.querySelector('.overview-observations').scrollIntoView({block:'start'})",
  );
  await screenshot('overview-observations-desktop.png', false);
  if (observed.events.length) {
    const eventTarget = await evaluate(
      "document.querySelector('.recent-events .observation-title').getAttribute('href')",
    );
    await evaluate("document.querySelector('.recent-events .observation-title').click()");
    await until(
      () => evaluate('location.pathname+location.hash === ' + JSON.stringify(eventTarget)),
      'observation event link',
    );
    await until(
      () =>
        evaluate(
          "document.querySelector('.asset-events').open && document.activeElement.id === location.hash.slice(1)",
        ),
      'native event fragment opens and focuses its record',
    );
    assert.equal(
      requests.filter((r) => r.method === 'POST').length,
      beforeObservations,
      'reading an event never registers refresh',
    );
    await screenshot('event-observation-target.png', false);
  }
  if (observed.news.length) {
    await navigate('/overview#news-' + observed.news[0].id, '.research-news');
    await until(
      () =>
        evaluate(
          "document.querySelector('.curated-news').open && document.activeElement.id === location.hash.slice(1)",
        ),
      'direct news fragment opens research picks and focuses its record',
    );
  } else await navigate('/overview', '.overview-observations');
  await until(
    () => evaluate("!document.querySelector('.refresh-button').disabled"),
    'startup settled after observation navigation',
  );
  await evaluate("document.querySelector('.market-changes').scrollIntoView({block:'start'})");
  await screenshot('overview-dashboard.png');
  checks.push(
    'recent events and industry news are always visible, automatically read cached RSS, filter topics and publishers, paginate eight stories, retain cache on invalid API responses and support native event and curated-news deep links',
  );
  const marketOrder =
    "[...document.querySelectorAll('.market-quotes-table .market-asset-order')].map(a => a.getAttribute('href').split('/').pop())";
  const directoryOrder =
    "[...document.querySelectorAll('.asset-card-link')].map(a => a.getAttribute('href').split('/').pop())";
  const defaultOrder = assets.map((asset) => asset.slug);
  const ethFirst = ['eth', 'btc', 'bnb', 'sol', 'hype', 'aave'];
  assert.equal(
    await evaluate(
      "document.querySelectorAll('.order-toggle,.order-step,.market-order-buttons').length",
    ),
    0,
  );
  assert.equal(
    await evaluate("document.querySelector('.market-asset-order').title.includes('按住拖动')"),
    true,
  );
  assert.deepEqual(await evaluate(marketOrder), defaultOrder);
  checks.push('overview sorting uses asset drag surfaces without separate sorting controls');
  await evaluate(
    `localStorage.setItem('northstar.asset-order.v1', ${JSON.stringify(JSON.stringify(defaultOrder.filter((a) => a !== 'aave')))})`,
  );
  await navigate('/overview', '.feed-panel');
  await until(
    async () => JSON.stringify(await evaluate(marketOrder)) === JSON.stringify(defaultOrder),
    'old saved order appends AAVE',
  );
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
        await evaluate("document.querySelector('[data-drop-position]').dataset.orderId"),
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
  assert.equal(
    await evaluate("document.querySelectorAll('.asset-order-controls,.asset-drag-handle').length"),
    0,
  );
  await dragAsset('eth', 'btc', { cancel: true });
  assert.deepEqual(await evaluate(marketOrder), defaultOrder);
  await dragAsset('eth', 'btc', { outside: true });
  assert.deepEqual(await evaluate(marketOrder), defaultOrder);
  await dragAsset('eth', 'btc', { shot: 'overview-reordered.png' });
  await until(
    async () => JSON.stringify(await evaluate(marketOrder)) === JSON.stringify(ethFirst),
    'mouse market reorder',
  );
  await evaluate('document.querySelector(\'.primary-nav a[href="/assets"]\').click()');
  await until(
    async () => JSON.stringify(await evaluate(directoryOrder)) === JSON.stringify(ethFirst),
    'shared directory order after SPA navigation',
  );
  await navigate('/assets', '.asset-grid');
  await until(
    async () => JSON.stringify(await evaluate(directoryOrder)) === JSON.stringify(ethFirst),
    'saved order after reload',
  );
  // Cross-row card dragging preserves intervening items, then restores them.
  await dragAsset('hype', 'eth', { shot: 'assets-drag.png' });
  assert.deepEqual(await evaluate(directoryOrder), ['hype', 'eth', 'btc', 'bnb', 'sol', 'aave']);
  await dragAsset('hype', 'sol');
  assert.deepEqual(await evaluate(directoryOrder), ethFirst);
  await evaluate('document.querySelector(\'.asset-drag-surface[href="/assets/eth"]\').focus()');
  await keyPress(' ');
  await keyPress('ArrowDown');
  await keyPress('Escape');
  assert.deepEqual(await evaluate(directoryOrder), ethFirst);
  await keyPress(' ');
  await keyPress('ArrowRight');
  await keyPress('Enter');
  await until(
    async () => JSON.stringify(await evaluate(directoryOrder)) === JSON.stringify(defaultOrder),
    'keyboard directory reorder',
  );
  assert.equal(await evaluate('location.pathname'), '/assets', 'dragging must not open the asset');
  // Exercise real touch input at a narrow viewport, including native pointer cancellation.
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await evaluate('window.scrollTo(0, 0)');
  await cdp('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 150, y: 550, id: 1 }],
  });
  for (const y of [510, 450, 380, 300]) {
    await cdp('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 150, y, id: 1 }],
    });
    await delay(20);
  }
  await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await until(() => evaluate('window.scrollY > 0'), 'quick touch swipe scrolls instead of sorting');
  assert.deepEqual(await evaluate(directoryOrder), defaultOrder);
  await navigate('/assets', '.asset-grid');
  await dragAsset('eth', 'btc', { touch: true, cancel: true });
  assert.deepEqual(await evaluate(directoryOrder), defaultOrder);
  await dragAsset('eth', 'btc', { touch: true, shot: 'assets-drag-mobile.png' });
  assert.deepEqual(await evaluate(directoryOrder), ethFirst);
  await dragAsset('eth', 'btc', { touch: true });
  assert.deepEqual(await evaluate(directoryOrder), defaultOrder);
  const tap = await evaluate(
    "(() => { const r = document.querySelector('.asset-card-link').getBoundingClientRect(); return { x: r.x + 90, y: r.y + 50, id: 1 }; })()",
  );
  await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tap] });
  await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await until(
    () =>
      evaluate("location.pathname === '/assets/btc' && !!document.querySelector('.guide-card')"),
    'ordinary tap opens details',
  );
  await navigate('/assets', '.asset-grid');
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1100,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await evaluate('document.querySelector(\'.primary-nav a[href="/overview"]\').click()');
  await until(
    async () => JSON.stringify(await evaluate(marketOrder)) === JSON.stringify(defaultOrder),
    'directory order shared back to market',
  );
  await evaluate(
    "window.originalSetItem = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('blocked storage fixture'); }",
  );
  await dragAsset('eth', 'btc');
  await until(
    () => evaluate("!!document.querySelector('.asset-order-warning')"),
    'storage warning',
  );
  assert.deepEqual(await evaluate(marketOrder), ethFirst);
  await evaluate('document.querySelector(\'.primary-nav a[href="/assets"]\').click()');
  await until(
    async () => JSON.stringify(await evaluate(directoryOrder)) === JSON.stringify(ethFirst),
    'session order survives SPA navigation',
  );
  await evaluate('Storage.prototype.setItem = window.originalSetItem');
  await dragAsset('eth', 'btc');
  await until(
    () => evaluate("!document.querySelector('.asset-order-warning')"),
    'storage recovery',
  );
  await evaluate("localStorage.setItem('northstar.asset-order.v1', '{broken')");
  await navigate('/overview', '.feed-panel');
  await until(
    async () => JSON.stringify(await evaluate(marketOrder)) === JSON.stringify(defaultOrder),
    'invalid saved order fallback',
  );
  await evaluate("localStorage.removeItem('northstar.asset-order.v1')");
  await dragAsset('aave', 'btc');
  assert.deepEqual(await evaluate(marketOrder), [
    'aave',
    ...defaultOrder.filter((a) => a !== 'aave'),
  ]);
  await dragAsset('aave', 'hype');
  assert.deepEqual(await evaluate(marketOrder), defaultOrder);
  checks.push(
    'direct asset dragging without handles: mouse/card moves, touch long press, quick swipe scroll, tap opens details, keyboard, cancellation, persistence and storage recovery',
  );
  const clickPoint = await evaluate(
    "(() => { const r = document.querySelector('.market-asset-order').getBoundingClientRect(); return { x: r.x + 50, y: r.y + 24 }; })()",
  );
  await cdp('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    ...clickPoint,
    button: 'left',
    clickCount: 1,
  });
  await cdp('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    ...clickPoint,
    button: 'left',
    clickCount: 1,
  });
  await until(
    () =>
      evaluate("location.pathname === '/assets/btc' && !!document.querySelector('.guide-card')"),
    'ordinary mouse click opens details',
  );
  await navigate('/assets', '.asset-grid');
  await evaluate("document.querySelector('.asset-card-link').focus()");
  await keyPress('Enter');
  await until(
    () =>
      evaluate("location.pathname === '/assets/btc' && !!document.querySelector('.guide-card')"),
    'ordinary Enter opens details',
  );
  await navigate('/overview', '.feed-panel');
  const payload = await fetch(base + '/api/dashboard').then((r) => r.json());
  assert.deepEqual(payload.dashboard.jobs.map((j) => j.id).sort(), ['cg-quotes', 'cmc-quotes']);
  assert.ok(payload.dashboard.values.every((v) => ['cg-quotes', 'cmc-quotes'].includes(v.job)));
  // Hold a cache read while repeated visibility events try to start another one.
  // Leaving the market layout must abort this in-flight request as well as its timer.
  await cdp('Fetch.enable', {
    patterns: [{ urlPattern: `${base}/api/dashboard`, requestStage: 'Request' }],
  });
  await evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await until(() => pausedRequests.length === 1, 'pending cache read');
  await evaluate("for (let i=0;i<5;i++) document.dispatchEvent(new Event('visibilitychange'))");
  await delay(200);
  assert.equal(pausedRequests.length, 1, 'visibility changes must not overlap cache reads');
  // Navigate via the user's entry point, then check each asset and legacy query strings.
  await evaluate('document.querySelector(\'tbody a[href="/assets/btc"]\').click()');
  await until(() => evaluate("!!document.querySelector('.guide-card')"), 'asset link');
  await cdp('Fetch.disable');
  await until(
    () => cancelledRequests.includes(pausedRequests[0].networkId),
    'leaving quotes aborts the in-flight cache read',
  );
  const afterGuideNavigation = requests.length;
  await delay(31000);
  assert.equal(
    requests.slice(afterGuideNavigation).filter((r) => new URL(r.url).pathname.startsWith('/api/'))
      .length,
    0,
    'SPA navigation must unsubscribe from quote polling',
  );
  checks.push(
    'visibility events do not overlap cache reads; client navigation aborts the pending read and stops API polling for 31 seconds',
  );
  for (const { slug: asset } of assets) {
    const count = metricGuides[asset].length;
    const eventCount = assetEvents[asset].length;
    const ecosystem = assetEcosystem[asset];
    await navigate(`/assets/${asset}?view=long&chart=old-snapshot`, '.guide-card');
    assert.equal(await evaluate("document.querySelectorAll('.guide-card').length"), count);
    assert.deepEqual(
      await evaluate(
        "[...document.querySelectorAll('.guide-reading a')].map(a=>a.getAttribute('href'))",
      ),
      readingGuides[asset].priority.map((step) => `#metric-${step.key}`),
    );
    assert.equal(await evaluate("document.querySelectorAll('.guide-terms').length"), count);
    assert.equal(await evaluate("document.querySelectorAll('.guide-terms[open]').length"), 0);
    assert.equal(
      await evaluate(
        "[...document.querySelectorAll('.guide-related a')].every(a=>a.getAttribute('href').startsWith('#metric-') && document.querySelector(a.getAttribute('href'))?.classList.contains('guide-card'))",
      ),
      true,
    );
    assert.equal(await evaluate("document.querySelectorAll('.guide-group').length"), 3);
    assert.equal(
      await evaluate(
        "document.querySelector('.guide-heading').nextElementSibling.classList.contains('guide-reading')",
      ),
      true,
    );
    assert.equal(await evaluate("document.querySelector('.asset-profile').open"), false);
    await evaluate("document.querySelector('.asset-profile > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.asset-profile').open"), true);
    assert.equal(await evaluate("document.querySelectorAll('.asset-basics > div').length"), 4);
    assert.equal(
      await evaluate("document.querySelectorAll('.asset-profile .asset-info-links a').length"),
      3,
    );
    assert.equal(await evaluate("document.querySelector('.asset-supply').open"), false);
    assert.equal(
      await evaluate("document.querySelectorAll('.supply-allocation > div').length"),
      assetInfo[asset].supply.allocation.length,
    );
    assert.equal(await evaluate("document.querySelector('.asset-development').open"), false);
    const beforeDevelopment = requests.length;
    await evaluate("document.querySelector('.asset-development > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.asset-development').open"), true);
    assert.deepEqual(
      await evaluate("[...document.querySelectorAll('.development-list a')].map(a => a.href)"),
      assetDevelopment[asset].links.map((link) => link.url),
    );
    await keyPress('Tab');
    assert.equal(
      await evaluate('document.activeElement.href'),
      assetDevelopment[asset].links[0].url,
    );
    await evaluate("document.querySelector('.asset-development').scrollIntoView({block:'center'})");
    if (['btc', 'aave'].includes(asset))
      await screenshot(`${asset}-development-desktop.png`, false);
    await evaluate("document.querySelector('.asset-development > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.asset-development').open"), false);
    assert.equal(
      requests.slice(beforeDevelopment).filter((r) => new URL(r.url).pathname.startsWith('/api/'))
        .length,
      0,
    );
    if (asset === 'aave') {
      assert.equal(
        await evaluate(
          "document.querySelector('.asset-information').innerText.includes('治理代币 · AAVE')",
        ),
        true,
      );
      await screenshot('aave-guide-desktop.png', false);
    }
    assert.equal(
      await evaluate(
        "[...document.querySelectorAll('.asset-information a')].every(a=>a.href.startsWith('https://') && a.target==='_blank' && a.rel.includes('noopener') && a.rel.includes('noreferrer'))",
      ),
      true,
    );
    assert.equal(
      await evaluate(
        "document.querySelectorAll('.guide-favorite,.guide-filter,.guide-reset,.guide-footnote').length",
      ),
      0,
    );
    assert.equal(
      await evaluate("/复核于|公开可查看|只看收藏/.test(document.querySelector('main').innerText)"),
      false,
    );
    assert.equal(await evaluate("document.querySelectorAll('.guide-explanation[open]').length"), 0);
    assert.equal(
      await evaluate("document.querySelectorAll('.guide-link-instructions[open]').length"),
      0,
    );
    assert.equal(
      await evaluate("document.querySelector('.asset-back-link').getAttribute('aria-label')"),
      '返回全部标的',
    );
    assert.equal(await evaluate("!!document.querySelector('.asset-back-link svg')"), true);
    assert.deepEqual(
      await evaluate(`(() => {
        const link = document.querySelector('.asset-back-link');
        return {text:link.textContent.trim(),href:link.getAttribute('href'),title:link.title};
      })()`),
      { text: '返回全部标的', href: '/assets', title: '返回全部标的' },
    );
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
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.guide-explanation').open"), true);
    assert.equal(
      await evaluate(
        "document.querySelector('.guide-explanation[open]').innerText.includes('容易误读的地方')",
      ),
      true,
    );
    const firstMetric = metricGuides[asset][0];
    assert.equal(
      await evaluate("document.querySelectorAll('.metric-copy').length"),
      metricGuides[asset].length,
    );
    // Isolated browser: capture the write without touching the user's system clipboard.
    await evaluate(
      "Object.defineProperty(navigator, 'clipboard', {configurable:true,value:{writeText:async text => {window.testCopiedLink=text;}}})",
    );
    await evaluate("document.querySelector('.metric-copy').focus()");
    await keyPress('Enter');
    await until(
      () => evaluate("document.querySelector('.metric-copy').title === '链接已复制'"),
      `${asset}: copied link status`,
    );
    assert.equal(
      await evaluate('window.testCopiedLink'),
      `${base}/assets/${asset}#metric-${firstMetric.key}`,
    );
    await evaluate(
      "navigator.clipboard.writeText = async () => {throw new Error('clipboard blocked')}",
    );
    await keyPress('Enter');
    await until(
      () => evaluate("!!document.querySelector('.metric-copy-fallback input')"),
      `${asset}: manual copy fallback`,
    );
    assert.equal(
      await evaluate("document.querySelector('.metric-copy-fallback input').value"),
      `${base}/assets/${asset}#metric-${firstMetric.key}`,
    );
    await evaluate("document.querySelector('.metric-copy-fallback input').focus()");
    assert.equal(
      await evaluate(
        'document.activeElement.selectionEnd - document.activeElement.selectionStart === document.activeElement.value.length',
      ),
      true,
    );
    await keyPress('Escape');
    assert.equal(await evaluate("!!document.querySelector('.metric-copy-fallback')"), false);
    assert.equal(await evaluate("document.activeElement.matches('.metric-copy')"), true);
    await evaluate(
      "Object.defineProperty(navigator, 'clipboard', {configurable:true,value:undefined})",
    );
    await keyPress('Enter');
    await until(
      () => evaluate("!!document.querySelector('.metric-copy-fallback input')"),
      `${asset}: unavailable Clipboard API fallback`,
    );
    await keyPress('Escape');
    await evaluate("document.querySelector('.guide-explanation > summary').focus()");
    const firstTerm = readingGuides[asset].metrics[firstMetric.key].terms[0];
    const beforeReading = requests.length;
    await evaluate("document.querySelector('.guide-terms > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.guide-terms').open"), true);
    assert.deepEqual(
      await evaluate(
        "[...document.querySelectorAll('.guide-terms [data-term]')].slice(0, document.querySelector('.guide-terms dl').children.length).map(e=>e.dataset.term)",
      ),
      readingGuides[asset].metrics[firstMetric.key].terms,
    );
    assert.equal(
      await evaluate(`document.querySelector('[data-term="${firstTerm}"] dd').innerText`),
      guideGlossary[firstTerm].definition,
    );
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.guide-terms').open"), false);
    await evaluate("document.querySelector('.guide-explanation > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.guide-explanation').open"), false);
    const firstStep = readingGuides[asset].priority[0].key;
    await evaluate("document.querySelector('.guide-reading a').focus()");
    await keyPress('Enter');
    await until(
      () =>
        evaluate(
          `location.hash === '#metric-${firstStep}' && document.activeElement.id === 'metric-${firstStep}'`,
        ),
      `${asset}: priority anchor focus`,
    );
    await evaluate(
      `document.querySelector('#metric-${firstStep} .guide-explanation > summary').focus()`,
    );
    await keyPress('Enter');
    const related = readingGuides[asset].metrics[firstStep].related[0];
    await evaluate(`document.querySelector('#metric-${firstStep} .guide-related a').focus()`);
    await keyPress('Enter');
    await until(
      () =>
        evaluate(
          `location.hash === '#metric-${related}' && document.activeElement.id === 'metric-${related}'`,
        ),
      `${asset}: related anchor focus`,
    );
    await cdp('Page.navigate', { url: `${base}/assets/${asset}#metric-${firstStep}` });
    await until(
      () =>
        evaluate(
          `!!document.querySelector('#metric-${firstStep}') && document.activeElement.id === 'metric-${firstStep}'`,
        ),
      `${asset}: direct fragment landing`,
    );
    assert.equal(
      requests.slice(beforeReading).filter((r) => new URL(r.url).pathname.startsWith('/api/'))
        .length,
      0,
    );
    assert.equal(await evaluate("document.querySelector('.asset-events').open"), false);
    const beforeEvents = requests.length;
    await evaluate("document.querySelector('.asset-events > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.asset-events').open"), true);
    assert.equal(
      await evaluate("document.querySelectorAll('.event-table tbody tr').length"),
      eventCount,
    );
    assert.equal(
      await evaluate(
        "[...document.querySelectorAll('.event-table tbody tr')].every(row => row.querySelector('.event-status').innerText && row.querySelector('.event-date small').innerText && /^\\d{4}-\\d{2}-\\d{2}$/.test(row.querySelector('.event-source time').dateTime))",
      ),
      true,
    );
    if (asset === 'sol') {
      assert.equal(
        await evaluate(
          "document.querySelector('[data-event-id=alpenglow] .event-status').innerText",
        ),
        '已确认',
      );
      assert.equal(
        await evaluate(
          "document.querySelector('[data-event-id=alpenglow] .event-date time').dateTime === '2026-10-21'",
        ),
        true,
      );
    }
    if (asset === 'hype') {
      assert.equal(
        await evaluate(
          "document.querySelector('[data-event-id=genesis-announcement] .event-status').innerText",
        ),
        '已公告',
      );
      assert.equal(
        await evaluate(
          "document.querySelector('[data-event-id=genesis-announcement] .event-date small').innerText",
        ),
        '公告日期',
      );
    }
    if (['sol', 'hype', 'aave'].includes(asset)) {
      await evaluate("document.querySelector('.asset-events').scrollIntoView({block:'center'})");
      await screenshot(`${asset}-events-desktop.png`, false);
    }
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.asset-events').open"), false);
    assert.equal(
      requests.slice(beforeEvents).filter((r) => new URL(r.url).pathname.startsWith('/api/'))
        .length,
      0,
      'opening static events must not request data or start polling',
    );
    assert.equal(await evaluate("document.querySelector('.asset-ecosystem').open"), false);
    assert.ok(ecosystem.length >= 4 && ecosystem.length <= 6);
    const beforeEcosystem = requests.length;
    await evaluate("document.querySelector('.asset-ecosystem > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.asset-ecosystem').open"), true);
    assert.deepEqual(
      await evaluate(`([...document.querySelectorAll('.ecosystem-list > li')].map(row => ({
        id: row.dataset.projectId,
        name: row.querySelector('h3').innerText,
        url: row.querySelector('a').href,
      })))`),
      ecosystem.map(({ id, name, url }) => ({ id, name, url })),
      `${asset} ecosystem entry identity and official links`,
    );
    assert.equal(
      await evaluate(`(() => {
        const basics = [...document.querySelectorAll('.asset-info-links a')].map(a => a.href);
        return [...document.querySelectorAll('.ecosystem-list > li')].every(row =>
          row.querySelector('.ecosystem-heading span').innerText && row.querySelector('p').innerText &&
          !basics.includes(row.querySelector('a').href));
      })()`),
      true,
      'ecosystem entries have purpose/category and do not repeat basic information links',
    );
    await keyPress('Tab');
    assert.equal(
      await evaluate('document.activeElement.href'),
      ecosystem[0].url,
      'expanded ecosystem links are reachable by keyboard',
    );
    await evaluate("document.querySelector('.asset-ecosystem').scrollIntoView({block:'center'})");
    await screenshot(`${asset}-ecosystem-desktop.png`, false);
    await evaluate("document.querySelector('.asset-ecosystem > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.asset-ecosystem').open"), false);
    assert.equal(
      requests.slice(beforeEcosystem).filter((r) => new URL(r.url).pathname.startsWith('/api/'))
        .length,
      0,
      'opening static ecosystem entries must not request data or start polling',
    );
  }
  checks.push(
    '55 core cards across six assets, public external links, default collapsed explanations, Enter expands/collapses, old queries show guides',
    'six priority paths, all related targets, contextual glossary keyboard disclosure, fragment focus and direct-link reload without API requests',
    'all metric copy controls, clean fragment URLs without legacy queries, clipboard success, denied clipboard fallback selection and Escape focus recovery',
  );
  checks.push(
    'six supply allocation descriptions and collapsed development lists: scoped official links, keyboard access and no development API requests',
  );
  checks.push(
    `six collapsed event tables with ${Object.values(assetEvents).flat().length} records: dated official sources, keyboard expansion, uncertain dates stay pending, announcement dates stay distinct, no API requests`,
  );
  checks.push(
    `six collapsed ecosystem lists with ${Object.values(assetEcosystem).flat().length} official entries: identity, purpose, category, no repeated basic links, keyboard expansion and link access, no API requests`,
  );
  await navigate('/assets/aave', '.guide-card');
  await evaluate("document.querySelector('.asset-supply > summary').click()");
  await until(
    () =>
      evaluate(
        "document.querySelector('.asset-supply').innerText.includes('15,430,000.123456789')",
      ),
    'AAVE exact cached supply',
  );
  assert.equal(
    await evaluate("document.querySelector('.asset-supply').innerText.includes('16,000,000')"),
    true,
  );
  await screenshot('aave-supply-desktop.png', false);
  await until(
    () => evaluate("document.querySelector('.supply-grid').getAttribute('aria-busy') === 'false'"),
    'AAVE automatic update completed',
  );
  checks.push(
    'AAVE default appended order, drag-to-first and restore, governance identity and exact same-source supply read',
  );
  for (const [asset, title, links, boundary] of [
    ['bnb', 'BSC 质押规模与验证者参与', 2, '总览计数不能代替质押集中度'],
    ['hype', 'HYPE 质押规模与服务商分布', 3, 'Providers 不是完整的共识投票权分布'],
  ]) {
    await navigate(`/assets/${asset}`, '#metric-staking');
    assert.equal(await evaluate("document.querySelector('#metric-staking h3').innerText"), title);
    assert.equal(
      await evaluate("document.querySelectorAll('#metric-staking .guide-links a').length"),
      links,
    );
    assert.equal(
      await evaluate("document.querySelector('#metric-staking .guide-explanation').open"),
      false,
    );
    await evaluate("document.querySelector('#metric-staking .guide-explanation summary').focus()");
    await keyPress('Enter');
    assert.equal(
      await evaluate("document.querySelector('#metric-staking .guide-explanation').open"),
      true,
    );
    assert.equal(
      await evaluate(
        `document.querySelector('#metric-staking').innerText.includes(${JSON.stringify(boundary)})`,
      ),
      true,
    );
    await evaluate("document.querySelector('#metric-staking').scrollIntoView({block:'center'})");
    await screenshot(`${asset}-staking-desktop.png`, false);
    await keyPress('Enter');
    assert.equal(
      await evaluate("document.querySelector('#metric-staking .guide-explanation').open"),
      false,
    );
  }
  checks.push(
    'BNB and HYPE staking cards: public data versus mechanism labels, explicit scope limits, keyboard expansion and collapse',
  );
  await navigate('/assets', '.asset-grid');
  await screenshot('assets-desktop.png');
  assert.equal(await evaluate("document.querySelectorAll('.asset-card').length"), assets.length);
  assert.equal(
    await evaluate(
      "document.querySelectorAll('.metric-finder,.list-tools,.asset-card-bottom').length",
    ),
    0,
  );
  assert.equal(await evaluate("document.body.innerText.includes('智能合约平台')"), false);
  await until(
    () =>
      evaluate(
        "[...document.querySelectorAll('.asset-card .coin-image')].every(img => img.complete && img.naturalWidth > 0)",
      ),
    'directory asset icons',
  );
  await navigate('/assets/eth', '.guide-card');
  assert.equal(
    await evaluate(
      "document.querySelectorAll('.guide-favorite,.guide-filter,.guide-reset,.guide-footnote').length",
    ),
    0,
  );
  assert.equal(
    await evaluate("document.querySelectorAll('[data-guide-search],input[type=search]').length"),
    0,
  );
  checks.push('guide shows all metrics without search or favorite controls');
  await navigate('/assets/hype', '.guide-card');
  await evaluate(
    "document.querySelector('#metric-open-interest .guide-link-instructions summary').focus()",
  );
  await keyPress('Enter');
  assert.equal(
    await evaluate("document.querySelector('#metric-open-interest .guide-link-instructions').open"),
    true,
  );
  assert.equal(
    await evaluate(
      "document.querySelector('#metric-open-interest .guide-link-instructions').innerText.includes('Open Interest')",
    ),
    true,
  );
  assert.equal(
    await evaluate("document.querySelector('#metric-perps-volume .guide-link-instructions').open"),
    false,
  );
  checks.push(
    'shared external dashboards: distinct field notes and keyboard-expandable viewing steps',
  );
  await navigate('/assets/btc', '.guide-card');
  const automaticFixture = new Database(path.join(dataDir, 'northstar.sqlite'));
  automaticFixture
    .prepare("UPDATE feed_jobs SET state='queued', next_run=?, error=NULL WHERE id='cmc-quotes'")
    .run(new Date(Date.now() - 1000).toISOString());
  const beforeSupplyRead = requests.length;
  await evaluate("document.querySelector('.asset-supply > summary').click()");
  await until(
    () =>
      evaluate("document.querySelector('.asset-supply').innerText.includes('20,999,999.12345678')"),
    'cache shown during automatic update',
  );
  await until(
    () =>
      requests
        .slice(beforeSupplyRead)
        .some((r) => r.method === 'POST' && new URL(r.url).pathname === '/api/data/refresh'),
    'automatic supply update registration',
  );
  assert.equal(
    await evaluate("document.querySelector('.supply-grid').getAttribute('aria-busy')"),
    'true',
  );
  const updatedAt = new Date().toISOString();
  for (const [metric, value] of [
    ['circulating', '20999999.22345678'],
    ['totalSupply', '20999999.9'],
  ])
    automaticFixture
      .prepare(
        'INSERT INTO feed_observations (id,binding_id,value,observed_at,source_published_at,fetched_at,available_at,revision,response_sha256,adapter_version) VALUES (?,?,?,?,?,?,?,1,?,?)',
      )
      .run(
        crypto.randomUUID(),
        'coinmarketcap:btc:' + metric + ':v1',
        value,
        updatedAt,
        updatedAt,
        updatedAt,
        updatedAt,
        'b'.repeat(64),
        'ui-auto-update-fixture',
      );
  automaticFixture
    .prepare(
      "UPDATE feed_jobs SET state='succeeded', last_attempt=?, last_success=?, next_run=? WHERE id='cmc-quotes'",
    )
    .run(updatedAt, updatedAt, new Date(Date.now() + 3600000).toISOString());
  automaticFixture.close();
  await until(
    () =>
      evaluate(
        "document.querySelector('.asset-supply').innerText.includes('20,999,999.22345678') && document.querySelector('.supply-grid').getAttribute('aria-busy')==='false'",
      ),
    'completed update replaces cached supply',
  );
  assert.equal(
    await evaluate(
      "document.querySelectorAll('.asset-supply button,.supply-toolbar,.supply-values-row').length",
    ),
    0,
  );
  assert.equal(
    await evaluate("document.querySelector('.supply-source > span[title]').title"),
    updatedAt,
  );
  assert.equal(
    await evaluate("getComputedStyle(document.querySelector('.supply-number small')).display"),
    'inline',
  );
  assert.equal(
    await evaluate("document.querySelector('.supply-source a').href"),
    'https://coinmarketcap.com/currencies/bitcoin/',
  );
  assert.equal(
    await evaluate("document.querySelector('.asset-supply').innerText.includes('21,000,000 BTC')"),
    true,
  );
  const supplyWrites = () =>
    requests
      .slice(beforeSupplyRead)
      .filter((r) => r.method === 'POST' && new URL(r.url).pathname === '/api/data/refresh').length;
  assert.equal(supplyWrites(), 1);
  await evaluate("document.querySelector('.asset-supply > summary').click()");
  await evaluate("document.querySelector('.asset-supply > summary').click()");
  await delay(300);
  assert.equal(supplyWrites(), 1, 'repeated expansion does not register another update');
  await screenshot('btc-supply-desktop.png', false);
  await navigate('/assets/btc', '.guide-card');
  await evaluate(
    "window.originalSupplyFetch=window.fetch; window.supplyUpdateCalls=0; window.fetch=(url,options)=>String(url).includes('/api/data/refresh') ? (window.supplyUpdateCalls++,Promise.resolve(new Response('{}',{status:503}))) : window.originalSupplyFetch(url,options); document.querySelector('.asset-supply > summary').click()",
  );
  await until(
    () => evaluate("document.querySelector('.supply-message').innerText.includes('自动更新失败')"),
    'failed automatic update keeps received cache',
  );
  assert.equal(
    await evaluate(
      "document.querySelector('.asset-supply').innerText.includes('20,999,999.22345678')",
    ),
    true,
  );
  await evaluate("document.querySelector('.asset-supply > summary').click()");
  await evaluate("document.querySelector('.asset-supply > summary').click()");
  await delay(300);
  assert.equal(await evaluate('window.supplyUpdateCalls'), 1);
  await navigate('/assets/btc', '.guide-card');
  await evaluate("document.querySelector('.asset-supply > summary').click()");
  await until(
    () =>
      evaluate(
        "document.querySelector('.supply-grid').getAttribute('aria-busy')==='false' && !document.querySelector('.supply-message').innerText",
      ),
    'next visit recovers automatic supply update',
  );
  checks.push(
    'automatic supply update once per visit: cached values first, completed work replaces values and data time, no manual button, no repeated writes, failure preserves cache and next visit recovers',
  );
  await navigate('/assets/sol', '.guide-card');
  await evaluate("document.querySelector('.asset-supply > summary').click()");
  await until(
    () => evaluate("document.querySelector('.asset-supply').innerText.includes('未提供')"),
    'missing supply is not zero',
  );
  await navigate('/assets/btc', '.guide-card');
  await evaluate("document.querySelector('.guide-explanation summary').click()");
  await screenshot('btc-guide-desktop.png');
  await evaluate('document.querySelector(\'.guide-jump a[href="#group-3"]\').click()');
  await until(() => evaluate("location.hash === '#group-3'"), 'group navigation');
  assert.equal(
    await evaluate("document.querySelector('#group-3 h2').innerText"),
    '网络安全与矿工经济',
  );
  const diagnosticFixture = new Database(path.join(dataDir, 'northstar.sqlite'));
  const attemptAt = new Date(Date.now() - 60000).toISOString();
  const retryAt = new Date(Date.now() + 1800000).toISOString();
  diagnosticFixture
    .prepare(
      "UPDATE feed_jobs SET state='failed', last_attempt=?, last_success=?, next_run=?, failures=1, error=? WHERE id='cmc-quotes'",
    )
    .run(attemptAt, stamp, retryAt, '来源请求失败（HTTP 429）；SECRET_FIXTURE');
  diagnosticFixture
    .prepare("UPDATE feed_jobs SET state='standby', error=NULL WHERE id='cg-quotes'")
    .run();
  diagnosticFixture
    .prepare("INSERT OR REPLACE INTO feed_meta VALUES ('source_after:coinmarketcap', ?)")
    .run(retryAt);
  diagnosticFixture
    .prepare('INSERT INTO feed_runs VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(
      'diagnostic-failure',
      'cmc-quotes',
      attemptAt,
      attemptAt,
      'failed',
      'HTTP 429 SECRET_FIXTURE',
      null,
      0,
    );
  diagnosticFixture
    .prepare('INSERT INTO feed_runs VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run('diagnostic-standby', 'cg-quotes', attemptAt, attemptAt, 'standby', null, null, 0);
  for (let index = 0; index < 5; index++) {
    const at = new Date(Date.parse(attemptAt) - (index + 1) * 1000).toISOString();
    diagnosticFixture
      .prepare('INSERT INTO feed_runs VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(`diagnostic-success-${index}`, 'cmc-quotes', at, at, 'succeeded', null, null, 42);
  }
  diagnosticFixture.close();
  await navigate('/settings', '.source-panel');
  await until(
    () => evaluate("document.querySelectorAll('.diagnostic-history tbody tr').length === 5"),
    'diagnostic records',
  );
  assert.equal(
    await evaluate("document.querySelector('.source-panel').innerText.includes('来源限流')"),
    true,
  );
  assert.equal(
    await evaluate("document.querySelector('.source-panel').innerText.includes('最近成功')"),
    true,
  );
  assert.equal(
    await evaluate("document.querySelector('.source-panel').innerText.includes('待命')"),
    true,
  );
  assert.equal(
    await evaluate("document.querySelector('.source-panel').innerText.includes('SECRET_FIXTURE')"),
    false,
  );
  assert.equal(await evaluate("document.querySelector('.content-maintenance').open"), false);
  const maintenanceDate = await evaluate(
    "document.querySelector('.maintenance-content time').dateTime",
  );
  const readEvidence = async (name) =>
    JSON.parse(await readFile(path.join(root, 'docs', 'validation', name), 'utf8'));
  const contentSources = combinedInventory(
    inventory(await readEvidence('public-guide-links.json')),
    contentInventory(
      await readEvidence('public-content-links.json'),
      contentUses(),
      maintenanceDate,
      root,
    ),
  );
  const expectedMaintenance = sourceMaintenanceReport(
    contentSources,
    null,
    (await readEvidence('source-followups.json')).sources,
    new Date(maintenanceDate + 'T04:00:00Z'),
  );
  const expectedItems = expectedMaintenance.tasks.filter((task) =>
    task.reasons.some((reason) =>
      ['manual_followup', 'event_followup', 'review_due'].includes(reason),
    ),
  );
  assert.equal(
    await evaluate("document.querySelectorAll('.maintenance-list > li').length"),
    expectedItems.length,
  );
  const beforeContent = requests.filter((r) => r.method === 'POST').length;
  await evaluate("document.querySelector('.content-maintenance > summary').focus()");
  await keyPress('Enter');
  assert.equal(await evaluate("document.querySelector('.content-maintenance').open"), true);
  assert.equal(
    await evaluate(
      "document.querySelector('.maintenance-content').innerText.includes('待核对不代表链接失效')",
    ),
    true,
  );
  assert.equal(
    await evaluate(
      "[...document.querySelectorAll('.maintenance-list a[target=_blank]')].every(a=>a.rel.includes('noopener') && a.href.startsWith('https://'))",
    ),
    true,
  );
  const jump = await evaluate(
    "document.querySelector('.maintenance-context a[href*=metric-]').getAttribute('href')",
  );
  await evaluate("document.querySelector('.content-maintenance').scrollIntoView({block:'start'})");
  await screenshot('settings-maintenance-desktop.png', false);
  await evaluate("document.querySelector('.maintenance-context a[href*=metric-]').click()");
  await until(
    () => evaluate('location.pathname+location.hash === ' + JSON.stringify(jump)),
    'maintenance context jump',
  );
  assert.equal(
    requests.filter((r) => r.method === 'POST').length,
    beforeContent,
    'content reading and navigation must not register writes',
  );
  await navigate('/settings', '.source-panel');
  checks.push(
    'settings content queue agrees with current source records, merges URL reasons, stays collapsed by default, opens by keyboard and jumps to its metric without maintenance writes',
  );
  assert.equal(await evaluate("document.querySelector('.diagnostic-details').open"), false);
  assert.equal(
    await evaluate(
      "document.querySelectorAll('.settings-values,.diagnostic-values,.diagnostic-footnote,.source-panel .refresh-button').length",
    ),
    0,
  );
  assert.equal(
    await evaluate(
      "/近 7 天|连续失败轮次|最近心跳|最近尝试|导出诊断/.test(document.querySelector('.source-panel').innerText)",
    ),
    false,
  );
  await evaluate("document.querySelector('.diagnostic-details > summary').focus()");
  await keyPress('Enter');
  assert.equal(await evaluate("document.querySelector('.diagnostic-details').open"), true);
  assert.equal(
    await evaluate("document.querySelectorAll('.diagnostic-history tbody tr').length"),
    5,
  );
  const beforeDownloads = new Set(await readdir(output));
  await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: output });
  await evaluate("document.querySelector('.diagnostic-export').click()");
  let reportFile;
  await until(async () => {
    reportFile = (await readdir(output)).find(
      (name) => !beforeDownloads.has(name) && /^northstar-diagnostics-.*\.json$/.test(name),
    );
    return Boolean(reportFile);
  }, 'sanitized diagnostic download');
  const exportedText = await readFile(path.join(output, reportFile), 'utf8');
  const exported = JSON.parse(exportedText);
  assert.equal(exported.format_version, 1);
  assert.equal(exported.app_version, version);
  assert.equal(exported.coverage.total, assets.length * marketColumns.length);
  assert.equal(exported.overview_coverage.total, assets.length * overviewColumns.length);
  assert.equal(exported.history.counts.failed, 1);
  assert.equal(
    exported.history.recent.length,
    7,
    'download retains records beyond the visible five',
  );
  assert.equal(exportedText.includes('SECRET_FIXTURE'), false);
  assert.equal(exportedText.includes('csrf'), false);
  assert.equal(exportedText.includes(dataDir), false);
  await screenshot('settings-diagnostics-desktop.png', false);
  await evaluate("document.querySelector('.diagnostic-details > summary').click()");
  checks.push(
    'simplified settings: concise states and sources, technical details collapsed, five recent records maximum and full sanitized JSON download',
  );
  assert.equal(await evaluate("document.querySelectorAll('.source-card').length"), 2);
  assert.equal(
    await evaluate(
      'document.querySelectorAll(\'main a[href^="/settings/"],main a[href="/data-health"],main a[href="/tracking"],main a[href="/research"]\').length',
    ),
    0,
  );
  assert.equal(
    await evaluate("!!document.querySelector('.source-panel > .section-heading .refresh-button')"),
    false,
  );
  await screenshot('settings-desktop.png');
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
  for (const width of [320, 390, 768, 1024, 1440]) {
    await cdp('Emulation.setDeviceMetricsOverride', {
      width,
      height: 950,
      deviceScaleFactor: 1,
      mobile: false,
    });
    for (const route of [
      '/overview',
      '/settings',
      '/assets',
      '/assets/btc',
      '/assets/eth',
      '/assets/bnb',
      '/assets/sol',
      '/assets/hype',
      '/assets/aave',
    ]) {
      await navigate(
        route,
        route === '/overview'
          ? '.feed-panel'
          : route === '/settings'
            ? '.source-panel'
            : route === '/assets'
              ? '.asset-grid'
              : '.guide-card',
      );
      const dimensions = await evaluate(
        '({content:document.documentElement.scrollWidth,viewport:innerWidth})',
      );
      assert.ok(
        dimensions.content <= dimensions.viewport,
        `${route} at ${width}: ${JSON.stringify(dimensions)}`,
      );
      if (route === '/overview') {
        await evaluate("document.querySelector('.feed-value > [tabindex]').focus()");
        await until(
          () => evaluate("!!document.querySelector('.value-tooltip')"),
          `exact quote at ${width}`,
        );
        assert.equal(
          await evaluate(`(() => {
          const rect = document.querySelector('.value-tooltip').getBoundingClientRect();
          return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
        })()`),
          true,
          `exact quote bounds at ${width}`,
        );
        if (width < 1024) {
          await evaluate(
            "document.querySelector('tbody tr [data-metric=circulating] .feed-value > [tabindex]').focus()",
          );
          await until(
            () =>
              evaluate(
                "document.activeElement.closest('[data-metric]')?.dataset.metric === 'circulating' && document.querySelector('[role=tooltip]')?.textContent.includes('BTC')",
              ),
            `horizontal keyboard exact quote at ${width}`,
          );
          assert.equal(
            await evaluate("document.querySelector('.table-scroll').scrollLeft > 0"),
            true,
          );
        }
        await keyPress('Escape');
      }
      if (route.startsWith('/assets/')) {
        await evaluate(
          "Object.defineProperty(navigator, 'clipboard', {configurable:true,value:{writeText:async () => {throw new Error('clipboard blocked')}}}); document.querySelector('.metric-copy').click()",
        );
        await until(
          () => evaluate("!!document.querySelector('.metric-copy-fallback input')"),
          `manual link at ${width}`,
        );
        assert.equal(
          await evaluate('document.documentElement.scrollWidth <= innerWidth'),
          true,
          `${route} manual link bounds at ${width}`,
        );
        if (route === '/assets/aave' && width === 390)
          await screenshot('aave-copy-fallback-390.png', false);
        await keyPress('Escape');
        await evaluate(
          "document.querySelector('.guide-explanation > summary').click(); document.querySelector('.guide-terms > summary').click()",
        );
        const readingDimensions = await evaluate(
          '({content:document.documentElement.scrollWidth,viewport:innerWidth})',
        );
        assert.ok(
          readingDimensions.content <= readingDimensions.viewport,
          `${route} expanded reading aids at ${width}: ${JSON.stringify(readingDimensions)}`,
        );
        assert.equal(
          await evaluate("document.querySelector('.guide-explanation > dl').children.length"),
          6,
        );
        if (route === '/assets/aave' && [390, 1440].includes(width)) {
          await evaluate("document.querySelector('.guide-terms').scrollIntoView({block:'center'})");
          await screenshot(`aave-terms-${width}.png`, false);
        }
        await evaluate("document.querySelector('.guide-explanation > summary').click()");
        await evaluate("document.querySelector('.asset-events > summary').click()");
        const expandedDimensions = await evaluate(
          '({content:document.documentElement.scrollWidth,viewport:innerWidth})',
        );
        assert.ok(
          expandedDimensions.content <= expandedDimensions.viewport,
          `${route} events at ${width}: ${JSON.stringify(expandedDimensions)}`,
        );
        await evaluate("document.querySelector('.asset-events > summary').click()");
        await evaluate("document.querySelector('.asset-ecosystem > summary').click()");
        const ecosystemDimensions = await evaluate(
          '({content:document.documentElement.scrollWidth,viewport:innerWidth})',
        );
        assert.ok(
          ecosystemDimensions.content <= ecosystemDimensions.viewport,
          `${route} ecosystem at ${width}: ${JSON.stringify(ecosystemDimensions)}`,
        );
        await evaluate("document.querySelector('.asset-ecosystem > summary').click()");
        await evaluate("document.querySelector('.asset-supply > summary').click()");
        await until(
          () =>
            evaluate(
              "document.querySelector('.supply-grid').getAttribute('aria-busy') === 'false'",
            ),
          `${route} supply at ${width}`,
        );
        const supplyDimensions = await evaluate(
          '({content:document.documentElement.scrollWidth,viewport:innerWidth})',
        );
        assert.ok(
          supplyDimensions.content <= supplyDimensions.viewport,
          `${route} supply at ${width}: ${JSON.stringify(supplyDimensions)}`,
        );
        if (route === '/assets/btc' && width === 390)
          await screenshot('btc-supply-mobile.png', false);
        await evaluate("document.querySelector('.asset-supply > summary').click()");
        assert.equal(
          await evaluate(`(() => {
          const a = document.querySelector('.guide-heading-row .asset-identity').getBoundingClientRect();
          const b = document.querySelector('.asset-back-link').getBoundingClientRect();
          return a.top < b.bottom && b.top < a.bottom;
        })()`),
          true,
          route + ' back link shares identity row',
        );
      }
      if (route === '/settings') {
        if (width === 390) await screenshot('settings-mobile.png');
        await evaluate("document.querySelector('.diagnostic-details > summary').click()");
        const expandedDimensions = await evaluate(
          '({content:document.documentElement.scrollWidth,viewport:innerWidth})',
        );
        assert.ok(
          expandedDimensions.content <= expandedDimensions.viewport,
          `diagnostics at ${width}`,
        );
        await evaluate("document.querySelector('.diagnostic-details > summary').click()");
      }
    }
  }
  assert.equal(
    requests
      .filter((r) => r.method === 'POST' && new URL(r.url).pathname === '/api/data/refresh')
      .every((r) => {
        const route = new URL(r.documentURL).pathname;
        return route.startsWith('/assets/') || route === '/overview' || route === '/settings';
      }),
    true,
    'automatic registration is limited to market startup and explicit supply expansion',
  );
  checks.push(
    'single settings entry, no legacy sections, nine pages including focused exact values and manual-copy fallbacks at five widths; static guides never register updates',
  );
  for (const width of [320, 390, 768, 1024, 1440]) {
    await cdp('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1100,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await navigate('/overview', '.market-changes');
    await until(
      () => evaluate("!document.querySelector('.refresh-button').disabled"),
      'responsive comparison startup',
    );
    if (width < 1080) {
      const sticky = await evaluate(`(() => {
        const scroller=document.querySelector('.feed-panel .table-scroll');
        const cell=scroller.querySelector('tbody tr td');
        const before=cell.getBoundingClientRect().left;
        scroller.scrollLeft=300;
        return {before, after:cell.getBoundingClientRect().left, offset:scroller.scrollLeft};
      })()`);
      assert.ok(
        sticky.offset > 0 && Math.abs(sticky.after - sticky.before) < 2,
        'asset identity stays visible at ' + width,
      );
      await evaluate("document.querySelector('.feed-panel .table-scroll').scrollLeft=0");
    }
    await evaluate("document.querySelector('.market-changes > summary').click()");
    assert.equal(
      await evaluate('document.documentElement.scrollWidth <= innerWidth+1'),
      true,
      'expanded viewed comparison at ' + width,
    );
    if (width === 390) {
      await evaluate("document.querySelector('.market-changes').scrollIntoView({block:'start'})");
      await screenshot('overview-changes-390.png', false);
    }
    await until(
      () => evaluate("document.querySelectorAll('.industry-list > li').length === 8"),
      'responsive news content',
    );
    assert.equal(
      await evaluate('document.documentElement.scrollWidth <= innerWidth+1'),
      true,
      'expanded event and news panels at ' + width,
    );
    if (width === 390) {
      await evaluate(
        "document.querySelector('.overview-observations').scrollIntoView({block:'start'})",
      );
      await screenshot('overview-observations-390.png', false);
      await evaluate(
        'document.querySelector(\'.observation-jump a[href="#research-news"]\').focus()',
      );
      await keyPress('Enter');
      assert.equal(await evaluate('location.hash'), '#research-news');
      assert.equal(await evaluate('document.activeElement.id'), 'research-news');
      await screenshot('overview-news-390.png', false);
    }
    await navigate('/settings', '.content-maintenance');
    await evaluate("document.querySelector('.content-maintenance > summary').click()");
    assert.equal(
      await evaluate('document.documentElement.scrollWidth <= innerWidth+1'),
      true,
      'expanded content queue at ' + width,
    );
    if (width === 390) {
      await evaluate(
        "document.querySelector('.content-maintenance').scrollIntoView({block:'start'})",
      );
      await screenshot('settings-maintenance-390.png', false);
    }
  }
  checks.push(
    'expanded visit comparison and content queue have no page overflow at 320, 390, 768, 1024 and 1440px',
  );
  const healthFixture = new Database(path.join(dataDir, 'northstar.sqlite'));
  const healthStamp = new Date().toISOString();
  const healthInsert = healthFixture.prepare(
    'INSERT INTO feed_observations (id,binding_id,value,observed_at,source_published_at,fetched_at,available_at,revision,response_sha256,adapter_version) VALUES (?,?,?,?,?,?,?,1,?,?)',
  );
  // This database was created in the isolated test directory; absent readings have no observation.
  healthFixture
    .prepare("DELETE FROM feed_observations WHERE binding_id LIKE '%:circulating:%'")
    .run();
  for (const binding of feedBindings.filter(
    (binding) => binding.source === 'coinmarketcap' && marketColumns.includes(binding.metric),
  )) {
    healthInsert.run(
      crypto.randomUUID(),
      binding.id,
      '1',
      healthStamp,
      healthStamp,
      healthStamp,
      healthStamp,
      'd'.repeat(64),
      'ui-coverage-fixture',
    );
  }
  healthFixture.close();
  await navigate('/settings', '.source-panel');
  await until(
    () =>
      evaluate("!document.querySelector('.diagnostic-health').innerText.includes('启动更新中')"),
    'settings startup settled',
  );
  assert.equal(
    await evaluate("document.querySelector('.diagnostic-health').innerText.includes('行情不完整')"),
    true,
  );
  assert.equal(
    await evaluate("document.querySelector('.diagnostic-health').innerText.includes('行情完整')"),
    false,
  );
  assert.equal(
    await evaluate("document.querySelector('.source-panel').innerText.includes('6 项缺失')"),
    true,
  );
  assert.equal(
    await evaluate(
      "document.querySelector('.diagnostic-summary').innerText.includes('自动更新已暂停')",
    ),
    true,
  );
  assert.equal(
    await evaluate(
      "/等待自动更新|计划于.+重试/.test(document.querySelector('.source-panel').innerText)",
    ),
    false,
  );
  const missingSupplyReport = await (await fetch(base + '/api/diagnostics')).json();
  assert.equal(missingSupplyReport.coverage.fresh, assets.length * marketColumns.length);
  assert.equal(missingSupplyReport.overview_coverage.missing, assets.length);
  await screenshot('settings-missing-supply.png', false);
  checks.push(
    'fresh core quotes with missing circulating supply: settings and exported overview coverage stay incomplete',
  );
  await navigate('/overview', '.refresh-button');
  await until(
    () => evaluate("!document.querySelector('.refresh-button').disabled"),
    'overview startup settled',
  );
  const beforeManual = requests.filter(
    (r) => r.method === 'POST' && new URL(r.url).pathname === '/api/data/refresh',
  ).length;
  await evaluate("document.querySelector('.refresh-button').click()");
  await until(
    () =>
      requests.filter((r) => r.method === 'POST' && new URL(r.url).pathname === '/api/data/refresh')
        .length > beforeManual,
    'icon refresh action',
  );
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
    run_id: run.id,
    checked_at: new Date().toISOString(),
    version,
    build_id: buildId,
    lock_sha256: lockHash,
    browser: path.basename(chrome),
    isolated_data: dataDir,
    worker_disabled: true,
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
await writeJsonAtomic(path.join(validationRoot, 'report.json'), {
  ...finalReport,
  artifacts: `runs/${run.id}`,
});
console.log(JSON.stringify({ ...finalReport, artifacts: output }, null, 2));
