import assert from 'node:assert/strict';

import { recentObservations } from '../../src/shared/recent-observations.ts';

export default async function news({
  base,
  checks,
  requests,
  pausedRequests,
  cdp,
  evaluate,
  screenshot,
  navigate,
  until,
}) {
  await navigate('/overview', '.overview-observations');
  await until(() => evaluate("!!document.querySelector('.industry-list')"), 'news loaded');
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
  for (const [asset, count] of [
    ['btc', 1],
    ['all', 8],
  ]) {
    await evaluate(
      "(()=>{const select=document.querySelector('select[aria-label=新闻标的]');select.value='" +
        asset +
        "';select.dispatchEvent(new Event('change',{bubbles:true}))})()",
    );
    await until(
      () => evaluate("document.querySelectorAll('.industry-list > li').length===" + count),
      'filter news by asset',
    );
  }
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
  assert.equal(
    await evaluate("!!document.querySelector('.curated-news')"),
    Boolean(observed.news.length),
  );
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
    'recent events and industry news are always visible, automatically read cached RSS, filter topics and publishers, paginate eight stories, retain cache on invalid API responses and verify applicable event and curated-news links or empty state',
  );
}
