import 'server-only';
import { withReadonlyMarketDatabase } from './db/feed-database.ts';
import { guideValues } from './db/feeds.ts';
import { selectAssetSupply, supplyMetrics } from '../shared/asset-supply.ts';

export function getAssetSupply(asset: string) {
  return withReadonlyMarketDatabase((db) => {
    const now = new Date().toISOString();
    const values = guideValues(
      db,
      now,
      (binding) =>
        binding.asset === asset && supplyMetrics.some((metric) => binding.metric === metric),
    );
    return selectAssetSupply(values, asset, now);
  });
}
