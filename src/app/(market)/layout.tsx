import { MarketContext } from '../../server/market-context';
export const dynamic = 'force-dynamic';
export default function MarketLayout({ children }: { children: React.ReactNode }) {
  return <MarketContext>{children}</MarketContext>;
}
