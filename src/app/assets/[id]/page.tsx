import Link from 'next/link';
import { notFound } from 'next/navigation';
import { findAsset } from '../../../config/assets';
import { AssetIdentity, EmptyState, SourceGap } from '../../../components/ui';
import { FeedBoard } from '../../../components/feed-board';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const asset = findAsset((await params).id);
  return { title: asset ? `${asset.symbol} · ${asset.name}` : '标的未找到' };
}

export default async function AssetDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const asset = findAsset((await params).id);
  if (!asset) notFound();
  const requested = (await searchParams).view;
  const view = ['long', 'short', 'research'].includes(requested ?? '') ? requested : 'overview';
  return (
    <>
      <Link href="/assets" className="breadcrumb">
        ← 全部标的
      </Link>
      <div className="asset-detail-heading">
        <div>
          <AssetIdentity asset={asset} />
          <h1>{asset.question}</h1>
        </div>
        <span className="badge">最新数据与核心研究分开显示</span>
      </div>
      <nav className="view-tabs" aria-label="标的视图">
        {[
          ['overview', '概览'],
          ['long', '长期变化'],
          ['short', '短期热度'],
          ['research', '研究记录'],
        ].map(([key, title]) => (
          <Link
            href={`/assets/${asset.slug}?view=${key}`}
            key={key}
            aria-current={view === key ? 'page' : undefined}
          >
            {title}
          </Link>
        ))}
      </nav>
      {view === 'overview' && (
        <>
          <FeedBoard asset={asset.slug} />
          <div className="metric-cards">
            <section className="panel metric-card">
              <span className="eyebrow">长期重点</span>
              <h2>{asset.longFocus}</h2>
              <span className="large-value">—</span>
              <p>尚未接入完整窗口的数据</p>
            </section>
            <section className="panel metric-card">
              <span className="eyebrow">短期观察 · 7 日</span>
              <h2>收益与成交额变化</h2>
              <span className="large-value">—</span>
              <p>需要相同采样口径的有效历史</p>
            </section>
            <section className="panel metric-card question-card">
              <span className="eyebrow">待验证的问题</span>
              <h2>{asset.question}</h2>
              <Link href={`/assets/${asset.slug}?view=long`} className="text-link">
                查看核心证据 →
              </Link>
            </section>
          </div>
          <section className="panel">
            <EmptyState
              title="图表从真实数据开始"
              description="上方已展示最新快照；完整历史图表与核心基本面窗口仍在建设，暂不把少量采样连成趋势。"
              href="/data-health"
              linkText="查看数据状态"
            />
          </section>
        </>
      )}
      {view === 'long' && (
        <section className="panel">
          <div className="section-heading">
            <div>
              <h2>三组长期核心</h2>
              <p>按研究问题组织数据，不以易取得的指标替代核心证据。</p>
            </div>
          </div>
          {asset.groups.map((group, index) => (
            <article className="group-row" key={group.title}>
              <span className="group-number">0{index + 1}</span>
              <div>
                <h3>{group.title}</h3>
                <p>{group.description}</p>
              </div>
              <SourceGap />
            </article>
          ))}
        </section>
      )}
      {view === 'short' && (
        <section className="panel">
          <EmptyState
            title="短期窗口尚未形成"
            description="概览已展示供应商报告的涨跌幅及部分合约数据。本地可复算的收益、成交额快照比较与实现波动率仍需完整历史样本。"
            href="/data-health"
            linkText="查看覆盖状态"
          />
        </section>
      )}
      {view === 'research' && (
        <section className="panel">
          <EmptyState
            title={`记录与回看 ${asset.symbol} 研究`}
            description="在研究页选择固定证据、保存判断并回看历史版本。"
            href={`/research?asset=${asset.slug}`}
            linkText="打开研究笔记"
          />
        </section>
      )}
    </>
  );
}
