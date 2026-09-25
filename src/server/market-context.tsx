import 'server-only';
import { DataProvider } from '../components/market/data-provider';
import { csrfToken, guideDashboard, withMarketDatabase } from './db/feeds';
import type { Dashboard } from '../shared/dashboard';
import { startDataWorker } from './data/worker-host';
import { reportLocalFailure } from './diagnostics';

// Only routes that display live quotes subscribe to the local cache.
export function MarketContext({ children }: { children: React.ReactNode }) {
  startDataWorker();
  let initial: Dashboard | null = null;
  let token = '';
  try {
    const result = withMarketDatabase((db) => ({ data: guideDashboard(db), token: csrfToken(db) }));
    initial = result.data;
    token = result.token;
  } catch (error) {
    reportLocalFailure('market-page', error);
    // A cache failure must not take navigation or public guides offline.
  }
  return (
    <DataProvider initial={initial} token={token}>
      {children}
    </DataProvider>
  );
}
