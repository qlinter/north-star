import { feedAssets } from '../../src/config/feeds.ts';

export function marketResponse() {
  return Response.json(
    feedAssets.map((asset) => ({
      id: asset.gecko,
      symbol: asset.symbol.toLowerCase(),
      current_price: 123,
      market_cap: 456,
      total_volume: 789,
      price_change_percentage_24h: 2,
      price_change_percentage_7d_in_currency: 3,
      circulating_supply: 4,
      total_supply: 5,
      last_updated: new Date().toISOString(),
    })),
  );
}
