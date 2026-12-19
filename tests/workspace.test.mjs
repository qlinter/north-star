import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { randomUUID, createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { withTestDatabase } from './helpers/database.mjs';
import { checkRequestRecords } from '../src/server/db/request-records.ts';
import { migrate } from '../src/server/db/feed-database.ts';
import { readWorkspace, saveLayout } from '../src/server/db/workspace.ts';
import { captureSnapshot, readSnapshot } from '../src/server/research/journal.ts';
import { assetProfiles, getAssetProfile } from '../src/config/asset-workspace.ts';
import { feedBindings } from '../src/config/feeds.ts';
import { defaultBlocks } from '../src/shared/contracts/workspace.ts';

const input = (asset = 'btc', revision = 0) => ({
  request_id: randomUUID(),
  expected_revision: revision,
  profile_version: getAssetProfile(asset).version,
  blocks: defaultBlocks(getAssetProfile(asset)),
});
test('five profiles preserve semantic gaps, asset identity and actual registered bindings', () => {
  assert.equal(assetProfiles.length, 5);
  for (const profile of assetProfiles) {
    assert.deepEqual(
      [
        ...new Set(profile.modules.filter((m) => m.group.startsWith('g')).map((m) => m.group)),
      ].sort(),
      ['g1', 'g2', 'g3'],
    );
    assert.equal(new Set(profile.modules.map((m) => m.id)).size, profile.modules.length);
    for (const definition of profile.modules) {
      for (const id of definition.binding_ids)
        assert.equal(feedBindings.find((b) => b.id === id)?.asset, profile.asset, id);
      if (definition.metric_id === 'chain.transaction_fees_native')
        assert.deepEqual(definition.binding_ids, []);
      if (definition.metric_id === 'hype.af_buyback_and_burn')
        assert.deepEqual(definition.binding_ids, []);
    }
    assert.ok(
      defaultBlocks(profile).every((b) =>
        profile.modules.some(
          (m) => m.id === b.module_id && m.views.includes(b.view) && m.sizes.includes(b.size),
        ),
      ),
    );
  }
  assert.equal(
    getAssetProfile('hype').modules.find((m) => m.id === 'hype:perps:v1').binding_ids.length,
    0,
  );
});
test('layout persists across database reopen, keeps asset isolation and resets with a new revision', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const request = input();
    request.blocks.reverse();
    request.blocks[1].visible = false;
    const saved = saveLayout(db, 'btc', request);
    const reopened = new Database(db.name);
    try {
      migrate(reopened);
      assert.deepEqual(readWorkspace(reopened, 'btc').layout, saved);
      assert.equal(readWorkspace(reopened, 'eth').layout.revision, 0);
      const reset = saveLayout(reopened, 'btc', input('btc', 1));
      assert.deepEqual(reset.blocks, defaultBlocks(getAssetProfile('btc')));
      assert.equal(reset.revision, 2);
      assert.equal(reopened.prepare('SELECT count(*) n FROM asset_layouts').get().n, 2);
    } finally {
      reopened.close();
    }
  });
});
test('idempotent retries return original response and concurrent editors cannot overwrite', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const first = input(),
      stale = input();
    const saved = saveLayout(db, 'btc', first);
    assert.deepEqual(saveLayout(db, 'btc', first), saved);
    assert.throws(() => saveLayout(db, 'btc', stale), { code: 'CONFLICT' });
    assert.throws(() => saveLayout(db, 'btc', { ...first, blocks: [] }), { code: 'CONFLICT' });
    assert.throws(() => saveLayout(db, 'eth', first), { code: 'CONFLICT' });
    assert.equal(db.prepare('SELECT count(*) n FROM layout_requests').get().n, 1);
    assert.equal(readWorkspace(db, 'btc').layout.revision, 1);
  });
});
test('layout retries check their own request ID while backups still check both tables', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const request = input();
    const saved = saveLayout(db, 'btc', request);
    db.prepare('INSERT INTO research_requests VALUES (?, ?, ?, ?)').run(
      request.request_id,
      'snapshot',
      'x',
      '{}',
    );
    assert.deepEqual(saveLayout(db, 'btc', request), saved);
    assert.throws(() => checkRequestRecords(db, 4), /Missing research record/);
    // Inject an orphan response without removing or updating an immutable version.
    const orphan = input('btc', 1);
    const hash = createHash('sha256')
      .update(JSON.stringify({ asset: 'btc', ...orphan }))
      .digest('hex');
    db.prepare('INSERT INTO layout_requests VALUES (?, ?, ?)').run(
      orphan.request_id,
      hash,
      JSON.stringify({ ...saved, revision: 2 }),
    );
    assert.throws(() => saveLayout(db, 'btc', orphan), /Missing layout record/);
  });
});

