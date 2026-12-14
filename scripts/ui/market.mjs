import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import Database from 'better-sqlite3';
import { assets } from '../../src/config/assets.ts';
import { overviewColumns } from '../../src/shared/market-policy.ts';

export default async function market({
  base,
  version,
  dataDir,
  checks,
  requests,
  pausedRequests,
  cdp,
  evaluate,
  screenshot,
  navigate,
  until,
  keyPress,
}) {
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
    '6 / 6 报价有效',
    'real zero is counted as a fresh price',
  );
  const shortLived = new Date().toISOString();
  await deliverDashboard({
    ...completePoll,
    as_of: shortLived,
    values: completePoll.values.map((value) => ({
      ...value,
      source_published_at: shortLived,
      maxAgeSeconds: 1,
    })),
  });
  await until(
    () =>
      evaluate(
        "document.querySelector('.quote-summary time').dateTime===" + JSON.stringify(shortLived),
      ),
    'short-lived cache accepted',
  );
  await cdp('Fetch.enable', {
    patterns: [{ urlPattern: base + '/api/dashboard', requestStage: 'Request' }],
  });
  await evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await until(() => pausedRequests.length === 1, 'hold cache connection during expiry');
  await until(
    () => evaluate("document.querySelector('.market-coverage').innerText.startsWith('0 / 6')"),
    'prices expire without a server response',
  );
  await cdp('Fetch.continueRequest', { requestId: pausedRequests[0].requestId });
  pausedRequests.length = 0;
  await cdp('Fetch.disable');
  await until(
    () => evaluate("document.querySelector('.market-coverage').innerText.startsWith('1 / 6')"),
    'real cache replaces aged snapshot',
  );
  checks.push('stalled server cannot keep expired quotes current');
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
    '0 / 6 报价有效',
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
  assert.equal(await evaluate("document.querySelectorAll('.primary-nav a').length"), 3);
  assert.equal(await evaluate("document.querySelectorAll('.header-actions a').length"), 1);
  assert.equal(await evaluate("document.body.innerText.includes('浏览标的')"), false);
  assert.equal(
    await evaluate("document.querySelector('.brand').innerText.includes('NorthStar')"),
    true,
  );
  assert.equal(
    await evaluate('document.querySelector(\'.primary-nav a[href="/topics"]\').innerText'),
    '研究',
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
    await evaluate(
      "document.querySelector('.market-quotes-table thead th:last-child button').firstChild.textContent",
    ),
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
}
