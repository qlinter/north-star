import type { AssetSlug } from '../config/market-catalog.ts';
const titles: Record<AssetSlug, RegExp> = {
  btc: /\b(?:BTC|bitcoin)\b|比特币/i,
  eth: /\b(?:ETH|ethereum|ether)\b|以太坊/i,
  sol: /\b(?:SOL|solana)\b/i,
  bnb: /\b(?:BNB|BSC|binance coin)\b|币安币/i,
  hype: /\bHyperliquid\b|\$hype\b/i,
  aave: /\bAAVE\b/i,
};
export function mentionsAsset(title: string, asset: string) {
  return (
    asset === 'all' ||
    (asset === 'hype' && /\bHYPE\b/.test(title)) ||
    (Object.hasOwn(titles, asset) && titles[asset as AssetSlug].test(title))
  );
}
