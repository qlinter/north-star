import 'server-only';
import type Database from 'better-sqlite3';
import { checkRequestRecords } from './request-records.ts';
import { createHash } from 'node:crypto';
import {
  assetProfiles,
  legacyAssetProfiles,
  getAssetProfile,
  type AssetProfile,
} from '../../config/asset-workspace.ts';
import {
  defaultBlocks,
  LayoutWrite,
  type SavedLayout,
  type Workspace,
} from '../../shared/contracts/workspace.ts';
import { JournalError } from '../research/journal.ts';

function matchesStoredProfile(profile: AssetProfile, stored: string) {
  if (stored === JSON.stringify(profile)) return true;
  // The 2026-09-24 guide release accidentally seeded this presentation-only
  // variant into new databases. Accept that exact published shape without
  // rewriting immutable rows; all other changes still require a new version.
  if (profile.asset !== 'hype' || profile.version !== 1) return false;
  const guideReleaseVariant = {
    ...profile,
    modules: profile.modules.map((module) =>
      module.id === 'hype:question:v1'
        ? { ...module, description: '交易需求与生态发展，能否支撑持续价值捕获？' }
        : module,
    ),
  };
  return stored === JSON.stringify(guideReleaseVariant);
}

export function migrateWorkspace(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS asset_profiles (asset TEXT NOT NULL, version INTEGER NOT NULL, content TEXT NOT NULL, PRIMARY KEY(asset, version));
    CREATE TABLE IF NOT EXISTS asset_layouts (asset TEXT NOT NULL, revision INTEGER NOT NULL, profile_version INTEGER NOT NULL, content TEXT NOT NULL,
      PRIMARY KEY(asset, revision), FOREIGN KEY(asset, profile_version) REFERENCES asset_profiles(asset, version));
    CREATE TABLE IF NOT EXISTS layout_requests (request_id TEXT PRIMARY KEY, payload_hash TEXT NOT NULL, response TEXT NOT NULL);
  `);
  for (const profile of [...legacyAssetProfiles, ...assetProfiles]) {
    const content = JSON.stringify(profile);
    const existing = db
      .prepare('SELECT content FROM asset_profiles WHERE asset=? AND version=?')
      .get(profile.asset, profile.version) as { content: string } | undefined;
    if (existing && !matchesStoredProfile(profile, existing.content))
      throw new Error('Asset profile changed without a version increment');
    db.prepare('INSERT OR IGNORE INTO asset_profiles VALUES (?, ?, ?)').run(
      profile.asset,
      profile.version,
      content,
    );
  }
  for (const table of ['asset_profiles', 'asset_layouts', 'layout_requests']) {
    for (const operation of ['UPDATE', 'DELETE'])
      db.exec(`CREATE TRIGGER IF NOT EXISTS ${table}_no_${operation.toLowerCase()}
      BEFORE ${operation} ON ${table} BEGIN SELECT RAISE(ABORT, 'Immutable workspace version'); END;`);
  }
}
export function readWorkspace(db: Database.Database, asset: string): Workspace {
  const profile = getAssetProfile(asset);
  if (!profile) throw new JournalError('NOT_FOUND', '标的不存在。');
  const row = db
    .prepare('SELECT content FROM asset_layouts WHERE asset=? ORDER BY revision DESC LIMIT 1')
    .get(asset) as { content: string } | undefined;
  const defaults = defaultBlocks(profile);
  const layout: SavedLayout = row
    ? JSON.parse(row.content)
    : { asset, revision: 0, profile_version: profile.version, blocks: defaults, updated_at: null };
  return { profile, defaults, layout };
}
export function saveLayout(db: Database.Database, asset: string, input: unknown): SavedLayout {
  const value = LayoutWrite.parse(input);
  const digest = createHash('sha256')
    .update(JSON.stringify({ asset, ...value }))
    .digest('hex');
  return db
    .transaction(() => {
      const prior = db
        .prepare('SELECT * FROM layout_requests WHERE request_id=?')
        .get(value.request_id) as { payload_hash: string; response: string } | undefined;
      if (prior) {
        if (prior.payload_hash !== digest)
          throw new JournalError('CONFLICT', '此请求标识已用于另一份布局。');
        checkRequestRecords(db, 3, value.request_id);
        return JSON.parse(prior.response) as SavedLayout;
      }
      const { profile, layout } = readWorkspace(db, asset);
      if (layout.revision !== value.expected_revision || profile.version !== value.profile_version)
        throw new JournalError(
          'CONFLICT',
          '布局或指标配置已更新；草稿已保留，请读取已保存布局后重新编辑。',
        );
      const blocks = value.blocks;
      if (
        new Set(blocks.map((b) => b.block_id)).size !== blocks.length ||
        new Set(blocks.map((b) => b.module_id)).size !== blocks.length
      )
        throw new JournalError('INVALID_REQUEST', '布局中不能重复添加同一模块。');
      for (const block of blocks) {
        const definition = profile.modules.find((m) => m.id === block.module_id);
        if (
          !definition ||
          !definition.views.includes(block.view) ||
          !definition.sizes.includes(block.size)
        )
          throw new JournalError(
            'INVALID_REQUEST',
            '模块不属于此标的、已停用或不支持所选展示方式，请移除或替换。',
          );
      }
      const result: SavedLayout = {
        asset,
        revision: layout.revision + 1,
        profile_version: profile.version,
        blocks,
        updated_at: new Date().toISOString(),
      };
      const response = JSON.stringify(result);
      db.prepare('INSERT INTO asset_layouts VALUES (?, ?, ?, ?)').run(
        asset,
        result.revision,
        profile.version,
        response,
      );
      db.prepare('INSERT INTO layout_requests VALUES (?, ?, ?)').run(
        value.request_id,
        digest,
        response,
      );
      return result;
    })
    .immediate();
}
