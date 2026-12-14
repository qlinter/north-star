'use client';
import { useEffect, useState } from 'react';
import { NewsResponse, newsForReading } from '../../shared/industry-news';
import type { recentObservations } from '../../shared/recent-observations';

export function useIndustryNews(observations: ReturnType<typeof recentObservations>, now: number) {
  const [data, setData] = useState<NewsResponse | null>(null);
  const [displayed, setDisplayed] = useState<NewsResponse | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let stopped = false,
      generation = 0,
      timer: ReturnType<typeof setTimeout> | undefined,
      controller: AbortController | undefined;
    const load = async () => {
      clearTimeout(timer);
      controller?.abort();
      const current = ++generation;
      if (document.hidden) return;
      controller = new AbortController();
      let delay = 300000;
      try {
        const response = await fetch('/api/news', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error('News unavailable');
        const next = NewsResponse.parse(await response.json());
        if (stopped || current !== generation) return;
        setData(next);
        setDisplayed((previous) => (previous?.items.length ? previous : next));
        setError(false);
        if (next.updating) delay = 2000;
      } catch {
        if (stopped || current !== generation) return;
        setError(true);
        delay = 30000;
      } finally {
        if (!stopped && current === generation && !document.hidden) timer = setTimeout(load, delay);
      }
    };
    const visibility = () => {
      void load();
    };
    void load();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      stopped = true;
      generation++;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  const excluded = new Set(
    [...observations.events, ...observations.news].map((entry) => entry.source.url),
  );
  const { items, urls, pending } = newsForReading(displayed, data, excluded, now);
  return { data, error, items, urls, pending, insert: () => setDisplayed(data) };
}
export type IndustryFeed = ReturnType<typeof useIndustryNews>;
