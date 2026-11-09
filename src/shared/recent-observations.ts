import { assetEvents, type AssetEvent } from '../config/asset-events.ts';
import { researchNews, type ResearchNews } from '../config/research-news.ts';
import type { AssetConfig } from '../config/assets.ts';

export const observationDate = (now = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now);
const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86400000;

export const eventStatusLabels: Record<AssetEvent['status'], string> = {
  confirmed: '已确认',
  announced: '已公告',
  planned: '计划中',
  postponed: '已延期',
  cancelled: '已取消',
};
export const eventDateLabels: Record<AssetEvent['dateKind'], string> = {
  occurred: '发生日期',
  announcement: '公告日期',
  expected: '计划日期',
};
export type ObservedEvent = AssetEvent & { asset: AssetConfig['slug']; overdue: boolean };

export function recentObservations(
  now = new Date(),
  events = assetEvents,
  news: ResearchNews[] = researchNews,
) {
  const asOf = observationDate(now),
    today = day(asOf);
  const rows = Object.entries(events).flatMap(([asset, entries]) =>
    entries
      .filter((event) => {
        if (event.reviewedAt > asOf) return false;
        if (['planned', 'postponed'].includes(event.status))
          return event.date === null || day(event.date) <= today + 60;
        return event.date !== null && day(event.date) >= today - 30 && day(event.date) <= today;
      })
      .map((event) => ({
        ...event,
        asset: asset as AssetConfig['slug'],
        overdue:
          ['planned', 'postponed'].includes(event.status) &&
          event.date !== null &&
          event.date < asOf,
      })),
  );
  const priority = (event: ObservedEvent) =>
    event.status === 'postponed'
      ? 0
      : event.overdue
        ? 1
        : event.status === 'planned'
          ? event.date
            ? 2
            : 3
          : 4;
  rows.sort(
    (a, b) =>
      priority(a) - priority(b) ||
      (priority(a) === 4
        ? day(b.date!) - day(a.date!)
        : day(a.date ?? asOf) - day(b.date ?? asOf)) ||
      `${a.asset}/${a.id}`.localeCompare(`${b.asset}/${b.id}`),
  );
  const eventUrls = new Set(rows.map((event) => event.source.url));
  const seen = new Set<string>();
  const newsItems = [...news]
    .filter(
      (item) =>
        item.reviewedAt <= asOf &&
        item.publishedAt <= item.reviewedAt &&
        day(item.publishedAt) >= today - 30 &&
        day(item.publishedAt) <= today,
    )
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id))
    .filter((item) => {
      if (eventUrls.has(item.source.url) || seen.has(item.source.url)) return false;
      seen.add(item.source.url);
      return true;
    });
  return {
    asOf,
    events: rows,
    news: newsItems,
    pending: rows.filter((event) => ['planned', 'postponed'].includes(event.status)).length,
  };
}
