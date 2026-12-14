import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

export default async function order({
  base,
  checks,
  requests,
  pausedRequests,
  cancelledRequests,
  cdp,
  evaluate,
  navigate,
  until,
  keyPress,
  dragAsset,
  marketOrder,
  directoryOrder,
  defaultOrder,
}) {
  await navigate('/overview', '.feed-panel');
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
  await evaluate("document.querySelectorAll('.quote-sort')[1].click()");
  await until(
    () => evaluate("!!document.querySelector('th[aria-sort=descending]')"),
    'descending quotes',
  );
  await evaluate("document.querySelectorAll('.quote-sort')[1].click()");
  await until(
    () => evaluate("!!document.querySelector('th[aria-sort=ascending]')"),
    'ascending quotes',
  );
  await evaluate("document.querySelector('.quote-actions button').click()");
  await until(
    () => evaluate("!document.querySelector('th[aria-sort=ascending]')"),
    'custom order restored',
  );
  assert.deepEqual(await evaluate(marketOrder), defaultOrder);
  await evaluate("document.querySelector('.quote-actions button[aria-pressed]').click()");
  await until(() => evaluate("!!document.querySelector('.compact-quotes')"), 'compact rows');
  checks.push('temporary column sorting, compact density, restored drag order');
  await evaluate(
    `localStorage.setItem('northstar.asset-order.v1', ${JSON.stringify(JSON.stringify(defaultOrder.filter((a) => a !== 'aave')))})`,
  );
  await navigate('/overview', '.feed-panel');
  await until(
    async () => JSON.stringify(await evaluate(marketOrder)) === JSON.stringify(defaultOrder),
    'old saved order appends AAVE',
  );
  assert.equal(
    await evaluate("document.querySelectorAll('.asset-order-controls,.asset-drag-handle').length"),
    0,
  );
  // The quote rows move when the visit baseline and startup gaps appear after hydration.
  await until(
    () =>
      evaluate(
        "!!document.querySelector('.refresh-button:enabled') && /首次查看|上次查看/.test(document.querySelector('.market-visit-baseline')?.textContent ?? '')",
      ),
    'startup and visit labels visible before measuring drag coordinates',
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
}
