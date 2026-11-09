'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Dashboard } from '../../shared/dashboard';
import { captureVisit, compareVisits } from '../../shared/visit-summary';
import { createVisitStore } from './visit-store';

export function useVisitComparison(data: Dashboard | null, starting: boolean) {
  const [store] = useState(() => createVisitStore());
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  useEffect(() => {
    const record = () => {
      if (data && !starting && !document.hidden) store.record(data);
    };
    record();
    document.addEventListener('visibilitychange', record);
    return () => document.removeEventListener('visibilitychange', record);
  }, [data, starting, store, state.ready]);
  const current = data && !starting ? captureVisit(data, new Date(data.as_of)) : null;
  return { state, rows: compareVisits(state.baseline, current), starting };
}
export type VisitComparison = ReturnType<typeof useVisitComparison>;
export type VisitChangeCell = VisitComparison['rows'][number]['cells'][number];
