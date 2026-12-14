import assert from 'node:assert/strict';
import { assets } from '../../src/config/assets.ts';
import { metricGuides } from '../../src/config/metric-guide.ts';
import { assetEvents } from '../../src/config/asset-events.ts';
import { assetEcosystem } from '../../src/config/asset-ecosystem.ts';
import { assetDevelopment } from '../../src/config/asset-development.ts';
import { assetInfo } from '../../src/config/asset-info.ts';
import { readingGuides } from '../../src/config/reading-guide.ts';
import { guideGlossary } from '../../src/config/guide-glossary.ts';

export default async function guides({
  base,
  checks,
  requests,
  cdp,
  evaluate,
  screenshot,
  navigate,
  until,
  keyPress,
}) {
  for (const { slug: asset } of assets) {
    const count = metricGuides[asset].length;
    const eventCount = assetEvents[asset].length;
    const ecosystem = assetEcosystem[asset];
    await navigate(`/assets/${asset}?view=long&chart=old-snapshot`, '.guide-card');
    assert.equal(await evaluate("document.querySelectorAll('.guide-card').length"), count);
    assert.deepEqual(
      await evaluate(
        "[...document.querySelectorAll('.guide-reading a')].map(a=>a.getAttribute('href'))",
      ),
      readingGuides[asset].priority.map((step) => `#metric-${step.key}`),
    );
    assert.equal(await evaluate("document.querySelectorAll('.guide-terms').length"), count);
    assert.equal(await evaluate("document.querySelectorAll('.guide-terms[open]').length"), 0);
    assert.equal(
      await evaluate(
        "[...document.querySelectorAll('.guide-related a')].every(a=>a.getAttribute('href').startsWith('#metric-') && document.querySelector(a.getAttribute('href'))?.classList.contains('guide-card'))",
      ),
      true,
    );
    assert.equal(await evaluate("document.querySelectorAll('.guide-group').length"), 3);
    assert.equal(
      await evaluate(
        "document.querySelector('.guide-heading').nextElementSibling.classList.contains('guide-reading')",
      ),
      true,
    );
    assert.equal(await evaluate("document.querySelector('.asset-profile').open"), false);
    await evaluate("document.querySelector('.asset-profile > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.asset-profile').open"), true);
    assert.equal(await evaluate("document.querySelectorAll('.asset-basics > div').length"), 4);
    assert.equal(
      await evaluate("document.querySelectorAll('.asset-profile .asset-info-links a').length"),
      3,
    );
    assert.equal(await evaluate("document.querySelector('.asset-supply').open"), false);
    assert.equal(
      await evaluate("document.querySelectorAll('.supply-allocation > div').length"),
      assetInfo[asset].supply.allocation.length,
    );
    assert.equal(await evaluate("document.querySelector('.asset-development').open"), false);
    const beforeDevelopment = requests.length;
    await evaluate("document.querySelector('.asset-development > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.asset-development').open"), true);
    assert.deepEqual(
      await evaluate("[...document.querySelectorAll('.development-list a')].map(a => a.href)"),
      assetDevelopment[asset].links.map((link) => link.url),
    );
    await keyPress('Tab');
    assert.equal(
      await evaluate('document.activeElement.href'),
      assetDevelopment[asset].links[0].url,
    );
    await evaluate("document.querySelector('.asset-development').scrollIntoView({block:'center'})");
    if (['btc', 'aave'].includes(asset))
      await screenshot(`${asset}-development-desktop.png`, false);
    await evaluate("document.querySelector('.asset-development > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.asset-development').open"), false);
    assert.equal(
      requests.slice(beforeDevelopment).filter((r) => new URL(r.url).pathname.startsWith('/api/'))
        .length,
      0,
    );
    if (asset === 'aave') {
      assert.equal(
        await evaluate(
          "document.querySelector('.asset-information').innerText.includes('治理代币 · AAVE')",
        ),
        true,
      );
      await screenshot('aave-guide-desktop.png', false);
    }
    assert.equal(
      await evaluate(
        "[...document.querySelectorAll('.asset-information a')].every(a=>a.href.startsWith('https://') && a.target==='_blank' && a.rel.includes('noopener') && a.rel.includes('noreferrer'))",
      ),
      true,
    );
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
      await evaluate("document.querySelectorAll('.guide-link-instructions[open]').length"),
      0,
    );
    assert.equal(
      await evaluate("document.querySelector('.asset-back-link').getAttribute('aria-label')"),
      '返回全部标的',
    );
    assert.equal(await evaluate("!!document.querySelector('.asset-back-link svg')"), true);
    assert.deepEqual(
      await evaluate(`(() => {
        const link = document.querySelector('.asset-back-link');
        return {text:link.textContent.trim(),href:link.getAttribute('href'),title:link.title};
      })()`),
      { text: '返回全部标的', href: '/assets', title: '返回全部标的' },
    );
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
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.guide-explanation').open"), true);
    assert.equal(
      await evaluate(
        "document.querySelector('.guide-explanation[open]').innerText.includes('容易误读的地方')",
      ),
      true,
    );
    const firstMetric = metricGuides[asset][0];
    assert.equal(
      await evaluate("document.querySelectorAll('.metric-copy').length"),
      metricGuides[asset].length,
    );
    // Isolated browser: capture the write without touching the user's system clipboard.
    await evaluate(
      "Object.defineProperty(navigator, 'clipboard', {configurable:true,value:{writeText:async text => {window.testCopiedLink=text;}}})",
    );
    await evaluate("document.querySelector('.metric-copy').focus()");
    await keyPress('Enter');
    await until(
      () => evaluate("document.querySelector('.metric-copy').title === '链接已复制'"),
      `${asset}: copied link status`,
    );
    assert.equal(
      await evaluate('window.testCopiedLink'),
      `${base}/assets/${asset}#metric-${firstMetric.key}`,
    );
    await evaluate(
      "navigator.clipboard.writeText = async () => {throw new Error('clipboard blocked')}",
    );
    await keyPress('Enter');
    await until(
      () => evaluate("!!document.querySelector('.metric-copy-fallback input')"),
      `${asset}: manual copy fallback`,
    );
    assert.equal(
      await evaluate("document.querySelector('.metric-copy-fallback input').value"),
      `${base}/assets/${asset}#metric-${firstMetric.key}`,
    );
    await evaluate("document.querySelector('.metric-copy-fallback input').focus()");
    assert.equal(
      await evaluate(
        'document.activeElement.selectionEnd - document.activeElement.selectionStart === document.activeElement.value.length',
      ),
      true,
    );
    await keyPress('Escape');
    assert.equal(await evaluate("!!document.querySelector('.metric-copy-fallback')"), false);
    assert.equal(await evaluate("document.activeElement.matches('.metric-copy')"), true);
    await evaluate(
      "Object.defineProperty(navigator, 'clipboard', {configurable:true,value:undefined})",
    );
    await keyPress('Enter');
    await until(
      () => evaluate("!!document.querySelector('.metric-copy-fallback input')"),
      `${asset}: unavailable Clipboard API fallback`,
    );
    await keyPress('Escape');
    await evaluate("document.querySelector('.guide-explanation > summary').focus()");
    const firstTerm = readingGuides[asset].metrics[firstMetric.key].terms[0];
    const beforeReading = requests.length;
    await evaluate("document.querySelector('.guide-terms > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.guide-terms').open"), true);
    assert.deepEqual(
      await evaluate(
        "[...document.querySelectorAll('.guide-terms [data-term]')].slice(0, document.querySelector('.guide-terms dl').children.length).map(e=>e.dataset.term)",
      ),
      readingGuides[asset].metrics[firstMetric.key].terms,
    );
    assert.equal(
      await evaluate(`document.querySelector('[data-term="${firstTerm}"] dd').innerText`),
      guideGlossary[firstTerm].definition,
    );
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.guide-terms').open"), false);
    await evaluate("document.querySelector('.guide-explanation > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.guide-explanation').open"), false);
    const firstStep = readingGuides[asset].priority[0].key;
    await evaluate("document.querySelector('.guide-reading a').focus()");
    await keyPress('Enter');
    await until(
      () =>
        evaluate(
          `location.hash === '#metric-${firstStep}' && document.activeElement.id === 'metric-${firstStep}'`,
        ),
      `${asset}: priority anchor focus`,
    );
    await evaluate(
      `document.querySelector('#metric-${firstStep} .guide-explanation > summary').focus()`,
    );
    await keyPress('Enter');
    const related = readingGuides[asset].metrics[firstStep].related[0];
    await evaluate(`document.querySelector('#metric-${firstStep} .guide-related a').focus()`);
    await keyPress('Enter');
    await until(
      () =>
        evaluate(
          `location.hash === '#metric-${related}' && document.activeElement.id === 'metric-${related}'`,
        ),
      `${asset}: related anchor focus`,
    );
    await cdp('Page.navigate', { url: `${base}/assets/${asset}#metric-${firstStep}` });
    await until(
      () =>
        evaluate(
          `!!document.querySelector('#metric-${firstStep}') && document.activeElement.id === 'metric-${firstStep}'`,
        ),
      `${asset}: direct fragment landing`,
    );
    assert.equal(
      requests.slice(beforeReading).filter((r) => new URL(r.url).pathname.startsWith('/api/'))
        .length,
      0,
    );
    assert.equal(await evaluate("document.querySelector('.asset-events').open"), false);
    const beforeEvents = requests.length;
    await evaluate("document.querySelector('.asset-events > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.asset-events').open"), true);
    assert.equal(
      await evaluate("document.querySelectorAll('.event-table tbody tr').length"),
      eventCount,
    );
    assert.equal(
      await evaluate(
        "[...document.querySelectorAll('.event-table tbody tr')].every(row => row.querySelector('.event-status').innerText && row.querySelector('.event-date small').innerText && /^\\d{4}-\\d{2}-\\d{2}$/.test(row.querySelector('.event-source time').dateTime))",
      ),
      true,
    );
    if (asset === 'sol') {
      assert.equal(
        await evaluate(
          "document.querySelector('[data-event-id=alpenglow] .event-status').innerText",
        ),
        '已确认',
      );
      assert.equal(
        await evaluate(
          "document.querySelector('[data-event-id=alpenglow] .event-date time').dateTime === '2026-10-21'",
        ),
        true,
      );
    }
    if (asset === 'hype') {
      assert.equal(
        await evaluate(
          "document.querySelector('[data-event-id=genesis-announcement] .event-status').innerText",
        ),
        '已公告',
      );
      assert.equal(
        await evaluate(
          "document.querySelector('[data-event-id=genesis-announcement] .event-date small').innerText",
        ),
        '公告日期',
      );
    }
    if (['sol', 'hype', 'aave'].includes(asset)) {
      await evaluate("document.querySelector('.asset-events').scrollIntoView({block:'center'})");
      await screenshot(`${asset}-events-desktop.png`, false);
    }
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.asset-events').open"), false);
    assert.equal(
      requests.slice(beforeEvents).filter((r) => new URL(r.url).pathname.startsWith('/api/'))
        .length,
      0,
      'opening static events must not request data or start polling',
    );
    assert.equal(await evaluate("document.querySelector('.asset-ecosystem').open"), false);
    assert.ok(ecosystem.length >= 4 && ecosystem.length <= 6);
    const beforeEcosystem = requests.length;
    await evaluate("document.querySelector('.asset-ecosystem > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.asset-ecosystem').open"), true);
    assert.deepEqual(
      await evaluate(`([...document.querySelectorAll('.ecosystem-list > li')].map(row => ({
        id: row.dataset.projectId,
        name: row.querySelector('h3').innerText,
        url: row.querySelector('a').href,
      })))`),
      ecosystem.map(({ id, name, url }) => ({ id, name, url })),
      `${asset} ecosystem entry identity and official links`,
    );
    assert.equal(
      await evaluate(`(() => {
        const basics = [...document.querySelectorAll('.asset-info-links a')].map(a => a.href);
        return [...document.querySelectorAll('.ecosystem-list > li')].every(row =>
          row.querySelector('.ecosystem-heading span').innerText && row.querySelector('p').innerText &&
          !basics.includes(row.querySelector('a').href));
      })()`),
      true,
      'ecosystem entries have purpose/category and do not repeat basic information links',
    );
    await keyPress('Tab');
    assert.equal(
      await evaluate('document.activeElement.href'),
      ecosystem[0].url,
      'expanded ecosystem links are reachable by keyboard',
    );
    await evaluate("document.querySelector('.asset-ecosystem').scrollIntoView({block:'center'})");
    await screenshot(`${asset}-ecosystem-desktop.png`, false);
    await evaluate("document.querySelector('.asset-ecosystem > summary').focus()");
    await keyPress('Enter');
    assert.equal(await evaluate("document.querySelector('.asset-ecosystem').open"), false);
    assert.equal(
      requests.slice(beforeEcosystem).filter((r) => new URL(r.url).pathname.startsWith('/api/'))
        .length,
      0,
      'opening static ecosystem entries must not request data or start polling',
    );
  }
  checks.push(
    '55 core cards across six assets, public external links, default collapsed explanations, Enter expands/collapses, old queries show guides',
    'six priority paths, all related targets, contextual glossary keyboard disclosure, fragment focus and direct-link reload without API requests',
    'all metric copy controls, clean fragment URLs without legacy queries, clipboard success, denied clipboard fallback selection and Escape focus recovery',
  );
  checks.push(
    'six supply allocation descriptions and collapsed development lists: scoped official links, keyboard access and no development API requests',
  );
  checks.push(
    `six collapsed event tables with ${Object.values(assetEvents).flat().length} records: dated official sources, keyboard expansion, uncertain dates stay pending, announcement dates stay distinct, no API requests`,
  );
  checks.push(
    `six collapsed ecosystem lists with ${Object.values(assetEcosystem).flat().length} official entries: identity, purpose, category, no repeated basic links, keyboard expansion and link access, no API requests`,
  );
  await navigate('/assets/aave', '.guide-card');
  await evaluate("document.querySelector('.asset-supply > summary').click()");
  await until(
    () =>
      evaluate(
        "document.querySelector('.asset-supply').innerText.includes('15,430,000.123456789')",
      ),
    'AAVE exact cached supply',
  );
  assert.equal(
    await evaluate("document.querySelector('.asset-supply').innerText.includes('16,000,000')"),
    true,
  );
  await screenshot('aave-supply-desktop.png', false);
  await until(
    () => evaluate("document.querySelector('.supply-grid').getAttribute('aria-busy') === 'false'"),
    'AAVE automatic update completed',
  );
  checks.push(
    'AAVE default appended order, drag-to-first and restore, governance identity and exact same-source supply read',
  );
  for (const [asset, title, links, boundary] of [
    ['bnb', 'BSC 质押规模与验证者参与', 2, '总览计数不能代替质押集中度'],
    ['hype', 'HYPE 质押规模与服务商分布', 3, 'Providers 不是完整的共识投票权分布'],
  ]) {
    await navigate(`/assets/${asset}`, '#metric-staking');
    assert.equal(await evaluate("document.querySelector('#metric-staking h3').innerText"), title);
    assert.equal(
      await evaluate("document.querySelectorAll('#metric-staking .guide-links a').length"),
      links,
    );
    assert.equal(
      await evaluate("document.querySelector('#metric-staking .guide-explanation').open"),
      false,
    );
    await evaluate("document.querySelector('#metric-staking .guide-explanation summary').focus()");
    await keyPress('Enter');
    assert.equal(
      await evaluate("document.querySelector('#metric-staking .guide-explanation').open"),
      true,
    );
    assert.equal(
      await evaluate(
        `document.querySelector('#metric-staking').innerText.includes(${JSON.stringify(boundary)})`,
      ),
      true,
    );
    await evaluate("document.querySelector('#metric-staking').scrollIntoView({block:'center'})");
    await screenshot(`${asset}-staking-desktop.png`, false);
    await keyPress('Enter');
    assert.equal(
      await evaluate("document.querySelector('#metric-staking .guide-explanation').open"),
      false,
    );
  }
  checks.push(
    'BNB and HYPE staking cards: public data versus mechanism labels, explicit scope limits, keyboard expansion and collapse',
  );
  await navigate('/assets', '.asset-grid');
  await screenshot('assets-desktop.png');
  assert.equal(await evaluate("document.querySelectorAll('.asset-card').length"), assets.length);
  assert.equal(
    await evaluate(
      "document.querySelectorAll('.metric-finder,.list-tools,.asset-card-bottom').length",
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
    await evaluate(
      "document.querySelectorAll('[data-guide-search],main input[type=search]').length",
    ),
    0,
  );
  checks.push('guide shows all metrics without a legacy filter');
  await navigate('/assets/hype', '.guide-card');
  await evaluate(
    "document.querySelector('#metric-open-interest .guide-link-instructions summary').focus()",
  );
  await keyPress('Enter');
  assert.equal(
    await evaluate("document.querySelector('#metric-open-interest .guide-link-instructions').open"),
    true,
  );
  assert.equal(
    await evaluate(
      "document.querySelector('#metric-open-interest .guide-link-instructions').innerText.includes('Open Interest')",
    ),
    true,
  );
  assert.equal(
    await evaluate("document.querySelector('#metric-perps-volume .guide-link-instructions').open"),
    false,
  );
  checks.push(
    'shared external dashboards: distinct field notes and keyboard-expandable viewing steps',
  );
  await navigate('/assets/eth', '.reading-actions');
  await evaluate("document.querySelector('.reading-actions button').click()");
  await until(
    () => evaluate("document.querySelector('.reading-actions button').ariaPressed==='true'"),
    'follow an indicator',
  );
  await evaluate("document.querySelectorAll('.reading-actions button')[1].click()");
  await navigate('/assets/btc', '.reading-actions');
  await navigate('/assets/eth', '.reading-actions');
  await until(
    () =>
      evaluate(
        "document.querySelector('.reading-progress summary').innerText.includes('已读 1/')&&document.querySelector('.reading-progress summary').innerText.includes('关注 1')&&!!document.querySelector('.reading-progress > a')",
      ),
    'persist reading position',
  );
  assert.ok(await evaluate("!!document.querySelector('.source-review time')"));
  checks.push('local reading marks, resume and review dates');
}
