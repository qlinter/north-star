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
        description="当前展示首批五币配置。新增、启停与归档将在注册表落库后开放。"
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
            <span className="subtle-label">日频 · USD</span>
          </div>
        ))}
      </section>
      <div className="notice">
        显示时区为 Asia/Shanghai；统计区间使用 UTC。来源验证通过后，再启用对应数据更新。
      </div>
    </>
  );
}
