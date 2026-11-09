import { MarketBoard } from '../../../components/market/market-board';
import { RecentObservations } from '../../../components/market/recent-observations';
export const metadata = { title: '总览' };
export default function Overview() {
  return (
    <>
      <MarketBoard />
      <RecentObservations />
    </>
  );
}
