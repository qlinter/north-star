import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import Database from 'better-sqlite3';
import { assets } from '../src/config/assets.ts';
import { metricGuides } from '../src/config/metric-guide.ts';
import { assetEvents } from '../src/config/asset-events.ts';
import { assetEcosystem } from '../src/config/asset-ecosystem.ts';
import { assetDevelopment } from '../src/config/asset-development.ts';
import { assetInfo } from '../src/config/asset-info.ts';
import { marketColumns } from '../src/shared/market-policy.ts';

const root = path.resolve(import.meta.dirname, '..');
const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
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
const requests = [];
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
  await until(async () => (await fetch(`${base}/assets/btc`)).ok, 'static guide ready');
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
    } else if (message.method === 'Network.requestWillBeSent')
      requests.push(message.params.request);
    else if (message.method === 'Runtime.exceptionThrown')
      errors.push(message.params.exceptionDetails.text);
    else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error')
      errors.push(message.params.entry.text);
  });
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Log.enable');
  await cdp('Network.enable');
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
  supplyFixture.close();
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
  await navigate('/overview', '.feed-panel');
  await until(
    () => evaluate("document.body.innerText.includes('12,345.68')"),
    'cached price fixture',
  );
  assert.equal(await evaluate("document.querySelectorAll('tbody tr').length"), assets.length);
  assert.equal(await evaluate("document.querySelectorAll('.primary-nav a').length"), 2);
  assert.equal(await evaluate("document.querySelectorAll('.header-actions a').length"), 1);
  assert.equal(await evaluate("document.body.innerText.includes('浏览标的')"), false);
  assert.equal(
    await evaluate("document.querySelector('.brand').innerText.includes('NorthStar')"),
    true,
  );
  assert.equal(
    await evaluate("document.querySelector('.brand-caption').innerText"),
    'Personal Crypto Research OS',
  );
  assert.equal(
    await evaluate("document.querySelector('footer').innerText.trim()"),
    `NorthStar v${version}`,
  );
  assert.equal(
    await evaluate(
      "document.querySelectorAll('.page-heading,.feed-panel .section-heading').length",
    ),
    0,
  );
  assert.equal(
    await evaluate("document.querySelector('thead th:last-child').innerText"),
    '来源 & 时间',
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
    await evaluate("document.querySelector('tbody tr td:last-child').innerText.includes('备用')"),
    false,
  );
  await until(
    () =>
      evaluate(
        "[...document.querySelectorAll('tbody .coin-image')].every(img => img.complete && img.naturalWidth > 0)",
      ),
    'quote asset icons',
  );
  assert.equal(await evaluate("!!document.querySelector('[role=tablist]')"), false);
  await evaluate("document.querySelector('.feed-value summary').click()");
  assert.equal(
    await evaluate("document.querySelector('.feed-value[open]').innerText.includes('12345.6789')"),
    true,
  );
  assert.equal(
    await evaluate("!!document.querySelector('thead th:last-child .refresh-button')"),
    true,
  );
  await screenshot('overview-desktop.png');
  checks.push('six quotes, icon refresh, exact cached value and source time, compact branding');
  const marketOrder =
    "[...document.querySelectorAll('tbody tr td:first-child a')].map(a => a.getAttribute('href').split('/').pop())";
  const directoryOrder =
    "[...document.querySelectorAll('.asset-card-link')].map(a => a.getAttribute('href').split('/').pop())";
  const defaultOrder = assets.map((asset) => asset.slug);
  const ethFirst = ['eth', 'btc', 'bnb', 'sol', 'hype', 'aave'];
  await evaluate(
    `localStorage.setItem('northstar.asset-order.v1', ${JSON.stringify(JSON.stringify(defaultOrder.filter((a) => a !== 'aave')))})`,
  );
  await navigate('/overview', '.feed-panel');
  await until(
    async () => JSON.stringify(await evaluate(marketOrder)) === JSON.stringify(defaultOrder),
    'old saved order appends AAVE',
  );
  async function keyPress(key) {
    const code = { ' ': 32, Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38, ArrowRight: 39 }[
      key
    ];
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
    if (shot) await screenshot(shot);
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
  }
  assert.equal(
    await evaluate("document.querySelectorAll('.asset-order-controls,.asset-drag-handle').length"),
    0,
  );
  await dragAsset('eth', 'btc', { cancel: true });
  assert.deepEqual(await evaluate(marketOrder), defaultOrder);
  await dragAsset('eth', 'btc', { outside: true });
  assert.deepEqual(await evaluate(marketOrder), defaultOrder);
  await dragAsset('eth', 'btc', { shot: 'overview-drag.png' });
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
  // Navigate via the user's entry point, then check each asset and legacy query strings.
  await evaluate('document.querySelector(\'tbody a[href="/assets/btc"]\').click()');
  await until(() => evaluate("!!document.querySelector('.guide-card')"), 'asset link');
  const afterGuideNavigation = requests.length;
  await delay(31000);
  assert.equal(
    requests.slice(afterGuideNavigation).filter((r) => new URL(r.url).pathname.startsWith('/api/'))
      .length,
    0,
    'SPA navigation must unsubscribe from quote polling',
  );
  checks.push('client navigation from quotes to guide stops API polling for 31 seconds');
  for (const { slug: asset } of assets) {
    const count = metricGuides[asset].length;
    const eventCount = assetEvents[asset].length;
    const ecosystem = assetEcosystem[asset];
    await navigate(`/assets/${asset}?view=long&chart=old-snapshot`, '.guide-card');
    assert.equal(await evaluate("document.querySelectorAll('.guide-card').length"), count);
    assert.equal(await evaluate("document.querySelectorAll('.guide-group').length"), 3);
    assert.equal(await evaluate("document.querySelectorAll('.asset-basics > div').length"), 4);
    assert.equal(
      await evaluate(
        "document.querySelectorAll('.asset-information > .asset-info-links a').length",
      ),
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
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.guide-explanation').open"), false);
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
        '计划中',
      );
      assert.equal(
        await evaluate(
          "document.querySelector('[data-event-id=alpenglow] .event-date').innerText.includes('日期待定')",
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
    assert.ok(ecosystem.length >= 2 && ecosystem.length <= 4);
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
  );
  checks.push(
    'six supply allocation descriptions and collapsed development lists: scoped official links, keyboard access and no development API requests',
  );
  checks.push(
    'six collapsed event tables with eleven records: dated official sources, keyboard expansion, uncertain dates stay pending, announcement dates stay distinct, no API requests',
  );
  checks.push(
    'six collapsed ecosystem lists with sixteen official entries: identity, purpose, category, no repeated basic links, keyboard expansion and link access, no API requests',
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
      "document.querySelectorAll('.page-heading,.metric-finder,.list-tools,.asset-card-bottom').length",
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
  await navigate('/assets/btc', '.guide-card');
  const beforeSupplyRead = requests.length;
  await evaluate("document.querySelector('.asset-supply > summary').click()");
  await until(
    () =>
      evaluate("document.querySelector('.asset-supply').innerText.includes('20,999,999.12345678')"),
    'exact cached supply',
  );
  const supplyRequests = requests
    .slice(beforeSupplyRead)
    .filter((r) => new URL(r.url).pathname.startsWith('/api/'));
  assert.deepEqual(
    supplyRequests.map((r) => [new URL(r.url).pathname, r.method]),
    [['/api/assets/btc/supply', 'GET']],
  );
  assert.equal(await evaluate("document.querySelectorAll('.supply-time span[title]').length"), 4);
  assert.equal(
    await evaluate("document.querySelector('.supply-source a').href"),
    'https://coinmarketcap.com/currencies/bitcoin/',
  );
  assert.equal(
    await evaluate("document.querySelector('.asset-supply').innerText.includes('21,000,000 BTC')"),
    true,
  );
  await evaluate(
    "window.originalSupplyFetch = window.fetch; window.fetch = (url, options) => String(url).includes('/api/assets/btc/supply') ? Promise.resolve(new Response('{}', {status:200,headers:{'Content-Type':'application/json'}})) : window.originalSupplyFetch(url, options); document.querySelector('.supply-toolbar button').click()",
  );
  await until(
    () => evaluate("document.querySelector('.supply-message').innerText.includes('读取失败')"),
    'supply failure preserves cache',
  );
  assert.equal(
    await evaluate(
      "document.querySelector('.asset-supply').innerText.includes('20,999,999.12345678')",
    ),
    true,
  );
  await evaluate(
    "window.fetch = window.originalSupplyFetch; document.querySelector('.supply-toolbar button').click()",
  );
  await until(
    () =>
      evaluate(
        "!document.querySelector('.supply-toolbar button').disabled && !document.querySelector('.supply-message').innerText",
      ),
    'supply recovery',
  );
  const supplyShot = await cdp('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: false,
  });
  await writeFile(
    path.join(output, 'btc-supply-desktop.png'),
    Buffer.from(supplyShot.data, 'base64'),
  );
  checks.push(
    'six asset profiles, cold read without database creation, explicit read-only supply GET, exact decimals and timestamps, failure retains cache and retry recovers',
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
  diagnosticFixture.close();
  await navigate('/settings', '.settings-values');
  await until(
    () => evaluate("document.querySelector('.diagnostic-history')?.innerText.includes('失败 1')"),
    'diagnostic history',
  );
  assert.equal(
    await evaluate("document.querySelector('.source-panel').innerText.includes('来源限流')"),
    true,
  );
  assert.equal(
    await evaluate("document.querySelector('.source-panel').innerText.includes('最近取得数据')"),
    true,
  );
  assert.equal(
    await evaluate("document.querySelector('.source-panel').innerText.includes('备用待命')"),
    true,
  );
  assert.equal(
    await evaluate("document.querySelector('.source-panel').innerText.includes('SECRET_FIXTURE')"),
    false,
  );
  await evaluate("document.querySelector('.diagnostic-history summary').click()");
  assert.equal(
    await evaluate("document.querySelectorAll('.diagnostic-history tbody tr').length"),
    2,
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
  assert.equal(exported.history.counts.failed, 1);
  assert.equal(exportedText.includes('SECRET_FIXTURE'), false);
  assert.equal(exportedText.includes('csrf'), false);
  assert.equal(exportedText.includes(dataDir), false);
  checks.push(
    'desktop diagnostics: cache/worker state, rate limit reason, success time, history and actual sanitized JSON download',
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
    true,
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
        route === '/settings'
          ? '.settings-values'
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
      if (route.startsWith('/assets/')) {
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
        assert.equal(
          await evaluate(`(() => {
          const a = document.querySelector('.guide-heading-row .asset-identity').getBoundingClientRect();
          const b = document.querySelector('.breadcrumb').getBoundingClientRect();
          return a.top < b.bottom && b.top < a.bottom;
        })()`),
          true,
          route + ' back link shares identity row',
        );
      }
      if (route === '/settings' && width === 390) await screenshot('settings-mobile.png');
    }
  }
  assert.equal(
    requests.filter((r) => r.method === 'POST' && new URL(r.url).pathname === '/api/data/refresh')
      .length,
    0,
    'navigation and polling must not write refresh requests',
  );
  checks.push(
    'single settings entry, no legacy sections, eight pages at five widths, no automatic refresh POST',
  );
  await navigate('/overview', '.refresh-button');
  await evaluate("document.querySelector('.refresh-button').click()");
  await until(
    () =>
      requests.some((r) => r.method === 'POST' && new URL(r.url).pathname === '/api/data/refresh'),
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
