import Link from 'next/link';
import { PageHeading } from '../../components/ui';
import { MarketBoard } from '../../components/market/market-board';
import { SourceStatus } from '../../components/market/source-status';
export const metadata = { title: '总览' };
export default function Overview() {
  return (
    <>
      <PageHeading
        eyebrow="MARKET & GUIDES"
        title="看行情，找到值得观察的指标。"
        description="保留五币最新行情，从每个标的进入核心指标来源与阅读指引。"
        action={
          <Link className="button" href="/assets">
            浏览指标指引 →
          </Link>
        }
      />
      <MarketBoard />
      <SourceStatus />
      <div className="notice">
        Northstar
        是本地数据聚合指引中心。标的页按三组核心问题整理外部来源，每项指标都附有可展开的意义说明。
      </div>
    </>
  );
}
