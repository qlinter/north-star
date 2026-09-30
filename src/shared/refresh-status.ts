import { feedAssets } from '../config/market-catalog.ts';
import type { Dashboard } from './dashboard.ts';
import { freshMarketValue, selectMarketRow } from './market-policy.ts';

export function refreshPending(data: Dashboard) {
  return data.jobs.some((job) => job.state === 'running' || job.next_run <= data.as_of);
}

export function refreshStatus(data: Dashboard): string | null {
  const rows = feedAssets.map((asset) => selectMarketRow(data.values, asset.slug));
  const fresh = rows.filter((row) =>
    row.cells.every((cell) => freshMarketValue(cell.reading) || freshMarketValue(cell.supplement)),
  ).length;
  if (fresh === rows.length) return null;
  const cached = rows.some((row) =>
    row.cells.some((cell) => cell.reading?.value != null || cell.supplement?.value != null),
  );
  const next = data.jobs
    .map((job) => job.next_run)
    .filter((at) => at > data.as_of)
    .sort()[0];
  const retry = next
    ? `预计 ${new Date(next).toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })} 重试。`
    : '后台将自动重试。';
  const reason = data.jobs.find((job) => job.error)?.error;
  return `${cached ? '已保留上次行情及原始时间，部分数据暂未更新。' : '暂未取得行情数据。'}${reason ? `${reason}。` : ''}${retry}`;
}
