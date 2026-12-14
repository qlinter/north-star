import 'server-only';
import { Health } from '../shared/contracts/health.ts';
import { probeSqlite } from './db/probe.ts';
import { statSync } from 'node:fs';
import path from 'node:path';
import { readStorageConfig } from './config.ts';
import { withReadonlyMarketDatabase } from './db/feed-database.ts';
import { guideDashboard } from './db/feeds.ts';
import { reportLocalFailure } from './diagnostics.ts';
import type { LocalIssue } from '../shared/storage.ts';
import type { Dashboard } from '../shared/dashboard.ts';

export function getHealth() {
  let available = false;
  let data: Dashboard | null = null;
  let cold = false;
  let issue: LocalIssue | null = null;
  try {
    available = probeSqlite();
    const directory = readStorageConfig().dataDirectory;
    const parent = statSync(directory, { throwIfNoEntry: false });
    if (parent && !parent.isDirectory()) throw Object.assign(new Error(), { code: 'ENOTDIR' });
    const file = path.join(directory, 'northstar.sqlite');
    cold = !statSync(file, { throwIfNoEntry: false });
    if (!cold) data = withReadonlyMarketDatabase(guideDashboard);
  } catch (error) {
    issue = reportLocalFailure('health', error);
  }
  return Health.parse({
    app: 'northstar',
    stage: 'live-data',
    checked_at: new Date().toISOString(),
    storage: {
      state: data ? 'ready' : cold ? 'not_initialized' : 'unavailable',
      driver: available ? 'ok' : 'unavailable',
      issue,
      message: cold
        ? '本地缓存尚未初始化，请启动应用或打开总览。'
        : data
          ? 'SQLite 已保存来源、筛选观测、修订及刷新任务'
          : '本地存储暂不可用，请检查本机目录和安装',
    },
    ingestion:
      cold || data?.worker_disabled
        ? 'not_started'
        : data?.worker_online
          ? 'worker_online'
          : 'worker_offline',
    observations: data?.observation_count ?? 0,
  });
}
