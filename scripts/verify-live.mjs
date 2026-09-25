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
  assert.equal(await evaluate("document.querySelectorAll('tbody tr').length"), 5);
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
  assert.equal(await evaluate("document.querySelector('footer').innerText.trim()"), 'NorthStar');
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
  checks.push('five quotes, icon refresh, exact cached value and source time, compact branding');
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
  for (const [asset, count] of [
    ['btc', 8],
    ['eth', 10],
    ['bnb', 8],
    ['sol', 8],
    ['hype', 9],
  ]) {
    await navigate(`/assets/${asset}?view=long&chart=old-snapshot`, '.guide-card');
    assert.equal(await evaluate("document.querySelectorAll('.guide-card').length"), count);
    assert.equal(await evaluate("document.querySelectorAll('.guide-group').length"), 3);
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
    '43 core cards across five assets, public external links, default collapsed explanations, Enter expands/collapses, old queries show guides',
  );
  await navigate('/assets', '.asset-grid');
  await screenshot('assets-desktop.png');
  assert.equal(await evaluate("document.querySelectorAll('.asset-card').length"), 5);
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
  await evaluate("document.querySelector('.guide-explanation summary').click()");
  await screenshot('btc-guide-desktop.png');
  await evaluate('document.querySelector(\'.guide-jump a[href="#group-3"]\').click()');
  await until(() => evaluate("location.hash === '#group-3'"), 'group navigation');
  assert.equal(
    await evaluate("document.querySelector('#group-3 h2').innerText"),
    '网络安全与矿工经济',
  );
  await navigate('/settings', '.settings-values');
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
    'single settings entry, no legacy sections, seven pages at five widths, no automatic refresh POST',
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
