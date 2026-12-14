import { OverviewContent } from '../../../components/market/overview';
export const metadata = { title: '总览' };
export default function Overview() {
  return <OverviewContent initial={new Date().getTime()} />;
}
