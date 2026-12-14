import type { Dashboard } from './dashboard.ts';
import { marketCoverage } from './market-policy.ts';

export function refreshPending(data: Dashboard) {
  return (
    !data.worker_disabled &&
    data.jobs.some((job) => job.state === 'running' || job.next_run <= data.as_of)
  );
}

export function startupUpdateNeeded(data: Dashboard | null) {
  if (!data) return true;
  if (data.worker_disabled) return false;
  const coverage = marketCoverage(data.values);
  return coverage.fresh < coverage.total && (!data.worker_online || refreshPending(data));
}

export function refreshStatus(data: Dashboard): string | null {
  const coverage = marketCoverage(data.values);
  if (coverage.fresh === coverage.total) return null;
  const cached = coverage.fresh + coverage.stale > 0;
  const summary = cached ? '已保留上次行情及原始时间，部分数据暂未更新。' : '暂未取得行情数据。';
  if (data.worker_disabled) return summary + '自动更新已暂停。';
  if (!data.worker_online) return `${summary}自动更新未运行，可到设置查看状态。`;
  const scheduled = data.jobs
    .filter((job) => job.next_run > data.as_of && job.state !== 'running')
    .sort((a, b) => a.next_run.localeCompare(b.next_run))[0];
  const next = scheduled?.next_run;
  const retry = next
    ? `预计 ${new Date(next).toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })} 重试。`
    : '后台将自动重试。';
  const reason = scheduled?.error;
  return `${summary}${reason ? `${reason}。` : ''}${retry}`;
}
