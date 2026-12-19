import assert from 'node:assert/strict';

export default async function responsive({
  checks,
  requests,
  cdp,
  evaluate,
  screenshot,
  navigate,
  until,
  keyPress,
}) {
  await navigate('/settings', '.source-panel');
  assert.equal(await evaluate("document.querySelectorAll('.source-card').length"), 2);
  assert.equal(
    await evaluate(
      'document.querySelectorAll(\'main a[href^="/settings/"],main a[href="/data-health"],main a[href="/tracking"],main a[href="/research"]\').length',
    ),
    0,
  );
  assert.equal(
    await evaluate("!!document.querySelector('.source-panel > .section-heading .refresh-button')"),
    false,
  );
  await screenshot('settings-desktop.png');
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: false,
  });
  for (const route of ['/overview', '/assets/btc', '/assets/eth', '/assets/hype']) {
    await navigate(route, route === '/overview' ? '.feed-panel' : '.guide-card');
    if (route !== '/overview')
      await evaluate("document.querySelector('.guide-explanation summary').click()");
    const dimensions = await evaluate(
      '({content:document.documentElement.scrollWidth,viewport:innerWidth})',
    );
    assert.ok(dimensions.content <= dimensions.viewport, route + JSON.stringify(dimensions));
  }
  await screenshot('hype-guide-mobile.png');
  checks.push('group anchors, 390px overview and expanded BTC/ETH/HYPE with no page overflow');
  for (const width of [320, 390, 768, 1024, 1440]) {
    await cdp('Emulation.setDeviceMetricsOverride', {
      width,
      height: 950,
      deviceScaleFactor: 1,
      mobile: false,
    });
    for (const route of [
      '/overview',
      '/settings',
      '/assets',
      '/topics',
      '/research',
      '/assets/btc',
      '/assets/eth',
      '/assets/bnb',
      '/assets/sol',
      '/assets/hype',
      '/assets/aave',
    ]) {
      await navigate(
        route,
        route === '/overview'
          ? '.feed-panel'
          : route === '/settings'
            ? '.source-panel'
            : route === '/assets'
              ? '.asset-grid'
              : route === '/topics'
                ? '.topic-grid'
                : route === '/research'
                  ? '.journal-workspace'
                  : '.guide-card',
      );
      const dimensions = await evaluate(
        '({content:document.documentElement.scrollWidth,viewport:innerWidth})',
      );
      assert.ok(
        dimensions.content <= dimensions.viewport,
        `${route} at ${width}: ${JSON.stringify(dimensions)}`,
      );

      if (route === '/assets') {
        assert.ok(
          await evaluate(`(() => {
            const rows = new Map();
            for (const card of document.querySelectorAll('.asset-card')) {
              const top = card.getBoundingClientRect().top;
              const progress = card.querySelector('progress').getBoundingClientRect().top;
              if (rows.has(top) && Math.abs(progress - rows.get(top)) > 1) return false;
              rows.set(top, progress);
            }
            return rows.size > 0;
          })()`),
          'aligned reading progress at ' + width,
        );
      }
      if (route === '/overview') {
        if (width <= 640) {
          assert.ok(
            await evaluate(`(() => {
              const nav = document.querySelector('.site-header').getBoundingClientRect();
              const heading = document.querySelector('.overview-heading').getBoundingClientRect();
              const title = document.querySelector('.overview-heading h1').getBoundingClientRect();
              const button = document.querySelector('.overview-heading .refresh-button').getBoundingClientRect();
              return button.width > 0 && button.height > 0 && button.top >= nav.bottom &&
                button.top >= heading.top && button.bottom <= heading.bottom + 1 &&
                button.left >= title.right - 1 && button.right <= heading.right + 1;
            })()`),
            'refresh button stays beside the title and clear of mobile navigation at ' + width,
          );
        }
        assert.ok(
          await evaluate(`(() => {
            const headers = [...document.querySelectorAll('.market-quotes-table .quote-sort')];
            const cells = document.querySelectorAll('.market-quotes-table tbody tr:first-child [data-metric]');
            return headers.length === 6 && headers.every((header, index) => {
              const value = cells[index].querySelector('.feed-value,.missing-value');
              return !value || Math.abs(header.getBoundingClientRect().right - value.getBoundingClientRect().right) < 1.5;
            });
          })()`),
          'numeric columns align with their headings at ' + width,
        );

        await evaluate("document.querySelector('.feed-value > [tabindex]').focus()");
        await until(
          () => evaluate("!!document.querySelector('.value-tooltip')"),
          `exact quote at ${width}`,
        );
        assert.equal(
          await evaluate(`(() => {
          const rect = document.querySelector('.value-tooltip').getBoundingClientRect();
          return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
        })()`),
          true,
          `exact quote bounds at ${width}`,
        );
        if (width < 1024) {
          await evaluate(
            "document.querySelector('tbody tr [data-metric=circulating] .feed-value > [tabindex]').focus()",
          );
          await until(
            () =>
              evaluate(
                "document.activeElement.closest('[data-metric]')?.dataset.metric === 'circulating' && document.querySelector('[role=tooltip]')?.textContent.includes('BTC')",
              ),
            `horizontal keyboard exact quote at ${width}`,
          );
          assert.equal(
            await evaluate("document.querySelector('.table-scroll').scrollLeft > 0"),
            true,
          );
        }
        await keyPress('Escape');
      }
      if (route.startsWith('/assets/')) {
        await evaluate(
          "Object.defineProperty(navigator, 'clipboard', {configurable:true,value:{writeText:async () => {throw new Error('clipboard blocked')}}}); document.querySelector('.metric-copy').click()",
        );
        await until(
          () => evaluate("!!document.querySelector('.metric-copy-fallback input')"),
          `manual link at ${width}`,
        );
        assert.equal(
          await evaluate('document.documentElement.scrollWidth <= innerWidth'),
          true,
          `${route} manual link bounds at ${width}`,
        );
        if (route === '/assets/aave' && width === 390)
          await screenshot('aave-copy-fallback-390.png', false);
        await keyPress('Escape');
        await evaluate(
          "document.querySelector('.guide-explanation > summary').click(); document.querySelector('.guide-terms > summary').click()",
        );
        const readingDimensions = await evaluate(
          '({content:document.documentElement.scrollWidth,viewport:innerWidth})',
        );
        assert.ok(
          readingDimensions.content <= readingDimensions.viewport,
          `${route} expanded reading aids at ${width}: ${JSON.stringify(readingDimensions)}`,
        );
        assert.equal(
          await evaluate("document.querySelector('.guide-explanation > dl').children.length"),
          6,
        );
        if (route === '/assets/aave' && [390, 1440].includes(width)) {
          await evaluate("document.querySelector('.guide-terms').scrollIntoView({block:'center'})");
          await screenshot(`aave-terms-${width}.png`, false);
        }
        await evaluate("document.querySelector('.guide-explanation > summary').click()");
        await evaluate("document.querySelector('.asset-events > summary').click()");
        const expandedDimensions = await evaluate(
          '({content:document.documentElement.scrollWidth,viewport:innerWidth})',
        );
        assert.ok(
          expandedDimensions.content <= expandedDimensions.viewport,
          `${route} events at ${width}: ${JSON.stringify(expandedDimensions)}`,
        );
        await evaluate("document.querySelector('.asset-events > summary').click()");
        await evaluate("document.querySelector('.asset-ecosystem > summary').click()");
        const ecosystemDimensions = await evaluate(
          '({content:document.documentElement.scrollWidth,viewport:innerWidth})',
        );
        assert.ok(
          ecosystemDimensions.content <= ecosystemDimensions.viewport,
          `${route} ecosystem at ${width}: ${JSON.stringify(ecosystemDimensions)}`,
        );
        await evaluate("document.querySelector('.asset-ecosystem > summary').click()");
        await evaluate("document.querySelector('.asset-supply > summary').click()");
        await until(
          () =>
            evaluate(
              "document.querySelector('.supply-grid').getAttribute('aria-busy') === 'false'",
            ),
          `${route} supply at ${width}`,
        );
        const supplyDimensions = await evaluate(
          '({content:document.documentElement.scrollWidth,viewport:innerWidth})',
        );
        assert.ok(
          supplyDimensions.content <= supplyDimensions.viewport,
          `${route} supply at ${width}: ${JSON.stringify(supplyDimensions)}`,
        );
        if (route === '/assets/btc' && width === 390)
          await screenshot('btc-supply-mobile.png', false);
        await evaluate("document.querySelector('.asset-supply > summary').click()");
        assert.equal(
          await evaluate(`(() => {
          const a = document.querySelector('.guide-heading-row .asset-identity').getBoundingClientRect();
          const b = document.querySelector('.asset-back-link').getBoundingClientRect();
          return a.top < b.bottom && b.top < a.bottom;
        })()`),
          true,
          route + ' back link shares identity row',
        );
      }
      if (route === '/settings') {
        if (width === 390) await screenshot('settings-mobile.png');
        await evaluate("document.querySelector('.diagnostic-details > summary').click()");
        const expandedDimensions = await evaluate(
          '({content:document.documentElement.scrollWidth,viewport:innerWidth})',
        );
        assert.ok(
          expandedDimensions.content <= expandedDimensions.viewport,
          `diagnostics at ${width}`,
        );
        await evaluate("document.querySelector('.diagnostic-details > summary').click()");
      }
    }
  }
  assert.equal(
    requests
      .filter((r) => r.method === 'POST' && new URL(r.url).pathname === '/api/data/refresh')
      .every((r) => {
        const route = new URL(r.documentURL).pathname;
        return route.startsWith('/assets/') || route === '/overview' || route === '/settings';
      }),
    true,
    'automatic registration is limited to market startup and explicit supply expansion',
  );
  checks.push(
    'single settings entry, eleven pages including the journal, focused exact values and manual-copy fallbacks at five widths; static guides never register updates',
  );
  for (const width of [320, 390, 768, 1024, 1440]) {
    await cdp('Emulation.setDeviceMetricsOverride', {
      width,
      height: 1100,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await navigate('/overview', '.market-changes');
    await until(
      () => evaluate("!document.querySelector('.refresh-button').disabled"),
      'responsive comparison startup',
    );
    if (width < 1024) {
      const sticky = await evaluate(`(() => {
        const scroller=document.querySelector('.feed-panel .table-scroll');
        const cell=scroller.querySelector('tbody tr td');
        const before=cell.getBoundingClientRect().left;
        scroller.scrollLeft=300;
        return {before, after:cell.getBoundingClientRect().left, offset:scroller.scrollLeft};
      })()`);
      assert.ok(
        sticky.offset > 0 && Math.abs(sticky.after - sticky.before) < 2,
        'asset identity stays visible at ' + width,
      );
      await evaluate("document.querySelector('.feed-panel .table-scroll').scrollLeft=0");
    } else {
      assert.ok(
        await evaluate(`(() => {
          const scroller = document.querySelector('.feed-panel .table-scroll');
          const end = scroller.querySelector('thead tr th:last-child').getBoundingClientRect();
          return scroller.scrollWidth <= scroller.clientWidth + 1 &&
            end.right <= scroller.getBoundingClientRect().right + 1;
        })()`),
        'all market columns fit without horizontal scrolling at ' + width,
      );
    }
    await evaluate("document.querySelector('.market-changes > summary').click()");
    assert.equal(
      await evaluate('document.documentElement.scrollWidth <= innerWidth+1'),
      true,
      'expanded viewed comparison at ' + width,
    );
    if (width === 390) {
      await evaluate("document.querySelector('.market-changes').scrollIntoView({block:'start'})");
      await screenshot('overview-changes-390.png', false);
    }
    await until(
      () => evaluate("document.querySelectorAll('.industry-list > li').length === 8"),
      'responsive news content',
    );
    assert.equal(
      await evaluate('document.documentElement.scrollWidth <= innerWidth+1'),
      true,
      'expanded event and news panels at ' + width,
    );
    if (width === 390) {
      await evaluate(
        "document.querySelector('.overview-observations').scrollIntoView({block:'start'})",
      );
      await screenshot('overview-observations-390.png', false);
      await evaluate(
        'document.querySelector(\'.observation-jump a[href="#research-news"]\').focus()',
      );
      await keyPress('Enter');
      assert.equal(await evaluate('location.hash'), '#research-news');
      assert.equal(await evaluate('document.activeElement.id'), 'research-news');
      await screenshot('overview-news-390.png', false);
    }
    await navigate('/settings', '.content-maintenance');
    await evaluate("document.querySelector('.content-maintenance > summary').click()");
    assert.equal(
      await evaluate('document.documentElement.scrollWidth <= innerWidth+1'),
      true,
      'expanded content queue at ' + width,
    );
    if (width === 390) {
      await evaluate(
        "document.querySelector('.content-maintenance').scrollIntoView({block:'start'})",
      );
      await screenshot('settings-maintenance-390.png', false);
    }
  }
  checks.push(
    'refresh control stays inside the overview heading and below navigation at 320 and 390px',
  );
  checks.push(
    'expanded visit comparison and content queue have no page overflow at 320, 390, 768, 1024 and 1440px',
  );
}
