'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Dashboard } from '../../shared/dashboard';
import type { MarketRows } from '../../shared/market-policy';
import { captureVisit, compareVisits } from '../../shared/visit-summary';
import { createVisitStore } from './visit-store';

export function useVisitComparison(data: Dashboard | null, starting: boolean, rows: MarketRows) {
  const [store] = useState(() => createVisitStore());
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  useEffect(() => {
    const record = () => {
      if (data && !starting && !document.hidden) store.record(data, rows);
    };
    record();
    document.addEventListener('visibilitychange', record);
    return () => document.removeEventListener('visibilitychange', record);
  }, [data, starting, store, state.ready, rows]);
  const current = data && !starting ? captureVisit(data, new Date(data.as_of), rows) : null;
  return { state, rows: compareVisits(state.baseline, current), starting };
}
export type VisitComparison = ReturnType<typeof useVisitComparison>;
export type VisitChangeCell = VisitComparison['rows'][number]['cells'][number];
