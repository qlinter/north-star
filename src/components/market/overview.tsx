'use client';
import { MarketBoard } from './market-board';
import { RecentObservations } from './recent-observations';
import { useClock } from '../use-clock';
import { recentObservations } from '../../shared/recent-observations';
import { useIndustryNews } from './use-industry-news';

export function OverviewContent({ initial }: { initial: number }) {
  const now = useClock(initial);
  const data = recentObservations(new Date(now));
  const feed = useIndustryNews(data, now);
  return (
    <>
      <MarketBoard observations={data} newsUrls={feed.urls} now={now} />
      <RecentObservations data={data} feed={feed} />
    </>
  );
}
