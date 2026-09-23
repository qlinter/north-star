import Link from 'next/link';
import type { AssetConfig } from '../../config/assets';
import { metricGuides, guideReviewedAt } from '../../config/metric-guide';
import { AssetIdentity } from '../ui';

export function AssetGuide({ asset }: { asset: AssetConfig }) {
  const metrics = metricGuides[asset.slug];
  return (
    <>
      <Link className="breadcrumb" href="/assets">
        ← 全部标的
      </Link>
      <div className="guide-heading">
        <AssetIdentity asset={asset} />
        <h1>
          {asset.question.split(/(?<=，)/).map((phrase, index) => (
            <span className="guide-title-phrase" key={index}>
              {phrase}
            </span>
          ))}
        </h1>
        <p>从核心问题出发，前往数据来源；展开说明，了解指标的含义与边界。</p>
        <span className="subtle-label">
          {metrics.length} 项核心指标 · 3 组观察视角 · 入口整理于 {guideReviewedAt}
        </span>
      </div>
      <nav className="guide-jump" aria-label="核心指标分组">
        {asset.groups.map((group, i) => (
          <a key={group.title} href={`#group-${i + 1}`}>
            {String(i + 1).padStart(2, '0')} · {group.title}
          </a>
        ))}
      </nav>
      {asset.groups.map((group, i) => (
        <section
          className="guide-group"
          id={`group-${i + 1}`}
          key={group.title}
          aria-labelledby={`group-title-${i + 1}`}
        >
          <div className="section-heading">
            <div>
              <h2 id={`group-title-${i + 1}`}>{group.title}</h2>
              <p>{group.description}</p>
            </div>
            <span className="subtle-label">0{i + 1}</span>
          </div>
          <div className="guide-grid">
            {metrics
              .filter((metric) => metric.group === i + 1)
              .map((metric) => (
                <article className="panel guide-card" id={`metric-${metric.key}`} key={metric.key}>
                  <div className="guide-intro">
                    <h3>{metric.title}</h3>
                    <p className="guide-purpose">{metric.purpose}</p>
                  </div>
                  <ul className="guide-links">
                    {metric.links.map((source) => (
                      <li key={source.url}>
                        <a href={source.url} target="_blank" rel="noopener noreferrer">
                          {source.label} <span aria-hidden="true">↗</span>
                          <span className="sr-only">（在新标签页打开）</span>
                        </a>
                        <p>{source.note}</p>
                      </li>
                    ))}
                  </ul>
                  <details className="guide-explanation">
                    <summary>指标详解：定义、读法与局限</summary>
                    <dl>
                      <div>
                        <dt>它衡量什么</dt>
                        <dd>{metric.definition}</dd>
                      </div>
                      <div>
                        <dt>如何观察</dt>
                        <dd>{metric.reading}</dd>
                      </div>
                      <div>
                        <dt>容易误读的地方</dt>
                        <dd>{metric.caution}</dd>
                      </div>
                    </dl>
                  </details>
                </article>
              ))}
          </div>
        </section>
      ))}
      <p className="guide-footnote">
        外站按各自口径和节奏更新。入口整理日期不代表数据更新时间；访问范围以来源页面为准。
      </p>
    </>
  );
}
