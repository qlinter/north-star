'use client';
import { sources } from '../../config/feeds';
import type { FeedValue } from '../../shared/dashboard';
import { dateLabel, formatted } from './format';
export function Value({ reading }: { reading?: FeedValue }) {
  if (!reading) return <span className="missing-value">—</span>;
  return (
    <details className="feed-value">
      <summary aria-label={`${reading.label}：${formatted(reading)}，展开来源`}>
        <span
          className={
            reading.metric.startsWith('change') && reading.value
              ? Number(reading.value) >= 0
                ? 'value-up'
                : 'value-down'
              : ''
          }
        >
          {formatted(reading)}
        </span>
        {reading.stale && <span className="feed-warning">已过期</span>}
        {!reading.stale && reading.issue && reading.value !== null && (
          <span className="feed-warning">来源有缺口</span>
        )}
      </summary>
      <div className="value-evidence">
        <strong>{reading.label}</strong>
        <p>
          精确值：{reading.value ?? '缺失'}{' '}
          {reading.unit === 'ratio' ? '（1 = 100%）' : reading.unit}
        </p>
        <p>{reading.scope}</p>
        <p>
          来源更新时间：
          {reading.source_published_at ? dateLabel(reading.source_published_at) : '未提供'}
        </p>
        {reading.period_start && (
          <p>
            UTC 日期：{reading.period_start.slice(0, 10)}，区间结束{' '}
            {reading.period_end?.slice(0, 10)}
          </p>
        )}
        <p>采集时间：{dateLabel(reading.fetched_at)}（北京时间）</p>
        {reading.issue && <p>{reading.issue}</p>}
        <a href={reading.url} target="_blank" rel="noreferrer">
          前往 {sources.find((source) => source.id === reading.source)?.name} 查看 ↗
        </a>
      </div>
    </details>
  );
}
