import 'server-only';
import { guideDashboard, withReadonlyMarketDatabase } from './db/feeds.ts';
import { selectAssetSupply } from '../shared/asset-supply.ts';

export function getAssetSupply(asset: string) {
  return withReadonlyMarketDatabase((db) => {
    const data = guideDashboard(db);
    return selectAssetSupply(data.values, asset, data.as_of);
  });
}
