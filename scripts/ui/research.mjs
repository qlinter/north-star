import assert from 'node:assert/strict';

export default async function research({
  checks,
  navigate,
  evaluate,
  until,
  requests,
  keyPress,
  screenshot,
}) {
  const click = (selector) =>
    evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  const waitFor = (expression, label) => until(() => evaluate(expression), label);
  await navigate('/assets', '.asset-card');
  const start = requests.length;
  await waitFor(
    "document.querySelector('.directory-prices strong').textContent.startsWith('$')",
    'read-only cached prices',
  );
  for (const slug of ['eth', 'sol']) await click('[data-order-id="' + slug + '"] input');
  await click('.segmented button:last-child');
  await waitFor(
    "document.querySelectorAll('.directory-list input:checked').length===2",
    'list shares comparison selection',
  );
  await click('a.compare-link');
  await waitFor(
    "location.pathname==='/topics' && document.querySelectorAll('.topic-group').length===2",
    'two selected assets',
  );
  assert.deepEqual(
    await evaluate("[...document.querySelectorAll('.topic-group strong')].map(e=>e.textContent)"),
    ['ETH', 'SOL'],
  );
  assert.equal(await evaluate("document.querySelectorAll('.topic-metric').length"), 4);
  assert.ok(
    await evaluate(
      "[...document.querySelectorAll('.topic-metric .topic-source>a')].every(a=>a.nextElementSibling?.querySelector('time')&&a.target==='_blank'&&a.rel.includes('noopener'))",
    ),
  );
  assert.ok(
    await evaluate("document.querySelectorAll('.topic-metric .source-review time').length>=4"),
  );
  await screenshot('topics.png', false);
  const type = (selector, text) =>
    evaluate(
      `(()=>{const input=document.querySelector('${selector}');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'${text}');input.dispatchEvent(new Event('input',{bubbles:true}))})()`,
    );
  await type('.research-filter input', 'TVL');
  await waitFor(
    "document.querySelectorAll('.topic-metric').length===3",
    'linked glossary terms included',
  );
  await type('.research-filter input', '锁仓规模');
  await waitFor(
    "document.querySelectorAll('.topic-metric').length===2",
    'filter both chains by metric',
  );
  await click('.topic-metric h3 a');
  await waitFor(
    "location.hash==='#metric-tvl'&&!!document.querySelector('.reading-actions')",
    'topic opens exact metric',
  );
  await waitFor(
    "document.querySelector('.reading-progress details').open",
    'desktop reading index',
  );
  assert.ok(
    await evaluate(
      "document.querySelector('.reading-progress').getBoundingClientRect().right<document.querySelector('.guide-content').getBoundingClientRect().left",
    ),
  );
  await click('#metric-tvl .reading-actions button');
  await waitFor(
    "document.querySelector('#metric-tvl .reading-actions button').ariaPressed==='true'",
    'follow from detail',
  );
  await navigate('/topics?view=followed', '.topic-grid');
  await waitFor(
    '!!document.querySelector(\'a[href="/assets/eth#metric-tvl"]\')',
    'followed topic persisted',
  );
  assert.equal(
    requests
      .slice(start)
      .filter((r) => r.method === 'POST' && new URL(r.url).pathname === '/api/data/refresh').length,
    0,
  );
  checks.push('cached asset list and cards, comparison, shared topics, search and reading state');
  await click('.theme-toggle');
  await click('.theme-toggle');
  await click('.rail-toggle');
  await navigate('/topics', '.topic-grid');
  assert.equal(await evaluate('getComputedStyle(document.documentElement).colorScheme'), 'dark');
  assert.equal(await evaluate('document.documentElement.dataset.rail'), 'small');
  await click('.theme-toggle');
  await click('.rail-toggle');
  await evaluate("window.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true}))");
  await waitFor("!!document.querySelector('.quick-search[open]')", 'search shortcut');
  await type('.quick-search input', 'MVRV');
  await waitFor(
    "document.querySelector('.search-results a')?.hash==='#metric-mvrv'",
    'metric search result',
  );
  await keyPress('Enter');
  await waitFor(
    "location.pathname==='/assets/btc'&&location.hash==='#metric-mvrv'&&!document.querySelector('dialog').open",
    'keyboard opens metric',
  );
  checks.push('persistent theme, collapsed navigation, keyboard search and direct links');
  await navigate('/overview', '.summary-grid');
  await waitFor(
    "document.querySelector('.summary-grid').innerText.includes('续读 ETH')",
    'continue from overview',
  );
  await waitFor(
    "JSON.parse(localStorage.getItem('northstar.content-visit.v1'))?.news?.length>0",
    'news baseline',
  );
  await evaluate(
    `(()=>{const key='northstar.content-visit.v1',s=JSON.parse(localStorage.getItem(key));s.news.shift();s.reviews['/assets/eth#metric-tvl']='previous';const keys=Object.keys(s.events);s.events[keys[0]]='previous';delete s.events[keys[1]];delete s.events[keys[2]];localStorage.setItem(key,JSON.stringify(s))})()`,
  );
  await navigate('/overview', '.visit-digest');
  await waitFor(
    "['新增新闻 1 条','新增事件 2 项','事件变更 1 项','关注来源复核 1 项'].every(s=>document.querySelector('.visit-digest').innerText.includes(s))",
    'changed content summary',
  );
  assert.deepEqual(
    await evaluate(
      "[...document.querySelectorAll('.digest-list')].map(d=>{d.open=true;return d.querySelectorAll('a[href^=\"/assets/\"]').length})",
    ),
    [2, 1, 1],
  );
  await screenshot('event-digest.png', false);
  await click('.visit-digest button');
  await waitFor(
    "document.querySelector('.market-changes').open",
    'summary opens comparison details',
  );
  checks.push('summary, resume reading, content changes and drill down');
}
