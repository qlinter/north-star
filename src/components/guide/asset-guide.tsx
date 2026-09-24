'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { AssetConfig } from '../../config/assets';
import { metricGuides, guideReviewedAt } from '../../config/metric-guide';
import { matchesGuideQuery } from '../../shared/guide-search';
import { AssetIdentity } from '../ui';
import { clearGuideFavorites, toggleGuideFavorite, useGuideFavorites } from './guide-preferences';

export function AssetGuide({ asset }: { asset: AssetConfig }) {
  const metrics = metricGuides[asset.slug];
  const [query, setQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const favorites = useGuideFavorites();
  const visible = metrics.filter(
    (metric) =>
      (!onlyFavorites || favorites.includes(`${asset.slug}:${metric.key}`)) &&
      matchesGuideQuery(query, asset, metric),
  );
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
        <span className="subtle-label">
          {metrics.length} 项核心指标 · 公开可查看 · 复核于 {guideReviewedAt}
        </span>
      </div>
      <div className="guide-controls guide-page-controls">
        <label className="guide-search">
          <span className="sr-only">搜索当前标的的核心指标</span>
          <input
            data-guide-search
            type="search"
            value={query}
            placeholder={`搜索 ${asset.symbol} 指标`}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label className="guide-filter">
          <input
            type="checkbox"
            checked={onlyFavorites}
            onChange={(event) => setOnlyFavorites(event.target.checked)}
          />
          只看收藏
        </label>
        {favorites.length > 0 && (
          <button className="guide-reset" type="button" onClick={clearGuideFavorites}>
            清空收藏
          </button>
        )}
        <span className="subtle-label">
          {visible.length} / {metrics.length} 项
        </span>
      </div>
      <nav className="guide-jump" aria-label="核心指标分组">
        {asset.groups.map(
          (group, i) =>
            visible.some((metric) => metric.group === i + 1) && (
              <a key={group} href={`#group-${i + 1}`}>
                {String(i + 1).padStart(2, '0')} · {group}
              </a>
            ),
        )}
      </nav>
      {!visible.length && (
        <p className="guide-no-results">没有匹配的指标。试试更短的关键词，或关闭“只看收藏”。</p>
      )}
      {asset.groups.map(
        (group, i) =>
          visible.some((metric) => metric.group === i + 1) && (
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
                {visible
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
                          <button
                            type="button"
                            className="guide-favorite"
                            aria-pressed={favorites.includes(`${asset.slug}:${metric.key}`)}
                            aria-label={`${favorites.includes(`${asset.slug}:${metric.key}`) ? '取消收藏' : '收藏'}${metric.title}`}
                            onClick={() =>
                              toggleGuideFavorite(`${asset.slug}:${metric.key}`, favorites)
                            }
                          >
                            {favorites.includes(`${asset.slug}:${metric.key}`)
                              ? '★ 已收藏'
                              : '☆ 收藏'}
                          </button>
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
      <p className="guide-footnote">复核时均可免费查看；复核日期不代表数据更新时间。</p>
    </>
  );
}
