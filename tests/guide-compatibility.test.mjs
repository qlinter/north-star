import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { withTestDatabase } from './helpers/database.mjs';
import { assets } from '../src/config/assets.ts';
import { assetProfiles, getAssetProfile } from '../src/config/asset-workspace.ts';
import { feedAssets } from '../src/config/feeds.ts';
import {
  migrate,
  guideDashboard,
  heartbeat,
  prepareMarketDatabase,
} from '../src/server/db/feeds.ts';
import { readWorkspace, saveLayout } from '../src/server/db/workspace.ts';
import { defaultBlocks } from '../src/shared/contracts/workspace.ts';
import { workOnce } from '../src/server/data/worker.ts';

function seedPublishedProfile(db, question, alter = () => {}) {
  const profile = structuredClone(getAssetProfile('hype'));
  profile.modules.find((m) => m.id === 'hype:question:v1').description = question;
  alter(profile);
  const content = JSON.stringify(profile);
  db.exec(`PRAGMA user_version = 4;
    CREATE TABLE asset_profiles (asset TEXT NOT NULL, version INTEGER NOT NULL, content TEXT NOT NULL, PRIMARY KEY(asset, version));`);
  db.prepare('INSERT INTO asset_profiles VALUES (?, ?, ?)').run('hype', 1, content);
  return content;
}

for (const [release, question] of [
  ['original workspace', '协议使用、实际回购与供给释放是否匹配？'],
  ['September guide release', '交易需求与生态发展，能否支撑持续价值捕获？'],
]) {
  test(`${release}: existing database reopens, preserves layout and accepts new quotes`, async () => {
    await withTestDatabase(async (db) => {
      const content = seedPublishedProfile(db, question);
      migrate(db);
      const saved = saveLayout(db, 'hype', {
        request_id: randomUUID(),
        expected_revision: 0,
        profile_version: 1,
        blocks: defaultBlocks(getAssetProfile('hype')),
      });
      const reopened = new Database(db.name);
      try {
        migrate(reopened);
        assert.deepEqual(readWorkspace(reopened, 'hype').layout, saved);
        assert.equal(
          reopened
            .prepare("SELECT content FROM asset_profiles WHERE asset='hype' AND version=1")
            .get().content,
          content,
        );
        assert.throws(
          () => reopened.prepare("UPDATE asset_profiles SET content='{}'").run(),
          /Immutable/,
        );
        // Exercise real ingestion and the homepage projection after old-profile registration.
        const transport = async (url) => {
          if (String(url).includes('coinmarketcap')) return new Response('', { status: 503 });
          return Response.json(
            feedAssets.map((asset) => ({
              id: asset.gecko,
              symbol: asset.symbol.toLowerCase(),
              current_price: 123,
              market_cap: 456,
              total_volume: 789,
              price_change_percentage_24h: 2,
              price_change_percentage_7d_in_currency: 3,
              circulating_supply: 4,
              total_supply: 5,
              last_updated: new Date().toISOString(),
            })),
          );
        };
        await workOnce(reopened, 'compatibility', transport);
        await workOnce(reopened, 'compatibility', transport);
        const dashboard = guideDashboard(reopened);
        assert.equal(
          dashboard.values.filter((v) => v.metric === 'price' && v.value === '123').length,
          5,
        );
        assert.equal(dashboard.worker_online, true);
        migrate(reopened);
        assert.deepEqual(readWorkspace(reopened, 'hype').layout, saved);
      } finally {
        reopened.close();
      }
    });
  });
}

test('known copy compatibility does not permit semantic or arbitrary profile changes', async () => {
  for (const alter of [
    (profile) => {
      profile.modules[0].metric_id = 'different.metric';
    },
    (profile) => {
      profile.modules.find((m) => m.id === 'hype:question:v1').description = 'Unpublished copy';
    },
  ]) {
    await withTestDatabase((db) => {
      const content = seedPublishedProfile(db, '交易需求与生态发展，能否支撑持续价值捕获？', alter);
      assert.throws(() => migrate(db), /Asset profile changed without a version increment/);
      assert.equal(
        db.prepare("SELECT content FROM asset_profiles WHERE asset='hype' AND version=1").get()
          .content,
        content,
      );
    });
  }
});

test('editing current guide headings cannot change published workspace profiles', async () => {
  const originals = assets.map((a) => a.question);
  try {
    for (const asset of assets) asset.question = 'Future guide heading';
    const rebuilt = await import('../src/config/asset-workspace.ts?guide-copy-isolation');
    assert.deepEqual(rebuilt.assetProfiles, assetProfiles);
  } finally {
    assets.forEach((asset, i) => {
      asset.question = originals[i];
    });
  }
});

test('existing v4 quote cache stays readable when an archived profile is incompatible', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    db.exec('DROP TRIGGER asset_profiles_no_update');
    db.prepare("UPDATE asset_profiles SET content='{}' WHERE asset='hype' AND version=1").run();
    const before = db.prepare('SELECT total_changes() AS changes').get().changes;
    assert.doesNotThrow(() => prepareMarketDatabase(db));
    assert.equal(guideDashboard(db).jobs.length, 2);
    assert.equal(db.prepare('SELECT total_changes() AS changes').get().changes, before);
    assert.throws(() => migrate(db), /Asset profile changed without a version increment/);
  });
});

test('market reads fail clearly on incomplete or future schemas', async () => {
  await withTestDatabase((db) => {
    db.pragma('user_version = 4');
    assert.throws(() => prepareMarketDatabase(db), /Market schema incomplete/);
    db.pragma('user_version = 5');
    assert.throws(() => prepareMarketDatabase(db), /Unsupported database version/);
  });
});

test('market opening initializes a new database once', async () => {
  await withTestDatabase((db) => {
    prepareMarketDatabase(db);
    assert.equal(db.pragma('user_version', { simple: true }), 4);
    assert.equal(guideDashboard(db).jobs.length, 2);
    const before = db.prepare('SELECT total_changes() AS changes').get().changes;
    prepareMarketDatabase(db);
    assert.equal(db.prepare('SELECT total_changes() AS changes').get().changes, before);
  });
});

test('a recent heartbeat from a previous process does not imply this worker is online', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    // Test a pre-process heartbeat even when the test runner has been alive >10s.
    heartbeat(db, new Date(Date.now() - process.uptime() * 1000 - 1000).toISOString());
    assert.equal(guideDashboard(db).worker_online, false);
    heartbeat(db);
    assert.equal(guideDashboard(db).worker_online, true);
  });
});
