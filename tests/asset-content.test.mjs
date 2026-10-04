import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { assets } from '../src/config/assets.ts';
import { feedAssets } from '../src/config/market-catalog.ts';
import { assetInfo } from '../src/config/asset-info.ts';
import { assetEvents } from '../src/config/asset-events.ts';
import { assetEcosystem } from '../src/config/asset-ecosystem.ts';
import { metricGuides } from '../src/config/metric-guide.ts';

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

test('display, provider identities and every content catalog cover the same unique assets', () => {
  const slugs = assets.map((asset) => asset.slug).sort();
  assert.equal(new Set(slugs).size, assets.length);
  assert.deepEqual(feedAssets.map((asset) => asset.slug).sort(), slugs);
  for (const field of ['slug', 'cmc', 'gecko'])
    assert.equal(new Set(feedAssets.map((asset) => asset[field])).size, feedAssets.length);
  for (const catalog of [assetInfo, assetEvents, assetEcosystem, metricGuides])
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
    for (const link of [...info.links, ...info.supply.sources]) {
      assert.ok(link.label);
      publicUrl(link.url);
    }
  }
  assert.match(assetInfo.bnb.supply.mechanism, /不是最大供给/);
  assert.match(assetInfo.hype.supply.label, /创世公告/);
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
    assert.ok(entries.length >= 2 && entries.length <= 4);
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
