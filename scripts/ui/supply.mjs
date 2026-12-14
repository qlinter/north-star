import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import Database from 'better-sqlite3';

export default async function supply({
  dataDir,
  checks,
  requests,
  evaluate,
  screenshot,
  navigate,
  until,
}) {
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
}