test('layout validation rejects foreign modules, unsupported views, duplicate IDs and stale profiles atomically', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    for (const change of [
      (x) => {
        x.blocks[0].module_id = 'eth:price:v1';
      },
      (x) => {
        x.blocks[0].view = 'chart';
      },
      (x) => {
        x.blocks[3].size = 'half';
      },
      (x) => {
        x.blocks.push(x.blocks[0]);
      },
      (x) => {
        x.blocks[1].block_id = x.blocks[0].block_id;
      },
    ]) {
      const value = input();
      change(value);
      assert.throws(() => saveLayout(db, 'btc', value), { code: 'INVALID_REQUEST' });
    }
    assert.throws(() => saveLayout(db, 'btc', { ...input(), profile_version: 99 }), {
      code: 'CONFLICT',
    });
    assert.throws(() => saveLayout(db, 'doge', input()), { code: 'NOT_FOUND' });
    assert.throws(() => saveLayout(db, 'btc', { ...input(), extra: true }));
    assert.equal(db.prepare('SELECT count(*) n FROM asset_layouts').get().n, 0);
    assert.equal(db.prepare('SELECT count(*) n FROM layout_requests').get().n, 0);
  });
});
test('v2 upgrade creates a consistent restorable backup and preserves fixed research and chart content', async () => {
  await withTestDatabase((db, directory) => {
    migrate(db);
    const snapshot = captureSnapshot(db, {
      request_id: randomUUID(),
      data_as_of: new Date().toISOString(),
      selections: [
        { binding_id: 'coinmarketcap:btc:price:v1', observation_id: null, revision: null },
      ],
    });
    db.prepare('INSERT INTO feed_snapshots VALUES (?, ?, ?)').run(
      'fixed-chart',
      new Date().toISOString(),
      '{"unchanged":true}',
    );
    db.exec(
      'DROP TABLE layout_requests; DROP TABLE asset_layouts; DROP TABLE asset_profiles; PRAGMA user_version=2',
    );
    migrate(db);
    assert.equal(db.pragma('user_version', { simple: true }), 4);
    assert.deepEqual(readSnapshot(db, snapshot.snapshot_id), snapshot);
    const files = readdirSync(path.join(directory, 'backups')).filter((f) => f.endsWith('.sqlite'));
    assert.equal(files.length, 1);
    const backup = path.join(directory, 'backups', files[0]);
    const restored = new Database(backup, { readonly: true });
    try {
      assert.equal(restored.pragma('user_version', { simple: true }), 2);
      assert.equal(restored.pragma('integrity_check', { simple: true }), 'ok');
      assert.deepEqual(restored.pragma('foreign_key_check'), []);
      assert.deepEqual(readSnapshot(restored, snapshot.snapshot_id), snapshot);
      assert.equal(
        restored.prepare('SELECT content FROM feed_snapshots WHERE id=?').get('fixed-chart')
          .content,
        '{"unchanged":true}',
      );
      const manifest = JSON.parse(readFileSync(backup + '.json', 'utf8'));
      assert.equal(
        createHash('sha256').update(restored.serialize()).digest('hex'),
        manifest.serialized_sha256,
      );
    } finally {
      restored.close();
    }
    migrate(db);
    assert.equal(
      readdirSync(path.join(directory, 'backups')).filter((f) => f.endsWith('.sqlite')).length,
      1,
    );
  });
});
test('stored layouts and profiles are immutable and removed modules remain diagnosable on read', async () => {
  await withTestDatabase((db) => {
    migrate(db);
    const old = {
      asset: 'btc',
      revision: 1,
      profile_version: 1,
      blocks: [
        {
          block_id: 'old',
          module_id: 'btc:retired:v1',
          view: 'card',
          size: 'half',
          visible: false,
        },
      ],
      updated_at: new Date().toISOString(),
    };
    db.prepare('INSERT INTO asset_layouts VALUES (?, ?, ?, ?)').run(
      'btc',
      1,
      1,
      JSON.stringify(old),
    );
    assert.deepEqual(readWorkspace(db, 'btc').layout, old);
    assert.throws(() => db.prepare('UPDATE asset_profiles SET content=?').run('{}'), /Immutable/);
    assert.throws(() => db.prepare('DELETE FROM asset_layouts').run(), /Immutable/);
    assert.throws(() => saveLayout(db, 'btc', { ...input('btc', 1), blocks: old.blocks }), {
      code: 'INVALID_REQUEST',
    });
    assert.equal(saveLayout(db, 'btc', input('btc', 1)).revision, 2);
  });
});
