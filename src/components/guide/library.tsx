'use client';
import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import type { ResearchItem } from '../../config/research-index';
import { assets } from '../../config/assets';
type Progress = { read: string[]; followed: string[]; last: string; updatedAt: number };
const empty: Progress = { read: [], followed: [], last: '', updatedAt: 0 };
const prefix = 'northstar.guide-progress.v1.';
const Library = createContext<{
  items: ResearchItem[];
  progress: Record<string, Progress>;
  ready: boolean;
  temporary: boolean;
  save: (slug: string, key: string, list?: 'read' | 'followed') => void;
} | null>(null);
export function useLibrary() {
  return useContext(Library)!;
}
export function LibraryProvider({
  items,
  children,
}: {
  items: ResearchItem[];
  children: ReactNode;
}) {
  const [progress, setProgress] = useState<Record<string, Progress>>(() =>
    Object.fromEntries(assets.map(({ slug }) => [slug, empty])),
  );
  const [temporary, setTemporary] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const restore = (event?: StorageEvent) => {
      if (event?.key && !event.key.startsWith(prefix)) return;
      const restored: Record<string, Progress> = {};
      for (const { slug } of assets) {
        if (event?.key && event.key !== prefix + slug) continue;
        restored[slug] = empty;
        try {
          const raw = localStorage.getItem(prefix + slug);
          if (!raw || raw.length >= 16384) continue;
          const value = JSON.parse(raw);
          const keys = items.filter((i) => i.slug === slug).map((i) => i.key);
          const valid = (list: unknown) =>
            Array.isArray(list) ? keys.filter((key) => list.includes(key)) : [];
          restored[slug] = {
            read: valid(value?.read),
            followed: valid(value?.followed),
            last: keys.includes(value?.last) ? value.last : '',
            updatedAt: Number.isFinite(value?.updatedAt) ? value.updatedAt : 0,
          };
        } catch {
          setTemporary(true);
        }
      }
      setProgress((previous) => ({ ...previous, ...restored }));
      setReady(true);
    };
    const frame = requestAnimationFrame(() => restore());
    window.addEventListener('storage', restore);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('storage', restore);
    };
  }, [items]);
  function save(slug: string, key: string, list?: 'read' | 'followed') {
    const next = { ...progress[slug], last: key, updatedAt: Date.now() };
    if (list)
      next[list] = next[list].includes(key)
        ? next[list].filter((item) => item !== key)
        : [...next[list], key];
    setProgress((previous) => ({ ...previous, [slug]: next }));
    try {
      localStorage.setItem(prefix + slug, JSON.stringify(next));
    } catch {
      setTemporary(true);
    }
  }
  return (
    <Library.Provider value={{ items, progress, save, temporary, ready }}>
      {children}
    </Library.Provider>
  );
}
export function matchesMetric(item: ResearchItem, query: string) {
  const text = [
    item.slug,
    item.title,
    item.purpose,
    ...item.terms,
    ...item.links.map((l) => l.label),
  ]
    .join(' ')
    .toLowerCase();
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((part) => text.includes(part));
}
