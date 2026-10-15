import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { assets } from '../src/config/assets.ts';
import { feedAssets } from '../src/config/market-catalog.ts';
import { assetInfo } from '../src/config/asset-info.ts';
import { assetEvents } from '../src/config/asset-events.ts';
import { assetEcosystem } from '../src/config/asset-ecosystem.ts';
import { assetDevelopment } from '../src/config/asset-development.ts';
import { metricGuides } from '../src/config/metric-guide.ts';
import { metricLesson } from '../src/config/metric-lessons.ts';

test('internal ecosystem coverage stays in sync with every entry and its maintained evidence', async () => {
  const coverage = JSON.parse(
    await readFile(new URL('../docs/validation/ecosystem-coverage.json', import.meta.url), 'utf8'),
  );
  const { sources } = JSON.parse(
    await readFile(
      new URL('../docs/validation/public-content-links.json', import.meta.url),
      'utf8',
    ),
  );
  assert.ok(existsSync(new URL(`../${coverage.evidence_document}`, import.meta.url)));
  assert.deepEqual(Object.keys(coverage.assets).sort(), Object.keys(assetEcosystem).sort());
  for (const [asset, entries] of Object.entries(assetEcosystem)) {
    const rows = coverage.assets[asset];
    assert.deepEqual(rows.map((row) => row.id).sort(), entries.map((entry) => entry.id).sort());
    for (const row of rows) {
      for (const field of ['scenario', 'network_version', 'reason', 'replace_when'])
        assert.ok(row[field]?.trim(), `${asset}/${row.id}: ${field}`);
      const url = entries.find((entry) => entry.id === row.id).url;
      assert.ok(
        sources.some((source) => source.url === url && source.checked_at && source.evidence),
        `${asset}/${row.id}: missing source evidence`,
      );
    }
  }
});

function publicUrl(value) {
  const url = new URL(value);
  assert.equal(url.protocol, 'https:');
  assert.equal(url.username + url.password, '');
  return url.href;
}
function dateOnly(value) {
  assert.match(value, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Date(value).toISOString().slice(0, 10), value);
}

test('every metric has a complete lesson and asset-specific mechanisms stay distinct', () => {
  for (const [asset, metrics] of Object.entries(metricGuides)) {
    for (const metric of metrics) {
      const lesson = metricLesson(asset, metric.key);
      for (const key of ['calculation', 'example', 'crosscheck'])
        assert.ok(lesson[key].length > 30, `${asset}/${metric.key}: ${key}`);
      assert.equal(lesson.checks.length, 2);
    }
  }
  assert.match(metricLesson('aave', 'liquidations').calculation, /抵押品/);
  assert.match(metricLesson('hype', 'liquidations').calculation, /合约名义/);
  assert.match(metricLesson('eth', 'staking').calculation, /ETH/);
  assert.match(metricLesson('bnb', 'staking').calculation, /BNB/);
  assert.match(metricLesson('hype', 'staking').calculation, /HYPE/);
  assert.throws(() => metricLesson('btc', 'not-a-metric'), /Missing metric lesson/);
});

test('display, provider identities and every content catalog cover the same unique assets', () => {
  const slugs = assets.map((asset) => asset.slug).sort();
  assert.equal(new Set(slugs).size, assets.length);
  assert.deepEqual(feedAssets.map((asset) => asset.slug).sort(), slugs);
  for (const field of ['slug', 'cmc', 'gecko'])
    assert.equal(new Set(feedAssets.map((asset) => asset[field])).size, feedAssets.length);
  for (const catalog of [assetInfo, assetEvents, assetEcosystem, assetDevelopment, metricGuides])
    assert.deepEqual(Object.keys(catalog).sort(), slugs);
  for (const asset of assets) {
    assert.equal(asset.id, `asset:${asset.slug}`);
    assert.equal(asset.symbol, feedAssets.find((feed) => feed.slug === asset.slug).symbol);
    assert.match(asset.icon, /^\/coins\/[\w.-]+$/);
    assert.ok(existsSync(new URL(`../public${asset.icon}`, import.meta.url)));
  }
});

test('basic facts have attributed supply rules and public entry points', () => {
  for (const asset of assets) {
    const info = assetInfo[asset.slug];
    assert.ok(info.summary && info.network && info.role && info.uses);
    assert.equal(info.links.length, 3);
    assert.ok(info.supply.sources.length);
    assert.ok(info.supply.allocation.length >= 3 && info.supply.allocation.length <= 5);
    assert.equal(
      new Set(info.supply.allocation.map((item) => item.label)).size,
      info.supply.allocation.length,
    );
    assert.ok(info.supply.allocation.every((item) => item.label && item.value));
    for (const link of [...info.links, ...info.supply.sources]) {
      assert.ok(link.label);
      publicUrl(link.url);
    }
  }
  assert.match(assetInfo.bnb.supply.mechanism, /不是最大供给/);
  assert.match(assetInfo.hype.supply.label, /创世公告/);
});

test('development links preserve proposal, client and implementation scope', () => {
  for (const development of Object.values(assetDevelopment)) {
    assert.ok(development.summary);
    assert.ok(development.links.length >= 2 && development.links.length <= 3);
    assert.equal(new Set(development.links.map((link) => link.url)).size, development.links.length);
    for (const link of development.links) {
      assert.ok(link.label && link.note);
      publicUrl(link.url);
    }
  }
  assert.match(assetDevelopment.hype.links[1].note, /不代表完整协议源码/);
  for (const key of ['reserve-liquidity', 'reserve-rates']) {
    const metric = metricGuides.aave.find((item) => item.key === key);
    assert.ok(metric);
    const url = new URL(metric.links[0].url);
    assert.equal(url.searchParams.get('marketName'), 'proto_mainnet_v3');
    assert.equal(
      url.searchParams.get('underlyingAsset'),
      '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
    );
  }
});

test('events preserve date semantics and ecosystem entries are unique official entry points', () => {
  for (const asset of assets) {
    const events = assetEvents[asset.slug];
    assert.equal(new Set(events.map((event) => event.id)).size, events.length);
    for (const event of events) {
      assert.ok(event.title && event.summary && event.source.label);
      publicUrl(event.source.url);
      dateOnly(event.reviewedAt);
      if (event.date !== null) dateOnly(event.date);
      const expectedKind =
        event.status === 'confirmed'
          ? 'occurred'
          : event.status === 'announced'
            ? 'announcement'
            : 'expected';
      assert.equal(event.dateKind, expectedKind);
      if (event.dateKind !== 'expected') {
        assert.ok(event.date && event.date <= event.reviewedAt);
      } else assert.ok(['planned', 'postponed', 'cancelled'].includes(event.status));
    }
    const entries = assetEcosystem[asset.slug];
    assert.ok(entries.length >= 4 && entries.length <= 6);
    assert.equal(new Set(entries.map((entry) => entry.id)).size, entries.length);
    const urls = entries.map((entry) => publicUrl(entry.url));
    assert.equal(new Set(urls).size, entries.length);
    const basicUrls = assetInfo[asset.slug].links.map((link) => publicUrl(link.url));
    for (const entry of entries) {
      assert.ok(entry.name && entry.category && entry.purpose);
      assert.equal(basicUrls.includes(publicUrl(entry.url)), false);
    }
  }
});
