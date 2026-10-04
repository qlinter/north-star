import Link from 'next/link';
import type { AssetConfig } from '../../config/assets';
import { metricGuides } from '../../config/metric-guide';
import { AssetIdentity } from '../ui';
import { AssetInformation } from './asset-info';

export function AssetGuide({ asset }: { asset: AssetConfig }) {
  const metrics = metricGuides[asset.slug];
  return (
    <>
      <div className="guide-heading">
        <div className="guide-heading-row">
          <AssetIdentity asset={asset} />
          <Link className="breadcrumb" href="/assets">
            ← 全部标的
          </Link>
        </div>
        <h1>
          {asset.question.split(/(?<=，)/).map((phrase, index) => (
            <span className="guide-title-phrase" key={index}>
              {phrase}
            </span>
          ))}
        </h1>
      </div>
      <AssetInformation asset={asset} />
      <nav className="guide-jump" aria-label="核心指标分组">
        {asset.groups.map(
          (group, i) =>
            metrics.some((metric) => metric.group === i + 1) && (
              <a key={group} href={`#group-${i + 1}`}>
                {String(i + 1).padStart(2, '0')} · {group}
              </a>
            ),
        )}
      </nav>
      {asset.groups.map(
        (group, i) =>
          metrics.some((metric) => metric.group === i + 1) && (
            <section
              className="guide-group"
              id={`group-${i + 1}`}
              key={group}
              aria-labelledby={`group-title-${i + 1}`}
            >
              <div className="section-heading">
                <div>
                  <h2 id={`group-title-${i + 1}`}>{group}</h2>
                </div>
                <span className="subtle-label">0{i + 1}</span>
              </div>
              <div className="guide-grid">
                {metrics
                  .filter((metric) => metric.group === i + 1)
                  .map((metric) => (
                    <article
                      className="panel guide-card"
                      id={`metric-${metric.key}`}
                      key={metric.key}
                    >
                      <div className="guide-intro">
                        <div className="guide-title-row">
                          <h3>{metric.title}</h3>
                        </div>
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
                        <summary>指标详解</summary>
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
          ),
      )}
    </>
  );
}
