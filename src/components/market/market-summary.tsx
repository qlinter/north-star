'use client';
import Link from 'next/link';
import { ReviewLink } from './review-link';
import { VisitBaseline } from './market-changes';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { findAsset } from '../../config/assets';
import { AssetIcon } from '../ui';
import { Icon } from '../icon';
import { assetEvents } from '../../config/asset-events';
import { eventStatusLabels } from '../../shared/asset-events';
import { biggestChange, marketBreadth, upcoming } from '../../shared/overview';
import type { MarketRows } from '../../shared/market-policy';
import type { recentObservations } from '../../shared/recent-observations';
import type { VisitComparison } from './use-visit-comparison';
import { useLibrary } from '../guide/library';
import { changeClass, formatted } from './format';

export type OverviewData = {
  observations: ReturnType<typeof recentObservations>;
  newsUrls: string[] | null;
  now: number;
};
const storageKey = 'northstar.content-visit.v1';
const snapshot = z.object({
  events: z.record(z.string(), z.string()),
  reviews: z.record(z.string(), z.string()),
  news: z.array(z.string()).nullable(),
});
type Snapshot = z.infer<typeof snapshot>;
function usePreviousContent(next: Snapshot, ready: boolean) {
  const [baseline, setBaseline] = useState<Snapshot | null>();
  const raw = JSON.stringify({ ...next, news: next.news ?? baseline?.news ?? null });
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const result = snapshot.safeParse(JSON.parse(localStorage.getItem(storageKey) ?? 'null'));
        setBaseline(result.success ? result.data : null);
      } catch {
        setBaseline(null);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (baseline === undefined || !ready) return;
    const record = () => {
      if (document.hidden) return;
      try {
        localStorage.setItem(storageKey, raw);
      } catch {}
    };
    record();
    document.addEventListener('visibilitychange', record);
    return () => document.removeEventListener('visibilitychange', record);
  }, [raw, ready, baseline]);
  return baseline;
}
function openChanges() {
  const details = document.querySelector<HTMLDetailsElement>('.market-changes');
  if (details) {
    details.open = true;
    details.querySelector('summary')?.focus();
    details.scrollIntoView({ block: 'start' });
  }
}
export function MarketSummary({
  rows,
  comparison,
  observations,
  newsUrls,
}: OverviewData & { rows: MarketRows; comparison: VisitComparison }) {
  const { items, progress, ready } = useLibrary();
  const { up, down, flat, missing, day, week } = marketBreadth(rows);
  const events = upcoming(observations);
  const followed = items.filter((i) => progress[i.slug].followed.includes(i.key));
  const resume = items
    .filter((i) => progress[i.slug].last === i.key)
    .sort((a, b) => progress[b.slug].updatedAt - progress[a.slug].updatedAt)[0];
  const allEvents = Object.entries(assetEvents).flatMap(([slug, records]) =>
    records
      .filter((e) => e.reviewedAt <= observations.asOf)
      .map((e) => ({ ...e, slug, href: '/assets/' + slug + '#event-' + e.id })),
  );
  const current = {
    events: Object.fromEntries(allEvents.map((e) => [e.href, e.status + '/' + e.date])),
    reviews: Object.fromEntries(
      followed.map((m) => [m.href, m.links.map((l) => l.checked).join('/')]),
    ),
    news: newsUrls,
  };
  const previous = usePreviousContent(current, ready);
  const addedEvents = previous
    ? allEvents.filter((e) => !Object.hasOwn(previous.events, e.href))
    : [];
  const changed = previous
    ? allEvents.filter(
        (e) => previous.events[e.href] && previous.events[e.href] !== current.events[e.href],
      )
    : [];
  const updated = previous
    ? followed.filter(
        (m) => previous.reviews[m.href] && previous.reviews[m.href] !== current.reviews[m.href],
      )
    : [];
  const added =
    newsUrls && previous?.news
      ? newsUrls.filter((url) => !previous.news!.includes(url)).length
      : null;
  const price = biggestChange(comparison.rows, 'price'),
    cap = biggestChange(comparison.rows, 'marketCap');
  const mover = (row: typeof price) =>
    row ? row.asset.toUpperCase() + ' ' + row.percent : '暂无可比数据';
  const top = (row: typeof day, label: string) => {
    const asset = row && findAsset(row.slug);
    return (
      <Link href={row ? '/assets/' + row.slug : '/overview#quotes'}>
        <span>
          <Icon name="rise" size={16} />
          {label} 最强
        </span>
        <strong>
          {asset && <AssetIcon asset={asset} size={24} />}
          {asset?.symbol ?? '—'}
        </strong>
        {row ? (
          <small className={changeClass(row.value.value)}>{formatted(row.value)}</small>
        ) : (
          <small>暂无有效涨跌</small>
        )}
      </Link>
    );
  };
  return (
    <section className="market-summary" aria-label="市场概况">
      <div className="summary-grid">
        <a href="#quotes" className="breadth">
          <span>
            <Icon name="activity" size={16} />
            24h 涨跌
          </span>
          <strong>
            {!day ? (
              '—'
            ) : (
              <>
                <b className="value-up">{up} 涨</b> <b className="value-down">{down} 跌</b>
              </>
            )}
          </strong>
          <div className="breadth-track" aria-hidden="true">
            {Array.from({ length: rows.size }, (_, i) => (
              <i
                key={i}
                data-move={
                  i < up ? 'up' : i < up + down ? 'down' : i < up + down + flat ? 'flat' : 'missing'
                }
              />
            ))}
          </div>
          <small>
            {flat} 持平{missing > 0 && ' · ' + missing + ' 缺失'}
          </small>
        </a>
        {top(day, '24h')}
        {top(week, '7d')}
        <a href="#recent-events">
          <span>
            <Icon name="calendar" size={16} />7 日内计划
          </span>
          <strong>{events.length} 项</strong>
          <small>
            {events.length ? events[0].asset.toUpperCase() + ' · ' + events[0].date : '近期事件 →'}
          </small>
        </a>
        <div>
          <Link href="/topics?view=followed">
            <span>
              <Icon name="bookmark" size={16} />
              研究进度
            </span>
            <strong>关注 {followed.length} 项</strong>
          </Link>
          <ReviewLink day={observations.asOf} />
          {resume ? (
            <Link href={resume.href} title={resume.title}>
              <small>
                续读 {resume.slug.toUpperCase()} · {resume.title}
              </small>
            </Link>
          ) : (
            <Link href="/topics">
              <small>研究主题 →</small>
            </Link>
          )}
        </div>
      </div>
      <div
        className={
          comparison.state.baseline ||
          added ||
          addedEvents.length ||
          changed.length ||
          updated.length
            ? 'visit-digest'
            : 'sr-only'
        }
      >
        <div className="digest-heading">
          {(comparison.state.baseline || !!previous) && (
            <h2>
              <Icon name="clock" size={15} />
              自上次查看以来
            </h2>
          )}
          <VisitBaseline comparison={comparison} />
        </div>
        {comparison.state.baseline ? (
          <button onClick={openChanges}>
            {comparison.starting ? (
              '行情更新中…'
            ) : price || cap ? (
              <>
                <span>价格变幅最大 {mover(price)}</span>
                <span>市值变幅最大 {mover(cap)}</span>
              </>
            ) : (
              '暂无可比新报价'
            )}{' '}
            →
          </button>
        ) : null}
        {added !== null && added > 0 && <a href="#research-news">新增新闻 {added} 条</a>}
        {[
          { name: '新增事件', list: addedEvents },
          { name: '事件变更', list: changed },
        ].map(
          ({ name, list }) =>
            list.length > 0 && (
              <details className="digest-list" key={name}>
                <summary>
                  {name} {list.length} 项
                </summary>
                {list.map((e) => (
                  <Link prefetch={false} href={e.href} key={e.href}>
                    {e.slug.toUpperCase()} · {e.title} · {eventStatusLabels[e.status]} ·{' '}
                    {e.date ?? '日期待定'}
                  </Link>
                ))}
              </details>
            ),
        )}
        {updated.length > 0 && (
          <details className="digest-list">
            <summary>关注来源复核 {updated.length} 项</summary>
            {updated.map((m) => (
              <Link prefetch={false} key={m.href} href={m.href}>
                {m.slug.toUpperCase()} · {m.title}
              </Link>
            ))}
          </details>
        )}
      </div>
    </section>
  );
}
