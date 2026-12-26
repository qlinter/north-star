import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { withFixture } from '../lib/ui-fixtures.mjs';
import { assets } from '../../src/config/assets.ts';
import { readSourceInventory } from '../../src/server/source-inventory.ts';
import { sourceMaintenanceReport } from '../../src/shared/source-maintenance.ts';
import { marketColumns, overviewColumns } from '../../src/shared/market-policy.ts';

export default async function settings({
  fullRun,
  root,
  output,
  version,
  dataDir,
  checks,
  requests,
  cdp,
  evaluate,
  screenshot,
  navigate,
  until,
  keyPress,
  stamp,
}) {
  withFixture(dataDir, (diagnosticFixture) => {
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
  });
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
  const { sources, followups } = await readSourceInventory(root, maintenanceDate);
  const expectedMaintenance = sourceMaintenanceReport(
    sources,
    null,
    followups,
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
  const selector = expectedItems.some((task) => task.uses.some((use) => use.category === 'metric'))
    ? '.maintenance-context a[href*=metric-]'
    : '.maintenance-context a';
  const jump = await evaluate(`document.querySelector('${selector}')?.getAttribute('href')`);
  await evaluate("document.querySelector('.content-maintenance').scrollIntoView({block:'start'})");
  await screenshot('settings-maintenance-desktop.png', false);
  if (expectedItems.length) {
    assert.ok(jump, 'maintenance tasks link back to their reading context');
    await evaluate(`document.querySelector('${selector}').click()`);
    await until(
      () => evaluate('location.pathname+location.hash === ' + JSON.stringify(jump)),
      'maintenance context jump',
    );
  }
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
      "/连续失败轮次|最近心跳|最近尝试|导出诊断/.test(document.querySelector('.source-panel').innerText)",
    ),
    false,
  );
  assert.ok(
    await evaluate(
      "[...document.querySelectorAll('.source-card')].every(card=>card.innerText.includes('近 7 天')&&card.innerText.includes('有效报价'))",
    ),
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
  if (fullRun)
    assert.ok(
      await evaluate(
        "document.querySelector('.storage-panel').innerText.includes('尚未备份 3 个笔记版本')",
      ),
    );
  await evaluate("document.querySelector('.storage-panel button').click()");
  await until(
    () =>
      evaluate(
        "document.querySelector('.storage-panel').innerText.includes('创建时完整性和外键检查通过')",
      ),
    'storage backup',
  );
  assert.equal(
    await evaluate("document.querySelector('.storage-panel').innerText.includes('尚未备份')"),
    false,
  );
  await promisify(execFile)(
    process.execPath,
    [
      '--conditions=react-server',
      'tests/fixtures/ui-restore.mjs',
      dataDir,
      fullRun ? 'with-journal' : 'without-journal',
    ],
    { cwd: root, windowsHide: true, timeout: 60000 },
  );
  checks.push(
    fullRun
      ? 'settings backup restores three journal revisions, identical snapshots and fixed observations in isolation'
      : 'settings backup restores a readable cache and explicitly reports empty note history',
  );
}
