import 'server-only';
import { Health } from '../shared/contracts/health.ts';
import { probeSqlite } from './db/probe.ts';
import { withMarketDatabase } from './db/feed-database.ts';
import { guideDashboard } from './db/feeds.ts';
import { reportLocalFailure, type LocalIssue } from './diagnostics.ts';
import type { Dashboard } from '../shared/dashboard.ts';

export function getHealth() {
  let available = false;
  let data: Dashboard | null = null;
  let issue: LocalIssue | null = null;
  try {
    available = probeSqlite();
    data = withMarketDatabase(guideDashboard);
  } catch (error) {
    issue = reportLocalFailure('health', error);
  }
  return Health.parse({
    app: 'northstar',
    stage: 'live-data',
    checked_at: new Date().toISOString(),
    storage: {
      state: data ? 'ready' : 'unavailable',
      driver: available ? 'ok' : 'unavailable',
      issue,
      message: data
        ? 'SQLite 已保存来源、筛选观测、修订及刷新任务'
        : '本地存储暂不可用，请检查本机目录和安装',
    },
    ingestion: data?.worker_online ? 'worker_online' : 'worker_offline',
    observations: data?.observation_count ?? 0,
  });
}
