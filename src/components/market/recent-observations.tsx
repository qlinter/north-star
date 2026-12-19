'use client';
import type { IndustryFeed } from './use-industry-news';
import Link from 'next/link';
import { ExternalLink } from '../external-link';
import { Icon } from '../icon';
import { IndustryNews } from './industry-news';
import { recentObservations, eventWindow } from '../../shared/recent-observations';
import { eventStatusLabels, eventDateLabels, isPendingEvent } from '../../shared/asset-events';

export function RecentObservations({
  data,
  feed,
}: {
  data: ReturnType<typeof recentObservations>;
  feed: IndustryFeed;
}) {
  const groups = [
    {
      label: '待关注',
      events: data.events.filter((event) => isPendingEvent(event.status)),
    },
    {
      label: '已发生',
      events: data.events.filter(
        (event) => event.status === 'confirmed' && event.dateKind === 'occurred',
      ),
    },
    {
      label: '状态更新',
      events: data.events.filter(
        (event) =>
          !isPendingEvent(event.status) &&
          !(event.status === 'confirmed' && event.dateKind === 'occurred'),
      ),
    },
  ];
  const eventRow = (event: (typeof data.events)[number]) => (
    <li key={`${event.asset}/${event.id}`} data-observed-event={`${event.asset}/${event.id}`}>
      <a className="observation-title" href={`/assets/${event.asset}#event-${event.id}`}>
        {event.title}
      </a>
      <div className="observation-meta">
        <span className="observation-asset">{event.asset.toUpperCase()}</span>
        <span className="event-status" data-status={event.status}>
          {eventStatusLabels[event.status]}
        </span>
        <span className="observation-date">
          {eventDateLabels[event.dateKind]}{' '}
          {event.date ? <time dateTime={event.date}>{event.date}</time> : '待定'}
        </span>
        {isPendingEvent(event.status) && event.date && (
          <span className="observation-pending">{eventWindow(event, data.asOf)}</span>
        )}
      </div>
      <p className="observation-summary">{event.summary}</p>
      <div className="observation-source">
        <ExternalLink href={event.source.url}>官方出处</ExternalLink>
        <span>
          核对 <time dateTime={event.reviewedAt}>{event.reviewedAt}</time>
        </span>
      </div>
    </li>
  );
  const newsRow = (item: (typeof data.news)[number]) => (
    <li key={item.id} id={`news-${item.id}`} tabIndex={-1}>
      <div className="observation-meta">
        <span>{item.kind === 'official' ? '官方发布' : '行业报道'}</span>
        {item.assets.map((asset) => (
          <Link key={asset} href={`/assets/${asset}`}>
            {asset.toUpperCase()}
          </Link>
        ))}
        <span>
          发布 <time dateTime={item.publishedAt}>{item.publishedAt}</time>
        </span>
      </div>
      <div className="observation-title">
        <ExternalLink href={item.source.url}>{item.title}</ExternalLink>
      </div>
      <p>{item.summary}</p>
      <div className="observation-source">
        <span>{item.source.label}</span>
        <span>
          核对 <time dateTime={item.reviewedAt}>{item.reviewedAt}</time>
        </span>
      </div>
    </li>
  );
  return (
    <div className="overview-observations" data-observation-date={data.asOf}>
      <nav className="observation-jump" aria-label="观察区导航">
        <a href="#recent-events">事件</a>
        <a href="#research-news">新闻</a>
      </nav>
      <section
        className="panel observation-panel recent-events"
        id="recent-events"
        tabIndex={-1}
        aria-labelledby="recent-events-title"
      >
        <header className="module-heading">
          <h2 id="recent-events-title">
            <Icon name="calendar" size={19} />
            近期事件
          </h2>
          <span className="module-meta">
            {data.events.length} 项 · {data.pending} 项待确认
          </span>
        </header>
        <div className="observations-content">
          {!data.events.length ? (
            <p>近期暂无事件。</p>
          ) : (
            groups
              .filter((group) => group.events.length)
              .map((group) => (
                <div className="observation-group" key={group.label}>
                  <h3>{group.label}</h3>
                  <ul className="observation-list">{group.events.map(eventRow)}</ul>
                </div>
              ))
          )}
        </div>
      </section>
      <IndustryNews feed={feed}>
        {!data.news.length ? null : (
          <>
            <ul className="observation-list">{data.news.slice(0, 3).map(newsRow)}</ul>
            {data.news.length > 3 && (
              <details className="observation-more">
                <summary>其余 {data.news.length - 3} 条</summary>
                <ul className="observation-list">{data.news.slice(3).map(newsRow)}</ul>
              </details>
            )}
          </>
        )}
      </IndustryNews>
    </div>
  );
}
