import { ReadingProgress, ReadingActions } from './reading-progress';
import Link from 'next/link';
import type { AssetConfig } from '../../config/assets';
import { metricGuides } from '../../config/metric-guide';
import { AssetIdentity } from '../ui';
import { AssetInformation } from './asset-info';
import { SourceLinks } from './source-links';
import { Icon } from '../icon';
import { MetricExplanation } from './metric-explanation';
import { ReadingOrder } from './reading-order';
import { CopyMetricLink } from './copy-metric-link';

export function AssetGuide({ asset }: { asset: AssetConfig }) {
  const metrics = metricGuides[asset.slug];
  return (
    <>
      <div className="guide-heading">
        <div className="guide-heading-row">
          <div className="guide-identity">
            <AssetIdentity asset={asset} />
            <span>
              {asset.category} · {metrics.length} 项指标
            </span>
          </div>
          <Link
            className="asset-back-link"
            href="/assets"
            aria-label="返回全部标的"
            title="返回全部标的"
          >
            <Icon name="back-list" size={20} />
            <span>返回全部标的</span>
          </Link>
        </div>
        <Link
          className="text-link journal-entry"
          prefetch={false}
          href={'/research?asset=' + asset.slug}
        >
          记下判断 · {asset.symbol} 笔记 →
        </Link>
        <h1>
          {asset.question.split(/(?<=，)/).map((phrase, index) => (
            <span className="guide-title-phrase" key={index}>
              {phrase}
            </span>
          ))}
        </h1>
      </div>
      <ReadingOrder asset={asset.slug} metrics={metrics} />

      <ReadingProgress
        key={asset.slug}
        asset={asset}
        metrics={metrics.map(({ key, title, group }) => ({ key, title, group }))}
      >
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
                  <span className="subtle-label" aria-hidden="true">
                    0{i + 1}
                  </span>
                </div>
                <div className="guide-grid">
                  {metrics
                    .filter((metric) => metric.group === i + 1)
                    .map((metric) => (
                      <article
                        className="panel guide-card"
                        id={`metric-${metric.key}`}
                        tabIndex={-1}
                        aria-labelledby={`metric-${metric.key}-title`}
                        key={metric.key}
                      >
                        <div className="guide-intro">
                          <div className="guide-title-row">
                            <h3 id={`metric-${metric.key}-title`}>{metric.title}</h3>
                            <div className="metric-tools">
                              <ReadingActions
                                asset={asset.slug}
                                metric={metric.key}
                                title={metric.title}
                              />
                              <CopyMetricLink metric={metric.key} title={metric.title} />
                            </div>
                          </div>
                          <p className="guide-purpose">{metric.purpose}</p>
                        </div>
                        <SourceLinks links={metric.links} />
                        <Link
                          href={
                            '/research?asset=' +
                            asset.slug +
                            '&metric=' +
                            encodeURIComponent(metric.key)
                          }
                          prefetch={false}
                          aria-label={'把「' + metric.title + '」带入笔记'}
                          className="journal-entry"
                        >
                          带入笔记 →
                        </Link>
                        <MetricExplanation asset={asset.slug} metric={metric} />
                      </article>
                    ))}
                </div>
              </section>
            ),
        )}
        <AssetInformation asset={asset} />
      </ReadingProgress>
    </>
  );
}
