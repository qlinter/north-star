'use client';

import { useSyncExternalStore } from 'react';
import { metricGuides } from '../../config/metric-guide';

const storageKey = 'northstar.guideFavorites.v1';
const changedEvent = 'northstar:guide-favorites';
const known = new Set(
  Object.entries(metricGuides).flatMap(([asset, metrics]) =>
    metrics.map((metric) => `${asset}:${metric.key}`),
  ),
);

function readStored() {
  try {
    return localStorage.getItem(storageKey) ?? '[]';
  } catch {
    return '[]';
  }
}

function subscribe(listener: () => void) {
  window.addEventListener('storage', listener);
  window.addEventListener(changedEvent, listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener(changedEvent, listener);
  };
}

export function useGuideFavorites() {
  const raw = useSyncExternalStore(subscribe, readStored, () => '[]');
  let favorites: string[] = [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed))
      favorites = [
        ...new Set(
          parsed.filter((item): item is string => typeof item === 'string' && known.has(item)),
        ),
      ];
  } catch {
    // Corrupt browser preferences never hide the public guide.
  }
  return favorites;
}

function saveFavorites(favorites: string[]) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(favorites));
    window.dispatchEvent(new Event(changedEvent));
  } catch {
    // Private browsing may disallow storage; the guide remains usable.
  }
}

export function toggleGuideFavorite(id: string, favorites: string[]) {
  if (!known.has(id)) return;
  saveFavorites(
    favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id],
  );
}

export function clearGuideFavorites() {
  saveFavorites([]);
}
