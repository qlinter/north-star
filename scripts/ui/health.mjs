import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import Database from 'better-sqlite3';
import { assets } from '../../src/config/assets.ts';
import { feedBindings } from '../../src/config/feeds.ts';
import { marketColumns } from '../../src/shared/market-policy.ts';

export default async function health({
  base,
  dataDir,
  checks,
  requests,
  errors,
  evaluate,
  screenshot,
  navigate,
  until,
}) {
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
  const registrations = () =>
    requests.filter((r) => r.method === 'POST' && new URL(r.url).pathname === '/api/data/refresh')
      .length;
  const pausedBefore = registrations();
  await navigate('/assets/btc', '.asset-supply');
  await evaluate("document.querySelector('.asset-supply summary').click()");
  await until(
    () => evaluate("document.querySelector('.supply-message').innerText.includes('已暂停')"),
    'paused supply reads cache',
  );
  await navigate('/overview', '.refresh-button');
  await until(
    () => evaluate("!document.querySelector('.refresh-button').disabled"),
    'overview startup settled',
  );
  assert.equal(registrations(), pausedBefore);
  assert.ok(await evaluate("!document.querySelector('.feed-panel').innerText.includes('更新中…')"));
  const beforeManual = requests.filter(
    (r) => r.method === 'POST' && new URL(r.url).pathname === '/api/data/refresh',
  ).length;
  await evaluate("document.querySelector('.refresh-button').click()");
  await delay(400);
  assert.equal(
    requests.filter((r) => r.method === 'POST' && new URL(r.url).pathname === '/api/data/refresh')
      .length,
    beforeManual,
  );
  const payload = await (await fetch(base + '/api/dashboard')).json();
  assert.equal(payload.dashboard.worker_disabled, true);
  checks.push('paused overview registration skipped on startup and manual cache re-read');
  const refreshed = await fetch(base + '/api/data/refresh', {
    method: 'POST',
    headers: {
      origin: base,
      'content-type': 'application/json',
      'x-northstar-token': payload.token,
    },
    body: JSON.stringify({ request_id: crypto.randomUUID() }),
  });
  assert.equal(refreshed.status, 200);
  const paused = await refreshed.json();
  assert.equal(paused.paused, true);
  assert.equal(paused.created, false);
  assert.equal(registrations(), pausedBefore);
  checks.push('paused API rejects scheduling even with a valid local token');
  assert.deepEqual(errors, []);
}
