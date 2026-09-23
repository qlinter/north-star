import Link from 'next/link';
import { assets } from '../../config/assets';
import { AssetIdentity, PageHeading } from '../../components/ui';
export const metadata = { title: '跟踪配置' };
export default function Tracking() {
  return (
    <>
      <PageHeading
        eyebrow="TRACKING"
        title="小范围，持续研究。"
        description="当前提供五币行情和核心指标指引，指标与链接可在项目配置中维护。"
      />
      <section className="panel">
        <div className="section-heading">
          <h2>核心标的与研究范围</h2>
          <span className="badge">配置预览</span>
        </div>
        {assets.map((asset) => (
          <div className="tracking-row" key={asset.id}>
            <Link className="asset-link" href={`/assets/${asset.slug}`}>
              <AssetIdentity asset={asset} />
            </Link>
            <p>{asset.groups.map((group) => group.title).join(' / ')}</p>
            <span className="subtle-label">外部来源 · 指标说明</span>
          </div>
        ))}
      </section>
      <div className="notice">
        首页行情显示北京时间；外站的单位、日期与统计区间请按各项指引核对。
      </div>
    </>
  );
}
