import type { Dashboard } from './dashboard.ts';
import { marketCoverage } from './market-policy.ts';

export function refreshPending(data: Dashboard) {
  return data.jobs.some((job) => job.state === 'running' || job.next_run <= data.as_of);
}

export function startupUpdateNeeded(data: Dashboard | null) {
  if (!data) return true;
  const coverage = marketCoverage(data.values);
  return coverage.fresh < coverage.total && (!data.worker_online || refreshPending(data));
}

export function refreshStatus(data: Dashboard): string | null {
  const coverage = marketCoverage(data.values);
  if (coverage.fresh === coverage.total) return null;
  const cached = coverage.fresh + coverage.stale > 0;
  const summary = cached ? '已保留上次行情及原始时间，部分数据暂未更新。' : '暂未取得行情数据。';
  if (!data.worker_online) return `${summary}自动更新未运行，可到设置查看状态。`;
  const next = data.jobs
    .map((job) => job.next_run)
    .filter((at) => at > data.as_of)
    .sort()[0];
  const retry = next
    ? `预计 ${new Date(next).toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })} 重试。`
    : '后台将自动重试。';
  const reason = data.jobs.find((job) => job.error)?.error;
  return `${summary}${reason ? `${reason}。` : ''}${retry}`;
}
