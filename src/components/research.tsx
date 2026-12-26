'use client';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { assets } from '../config/assets';
import { researchTopics } from '../config/research-topics';
import { useLibrary, matchesMetric } from './guide/library';
import { AssetIdentity, AssetIcon, PageHeading } from './ui';
import { SourceReview } from './guide/source-review';
import { ExternalLink } from './external-link';
import { Icon } from './icon';

export function Research() {
  const params = useSearchParams();
  const { items, progress } = useLibrary();
  const requestedAssets = params.get('assets')?.split(',');
  const selected = assets.filter((a) => requestedAssets?.includes(a.slug)).map((a) => a.slug);
  const followed = params.get('view') === 'followed';
  const query = params.get('q') || '';
  function change(patch: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    window.history.replaceState(null, '', next.size ? '/topics?' + next : '/topics');
  }
  const matches = items.filter(
    (item) =>
      (!selected.length || selected.includes(item.slug)) &&
      (!followed || progress[item.slug].followed.includes(item.key)) &&
      matchesMetric(item, query),
  );
  const options = researchTopics.map((topic) => {
    const rows = matches.filter((item) => item.topics.includes(topic.id));
    const count = new Set(rows.map((item) => item.slug)).size;
    return { ...topic, rows, count, shared: selected.length >= 2 && count === selected.length };
  });
  const current =
    options.find((o) => o.id === params.get('topic') && o.count) ||
    options.find((o) => o.shared) ||
    options.find((o) => o.count);
  const showAll = followed && !params.get('topic');
  const visible = showAll ? matches : (current?.rows ?? []);
  return (
    <>
      <div className="section-bar research-heading">
        <PageHeading
          title="主题研究"
          description={researchTopics.length + ' 个主题 · ' + items.length + ' 项指标'}
        />
        <Link
          href={selected.length === 1 ? '/research?asset=' + selected[0] : '/research'}
          className="button"
          prefetch={false}
        >
          研究笔记 →
        </Link>
        <div className="segmented">
          <button aria-pressed={!followed} onClick={() => change({ view: '', topic: '' })}>
            <Icon name="stack" size={15} />
            按主题
          </button>
          <button aria-pressed={followed} onClick={() => change({ view: 'followed', topic: '' })}>
            <Icon name="follow" size={15} />
            我的关注 · {items.filter((i) => progress[i.slug].followed.includes(i.key)).length}
          </button>
        </div>
      </div>
      <div className="research-filter">
        <div className="chip-filter" role="group" aria-label="按标的筛选">
          <button aria-pressed={!selected.length} onClick={() => change({ assets: '', topic: '' })}>
            全部
          </button>
          {assets.map((asset) => {
            const { slug, symbol } = asset;
            return (
              <button
                key={slug}
                aria-pressed={selected.includes(slug)}
                onClick={() =>
                  change({
                    assets: (selected.includes(slug)
                      ? selected.filter((s) => s !== slug)
                      : [...selected, slug]
                    ).join(','),
                    topic: '',
                  })
                }
              >
                <AssetIcon asset={asset} size={18} />
                {symbol}
              </button>
            );
          })}
        </div>
        <label className="search-field">
          <Icon name="search" size={17} />
          <input
            aria-label="筛选指标"
            type="search"
            placeholder="筛选指标、术语或来源"
            value={query}
            onChange={(e) => change({ q: e.target.value, topic: '' })}
          />
        </label>
      </div>
      <div className="topic-layout">
        <nav className="panel topic-list" aria-label="研究主题">
          <strong>
            {selected.length >= 2 ? '对比研究 · ' + selected.length + ' 个标的' : '研究主题'}
          </strong>
          {followed && (
            <button aria-pressed={showAll} onClick={() => change({ topic: '' })}>
              全部关注 <small>{matches.length}</small>
            </button>
          )}
          {options.map((o) => (
            <button
              key={o.id}
              disabled={!o.count}
              aria-pressed={!showAll && current === o}
              onClick={() => change({ topic: o.id })}
            >
              {o.name}
              <small>{o.shared ? '共同' : o.count ? o.count + ' 个' : '—'}</small>
            </button>
          ))}
        </nav>
        <section className="topic-results" aria-label="研究指标">
          {!visible.length ? (
            <div className="panel empty-state">
              <h2>
                {followed && !selected.length && !query ? '还没有关注指标' : '没有匹配的指标'}
              </h2>
              {followed && !selected.length && !query && <p>在指标旁点击星标即可关注。</p>}
              <Link className="text-link" href="/topics">
                浏览全部主题
              </Link>
            </div>
          ) : (
            <>
              <div className="topic-intro" aria-live="polite">
                <small>
                  {showAll ? '我的关注' : current?.name} · {visible.length} 项指标
                </small>
                {showAll ? (
                  <h2>已关注的指标</h2>
                ) : (
                  <>
                    <h2>{current?.question}</h2>
                    <p>{current?.focus}</p>
                  </>
                )}
              </div>
              <div className="topic-grid">
                {assets.map((asset) => {
                  const metrics = visible.filter((i) => i.slug === asset.slug);
                  if (!metrics.length) return null;
                  return (
                    <article className="panel topic-group" key={asset.slug}>
                      <Link
                        href={'/assets/' + asset.slug}
                        aria-label={'查看 ' + asset.symbol + ' 完整指南'}
                      >
                        <AssetIdentity asset={asset} />
                        <Icon name="arrow" size={17} />
                      </Link>
                      {metrics.map((item) => (
                        <div className="topic-metric" key={item.key}>
                          <h3>
                            <Link href={item.href}>{item.title}</Link>
                          </h3>
                          <p>{item.purpose}</p>
                          {item.links.map((l) => (
                            <div className="topic-source" key={l.url}>
                              <ExternalLink href={l.url}>{l.label}</ExternalLink>
                              <SourceReview checked={l.checked} pending={l.pending} compact />
                            </div>
                          ))}
                        </div>
                      ))}
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
