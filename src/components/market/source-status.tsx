'use client';
import { sources } from '../../config/feeds';
import { marketSources } from '../../shared/market-policy';
import { useData } from './data-provider';
import { dateLabel } from './format';
import { RefreshControl } from './refresh-control';
const stateNames: Record<string, string> = {
  queued: '待采集',
  running: '更新中',
  succeeded: '已取得',
  partial: '部分覆盖',
  blocked: '需要权限',
  failed: '更新失败',
  standby: '备用待命',
};
export function SourceStatus() {
  const { data } = useData();
  return (
    <section className="panel source-panel">
      <div className="section-heading">
        <h2>数据来源</h2>
        <RefreshControl />
      </div>
      <div className="source-grid">
        {sources
          .filter((source) => marketSources.some((id) => id === source.id))
          .map((source) => {
            const jobs = data?.jobs.filter((job) => job.source === source.id) ?? [];
            const available =
              data?.values.filter(
                (value) => value.source === source.id && value.value !== null && !value.stale,
              ).length ?? 0;
            const errors = [...new Set(jobs.flatMap((job) => (job.error ? [job.error] : [])))];
            return (
              <article className="source-card" key={source.id}>
                <div className="section-heading">
                  <a href={source.url} target="_blank" rel="noreferrer">
                    <strong>{source.name} ↗</strong>
                  </a>
                  <span className="badge">
                    {available
                      ? `${available} 项在有效期`
                      : jobs.every((job) => job.state === 'standby') && jobs.length
                        ? '备用待命'
                        : '尚无有效值'}
                  </span>
                </div>
                <p>{source.id === 'coinmarketcap' ? '首选行情来源' : '备用行情来源'}</p>
                {errors.map((error) => (
                  <p className="source-error" key={error}>
                    {error}
                  </p>
                ))}
                {jobs.map((job) => (
                  <div className="job-row" key={job.id}>
                    <span>{stateNames[job.state] ?? job.state}</span>
                    <small>
                      最近尝试：{dateLabel(job.last_attempt)}
                      {job.last_attempt && <> · 下次：{dateLabel(job.next_run)}</>}
                    </small>
                  </div>
                ))}
              </article>
            );
          })}
      </div>
    </section>
  );
}
