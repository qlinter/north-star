import type { AssetConfig } from '../../config/assets';
import { assetEvents, type AssetEvent } from '../../config/asset-events';

const statusLabels: Record<AssetEvent['status'], string> = {
  confirmed: '已确认',
  announced: '已公告',
  planned: '计划中',
  postponed: '已延期',
  cancelled: '已取消',
};
const dateLabels: Record<AssetEvent['dateKind'], string> = {
  occurred: '发生日期',
  announcement: '公告日期',
  expected: '计划日期',
};

export function AssetEvents({ asset }: { asset: AssetConfig }) {
  const events = assetEvents[asset.slug];
  if (!events?.length) return null;
  return (
    <details className="asset-events">
      <summary>重要事件</summary>
      <p className="event-note">精选记录，人工维护；日期沿用官方来源口径，状态以核对日期为准。</p>
      <div className="event-table-scroll" tabIndex={0} role="region" aria-label="重要事件记录">
        <table className="event-table">
          <caption className="sr-only">{asset.symbol} 重要事件简表</caption>
          <thead>
            <tr>
              <th scope="col">时间</th>
              <th scope="col">状态</th>
              <th scope="col">事项</th>
              <th scope="col">官方出处</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id} data-event-id={event.id}>
                <td className="event-date">
                  {event.date ? <time dateTime={event.date}>{event.date}</time> : '日期待定'}
                  <small>{dateLabels[event.dateKind]}</small>
                </td>
                <td>
                  <span className="event-status" data-status={event.status}>
                    {statusLabels[event.status]}
                  </span>
                </td>
                <td>
                  <strong>{event.title}</strong>
                  <p className="event-summary">{event.summary}</p>
                </td>
                <td className="event-source">
                  <a href={event.source.url} target="_blank" rel="noopener noreferrer">
                    {event.source.label} ↗<span className="sr-only">（在新标签页打开）</span>
                  </a>
                  <small>
                    核对 <time dateTime={event.reviewedAt}>{event.reviewedAt}</time>
                  </small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
