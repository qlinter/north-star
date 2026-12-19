import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import Database from 'better-sqlite3';
import { feedBindings } from '../../src/config/feeds.ts';
import { marketMetrics } from '../../src/shared/market-policy.ts';

// Display fixtures only, in the disposable database owned by verify-live.
// Keep other scenarios' observations (including the journal's fixed record) intact.
function populate(dataDir) {
  const quotes = {
    btc: [94281.62, 0.0216, 0.0614, 19920000, 38460000000],
    eth: [3245.18, 0.0342, 0.0895, 120700000, 18410000000],
    bnb: [682.45, -0.0062, 0.0273, 145900000, 1640000000],
    sol: [175.63, 0.0586, 0.1152, 534800000, 4760000000],
    hype: [42.86, -0.0173, -0.0245, 328000000, 265400000],
    aave: [223.17, 0.0104, -0.0156, 15200000, 398400000],
  };
  const db = new Database(path.join(dataDir, 'northstar.sqlite'), { fileMustExist: true });
  try {
    const insert = db.prepare(
      'INSERT INTO feed_observations (id,binding_id,value,observed_at,source_published_at,fetched_at,available_at,revision,response_sha256,adapter_version) VALUES (?,?,?,?,?,?,?,1,?,?)',
    );
    db.transaction(() => {
      const end = Date.now();
      // The settings scenario simulates an HTTP 429. The samples below model
      // a subsequent successful quote batch, including its job state.
      const stamp = new Date(end).toISOString();
      const next = new Date(end + 300000).toISOString();
      const updated = db
        .prepare(
          "UPDATE feed_jobs SET state='succeeded',last_attempt=?,last_success=?,next_run=?,failures=0,error=NULL WHERE id='cmc-quotes'",
        )
        .run(stamp, stamp, next);
      assert.equal(updated.changes, 1);
      db.prepare("UPDATE feed_meta SET value=? WHERE key='source_after:coinmarketcap'").run(stamp);
      for (const { id, source, metric, asset } of feedBindings) {
        if (
          source !== 'coinmarketcap' ||
          !marketMetrics.includes(metric) ||
          !Object.hasOwn(quotes, asset)
        )
          continue;
        const [price, change24h, change7d, circulating, volume24h] = quotes[asset];
        const values = {
          price,
          change24h,
          change7d,
          marketCap: Math.round(price * circulating),
          circulating,
          volume24h,
          totalSupply: circulating,
        };
        for (let i = metric === 'price' ? 27 : 0; i >= 0; i--) {
          const t = new Date(end - i * 6 * 3600000).toISOString();
          const sample =
            i === 0
              ? values[metric]
              : (
                  price *
                  (1 -
                    (change7d * i) / 28 +
                    Math.sin(i * 0.75 + price) * 0.012 +
                    Math.sin(i * 2.1) * 0.008)
                ).toFixed(4);
          insert.run(
            crypto.randomUUID(),
            id,
            String(sample),
            t,
            t,
            t,
            t,
            'f'.repeat(64),
            'ui-appearance-fixture',
          );
        }
      }
    })();
  } finally {
    db.close();
  }
}

