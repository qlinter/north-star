import 'server-only';
import { withReadonlyMarketDatabase } from './db/feed-database.ts';
import { guideDashboard } from './db/feeds.ts';
import { selectAssetSupply } from '../shared/asset-supply.ts';

export function getAssetSupply(asset: string) {
  return withReadonlyMarketDatabase((db) => {
    const data = guideDashboard(db);
    return selectAssetSupply(data.values, asset, data.as_of);
  });
}
