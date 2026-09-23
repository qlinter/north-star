import 'server-only';
import { Health } from '../shared/contracts/health.ts';
import { publicConfiguration } from './config.ts';
import { probeSqlite } from './db/probe.ts';
import { guideDashboard, withFeedDatabase } from './db/feeds.ts';
import type { Dashboard } from '../shared/dashboard.ts';

export function getHealth() {
  let available = false;
  let data: Dashboard | null = null;
  try {
    available = probeSqlite();
    data = withFeedDatabase(guideDashboard);
  } catch {
    /* Report a stable public status, never a native error/path. */
  }
  return Health.parse({
    app: 'northstar',
    stage: 'live-data',
    checked_at: new Date().toISOString(),
    storage: {
      state: data ? 'ready' : 'unavailable',
      driver: available ? 'ok' : 'unavailable',
      message: data
        ? 'SQLite 已保存来源、筛选观测、修订及刷新任务'
        : '本地存储暂不可用，请检查本机目录和安装',
    },
    ingestion: data?.worker_online ? 'worker_online' : 'worker_offline',
    observations: data?.observation_count ?? 0,
    model: publicConfiguration(),
  });
}
