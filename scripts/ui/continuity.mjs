import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

// Work only with the disposable browser profile and test directory.
export default async function continuity({
  navigate,
  checks,
  evaluate,
  until,
  cdp,
  screenshot,
  output,
}) {
  const wait = (expr, why) => until(() => evaluate(expr), why);
  const click = (selector) =>
    evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()', true);
  await navigate('/topics?assets=eth', '.topic-grid');
  assert.equal(
    await evaluate(
      "document.querySelector('.section-bar a[href^=\"/research\"]').getAttribute('href')",
    ),
    '/research?asset=eth',
  );
  await navigate('/assets/eth', '.guide-card');
  await click('#metric-tvl .journal-entry');
  await wait(
    "document.querySelector('.journal-create select:enabled')?.value==='eth'&&document.querySelector('.journal-create').innerText.includes('手查线索')",
    'asset and manual source carried to journal',
  );
  await click('.journal-create button');
  await wait("!!document.querySelector('.journal-candidates input')", 'ETH candidates');
  await click('.journal-candidates input');
  await click('.journal-create > button.primary');
  await wait("!!document.querySelector('form textarea')", 'draft from a guide');
  const draft = await evaluate("JSON.parse(sessionStorage.getItem('northstar.research-draft.v1'))");
  assert.match(draft.evidence_gaps, /\/assets\/eth#metric-tvl/);
  assert.match(draft.evidence_gaps, /https:\/\//);
  assert.ok(draft.evidence_refs.every((ref) => ref.kind === 'observation'));
  assert.deepEqual(draft.asset_ids, ['asset:eth']);
  await screenshot('manual-context.png', false);
  checks.push(
    'guide and topic journal links keep the asset, manual references stay separate from observations',
  );
  // Hold the write itself until the overview has read the old due count.
  await evaluate(
    `(() => {
    const date = document.querySelector('input[type=date]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(date,'2025-01-02');
    date.dispatchEvent(new Event('input',{bubbles:true}));
    const original = window.fetch.bind(window);
    window.fetch = async (url, opts) => {
      if (String(url) === '/api/research/notes' && opts?.method === 'POST')
        await new Promise(resolve => { window.releaseWrite = resolve; });
      const response = await original(url, opts);
      if (String(url) === '/api/research/notes?summary=due')
        window.lastDue = (await response.clone().json()).due;
      return response;
    };
  })()`,
    true,
  );
  await click('form button[type=submit]');
  await wait("typeof window.releaseWrite==='function'", 'pending note submission');
  await click('.primary-nav a[href="/overview"]');
  await wait(
    "Number.isInteger(window.lastDue) && !!document.querySelector('a.session-notice')",
    'overview before note commit',
  );
  const before = await evaluate('window.lastDue');
  await evaluate('window.releaseWrite()');
  await wait(
    `document.querySelector('.review-link')?.innerText.includes('待复盘 ${before + 1} 篇') && !document.querySelector('a.session-notice')`,
    'overview count after late note commit',
  );
  checks.push(
    'a pending note committed after navigation refreshes the overview due count without a reload',
  );
  await navigate('/settings', '#preferences');
  await wait(
    "document.querySelector('p.session-notice')?.innerText.includes('3107')",
    'non-default port notice',
  );
  await click('#preferences summary');
  await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: output });
  await evaluate(
    "localStorage.setItem('northstar.theme','dark');localStorage.setItem('northstar.rail','small');localStorage.setItem('unrelated','never-export')",
  );
  await click('#preferences button');
  const filename = path.join(output, 'NorthStar-preferences.json');
  await until(
    async () => JSON.parse(await readFile(filename, 'utf8')).format === 'northstar-preferences-v1',
    'preferences download',
  );
  const { values } = JSON.parse(await readFile(filename, 'utf8'));
  assert.equal(values['northstar.theme'], 'dark');
  assert.ok(
    Object.keys(values).every((k) =>
      /^northstar\.(theme$|rail$|asset-order\.v1$|guide-progress\.v1\.)/.test(k),
    ),
  );
  await evaluate(
    "localStorage.setItem('northstar.theme','light');localStorage.removeItem('northstar.rail')",
  );
  const { root } = await cdp('DOM.getDocument');
  const { nodeId } = await cdp('DOM.querySelector', {
    nodeId: root.nodeId,
    selector: '#preferences input',
  });
  await cdp('DOM.setFileInputFiles', { nodeId, files: [filename] });
  await wait(
    "document.querySelectorAll('#preferences button').length===3",
    'choice before migration',
  );
  await screenshot('preferences.png', false);
  const previous = await evaluate('performance.timeOrigin');
  await click('#preferences .journal-actions:last-of-type button:first-child');
  await wait(
    'performance.timeOrigin!== ' + previous + "&&document.querySelector('#preferences')!==null",
    'import reload',
  );
  assert.deepEqual(
    await evaluate(
      "[localStorage.getItem('northstar.theme'),localStorage.getItem('northstar.rail')]",
    ),
    ['light', 'small'],
  );
  checks.push(
    'non-default port notice, file download, preference whitelist, preserve existing settings and restore missing values',
  );
}
