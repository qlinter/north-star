'use client';

import { useSyncExternalStore } from 'react';
import { feedAssets } from '../../config/market-catalog';
import { newsFeeds, newsTopics } from '../../config/news-feeds';

export const newsReadingKey = 'northstar.news-reading.v1';
type Reading = { asset: string; topic: string; source: string; read: string[] };
const initial: Reading = { asset: 'all', topic: 'all', source: 'all', read: [] };
let snapshot = initial;
let loaded = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  if (!loaded) {
    loaded = true;
    try {
      const raw = window.sessionStorage.getItem(newsReadingKey);
      if (raw && raw.length < 128000) {
        const value = JSON.parse(raw);
        snapshot = {
          asset: feedAssets.some((row) => row.slug === value?.asset) ? value.asset : 'all',
          topic: Object.hasOwn(newsTopics, value?.topic) ? value.topic : 'all',
          source: newsFeeds.some((feed) => feed.id === value?.source) ? value.source : 'all',
          read: Array.isArray(value?.read)
            ? value.read
                .filter((url: unknown) => typeof url === 'string' && url.length <= 2048)
                .slice(-300)
            : [],
        };
      }
    } catch {
      // Reading stays available with an in-memory session when storage is blocked.
    }
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function update(patch: Partial<Reading>) {
  snapshot = { ...snapshot, ...patch };
  try {
    window.sessionStorage.setItem(newsReadingKey, JSON.stringify(snapshot));
  } catch {
    /* Keep session memory. */
  }
  listeners.forEach((listener) => listener());
}
export function useNewsReading() {
  const state = useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => initial,
  );
  return {
    ...state,
    filter: (patch: Partial<Pick<Reading, 'topic' | 'source' | 'asset'>>) => update(patch),
    markRead: (url: string) =>
      update({ read: [...snapshot.read.filter((value) => value !== url), url].slice(-300) }),
  };
}
