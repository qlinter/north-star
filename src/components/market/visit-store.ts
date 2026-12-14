import type { MarketRows } from '../../shared/market-policy';
import type { Dashboard } from '../../shared/dashboard';
import {
  captureVisit,
  parseVisitSnapshot,
  type VisitSnapshot,
} from '../../shared/visit-summary.ts';

export const visitStorageKey = 'northstar.market-visit.v1';
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>;
type VisitState = {
  ready: boolean;
  baseline: VisitSnapshot | null;
  saved: boolean;
  invalid: boolean;
};
const empty: VisitState = { ready: false, baseline: null, saved: true, invalid: false };
type VisitMemory = { latest: VisitSnapshot | null; unsaved?: boolean };
const memory: VisitMemory = { latest: null };

// One store per mounted overview. Resubscribing never advances its comparison baseline.
export function createVisitStore(
  options: {
    storage?: () => StorageAccess;
    clock?: () => Date;
    memory?: VisitMemory;
  } = {},
) {
  const storage = options.storage ?? (() => window.localStorage);
  const clock = options.clock ?? (() => new Date());
  const cache = options.memory ?? memory;
  let state = empty;
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<VisitState>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };
  return {
    subscribe(listener: () => void) {
      if (!state.ready) {
        let baseline = cache.latest;
        let saved = true,
          invalid = false;
        try {
          const raw = storage().getItem(visitStorageKey);
          try {
            baseline = parseVisitSnapshot(raw, clock());
          } catch {
            baseline = null;
            invalid = true;
          }
          if (
            cache.unsaved &&
            cache.latest &&
            (!baseline || Date.parse(cache.latest.viewed_at) > Date.parse(baseline.viewed_at))
          ) {
            baseline = cache.latest;
            saved = false;
            invalid = false;
          }
          cache.latest = baseline;
        } catch {
          saved = false;
        }
        state = { ready: true, baseline, saved, invalid };
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => state,
    getServerSnapshot: () => empty,
    record(data: Dashboard, rows?: MarketRows) {
      if (!state.ready) return;
      const next = captureVisit(data, clock(), rows);
      if (!next) return;
      if (cache.latest && Date.parse(next.viewed_at) < Date.parse(cache.latest.viewed_at)) return;
      cache.latest = next;
      let saved = true;
      try {
        const store = storage();
        let newer: VisitSnapshot | null = null;
        try {
          newer = parseVisitSnapshot(store.getItem(visitStorageKey), clock());
        } catch {}
        if (!newer || Date.parse(newer.viewed_at) <= Date.parse(next.viewed_at))
          store.setItem(visitStorageKey, JSON.stringify(next));
        else cache.latest = newer;
      } catch {
        saved = false;
      }
      cache.unsaved = !saved;
      if (saved !== state.saved) publish({ saved });
    },
  };
}