export default async function appearance({
  dataDir,
  output,
  checks,
  cdp,
  evaluate,
  navigate,
  until,
  keyPress,
  requests,
}) {
  populate(dataDir);
  const wait = (condition, label) => until(() => evaluate(condition), label);
  const click = (selector) =>
    evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  const viewport = (width, height) =>
    cdp('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
  const capture = async (name) => {
    await evaluate(
      'document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))',
    );
    const dimensions = await evaluate(
      '({page:document.documentElement.scrollWidth,screen:innerWidth})',
    );
    assert.ok(
      dimensions.page <= dimensions.screen,
      name + ' overflows ' + JSON.stringify(dimensions),
    );
    const { data } = await cdp('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 96,
      captureBeyondViewport: false,
    });
    await writeFile(path.join(output, 'sample-' + name + '.jpg'), Buffer.from(data, 'base64'));
  };
  const overview = async () => {
    await navigate('/overview', '.feed-panel');
    await wait(
      "!!document.querySelector('.market-coverage[data-complete=true]')&&document.querySelectorAll('.market-quotes-table [data-metric] .feed-value').length===36&&!document.querySelector('.refresh-button').disabled",
      'complete simulated quote table',
    );
    assert.equal(
      await evaluate("document.querySelectorAll('.market-quotes-table .feed-warning').length"),
      0,
      'fresh successful fixture should not inherit prior source warnings',
    );
  };
  const directory = async () => {
    await navigate('/assets', '.asset-grid');
    await wait("document.querySelectorAll('.asset-trend svg').length===6", 'six seven-day trends');
  };
  const before = requests.filter((r) => r.method === 'POST').length;
  await viewport(1440, 1000);
  await overview();
  await evaluate(
    "localStorage.setItem('northstar.theme','light');localStorage.setItem('northstar.rail','wide')",
  );
  await overview();
  assert.equal(await evaluate("document.querySelectorAll('.guide-shortcuts a').length"), 6);
  assert.ok(
    await evaluate(
      "document.querySelectorAll('.market-quotes-table .value-down').length>0&&document.querySelectorAll('.market-quotes-table .value-up').length>0",
    ),
  );
  await capture('overview');
  await click('.theme-toggle');
  await wait("document.documentElement.dataset.theme==='dark'", 'dark theme');
  await capture('overview-dark');
  await click('.rail-toggle');
  await wait("document.documentElement.dataset.rail==='small'", 'compact navigation');
  assert.equal(
    await evaluate(
      "document.querySelector('.site-header').scrollWidth<=document.querySelector('.site-header').clientWidth",
    ),
    true,
  );
  await capture('compact-nav');
  await click('.rail-toggle');
  await click('.theme-toggle');
  await wait("document.documentElement.dataset.theme==='system'", 'system theme');
  await click('.theme-toggle');
  await wait("document.documentElement.dataset.theme==='light'", 'light theme');
  checks.push(
    '36 populated cells display both directions in light and dark modes, six asset shortcuts and collapsible navigation',
  );
  await directory();
  await capture('assets');
  await click('.segmented button:last-child');
  await wait("!!document.querySelector('.directory-list')", 'directory table');
  await capture('list');
  await navigate('/topics?assets=eth,sol', '.topic-grid');
  await wait("document.querySelectorAll('.topic-group').length===2", 'topic comparison');
  await capture('topics');
  await navigate('/assets/btc', '.guide-card');
  await wait("document.querySelector('.reading-progress details').open", 'desktop guide index');
  assert.ok(
    await evaluate(
      '!!document.querySelector(\'.guide-shortcuts a[aria-current=page][href="/assets/btc"]\')',
    ),
  );
  await capture('guide');
  await click('.guide-link-instructions summary');
  await click('.guide-explanation summary');
  await evaluate(
    "document.querySelector('.guide-explanation').closest('.guide-card').scrollIntoView({block:'start'})",
  );
  await capture('reading');
  await click('.search-launch');
  await wait("document.querySelector('.quick-search').open", 'global search dialog');
  await capture('search');
  await keyPress('Escape');
  await navigate('/settings', '.source-panel');
  await wait("document.querySelector('.coverage-meter')?.value===36", 'coverage meter');
  assert.equal(await evaluate("document.querySelectorAll('.storage-sizes dd').length"), 3);
  await capture('settings');
  checks.push(
    'six seven-day price trends, card and list views, guide selection, expanded explanations, global search and storage coverage',
  );
  for (const width of [320, 390, 768, 1024]) {
    await viewport(width, width < 600 ? 844 : 950);
    await overview();

    assert.ok(
      await evaluate(`(() => {
      const right=document.querySelector('.feed-panel .table-scroll').getBoundingClientRect().right;
      return [...document.querySelectorAll('.market-quotes-table [data-metric=change24h] .feed-value')].every(node=>node.getBoundingClientRect().right <= right-3);
    })()`),
      'unclipped price and daily move at ' + width,
    );
    if (width >= 1024)
      assert.ok(
        await evaluate(
          "document.querySelector('.feed-panel .table-scroll').scrollWidth<=document.querySelector('.feed-panel .table-scroll').clientWidth+1",
        ),
        'all quote columns on desktop',
      );
    await capture('overview-' + width);
    await directory();

    assert.ok(
      await evaluate(`(() => {
       const {top,height}=document.querySelector('.directory-actions .segmented').getBoundingClientRect();
       const button=document.querySelector('.compare-link').getBoundingClientRect();
       return Math.abs(top+height/2-button.top-button.height/2)<2;
    })()`),
      'aligned directory controls at ' + width,
    );
    await capture('assets-' + width);
    await navigate('/topics?assets=eth,sol', '.topic-grid');
    await capture('topics-' + width);
    await navigate('/assets/btc', '.guide-card');
    await capture('guide-' + width);
    await navigate('/research', '.journal-workspace');
    await capture('journal-' + width);
  }
  assert.equal(requests.filter((r) => r.method === 'POST').length, before);
  checks.push(
    'complete quote views at 320, 390, 768 and 1024 CSS pixels without page overflow or paused collection requests',
  );
}
