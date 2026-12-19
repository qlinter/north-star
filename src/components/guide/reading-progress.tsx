'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLibrary } from './library';
import { Icon } from '../icon';
import type { AssetConfig } from '../../config/assets';
type Metric = { key: string; title: string; group: number };
export function ReadingProgress({
  asset,
  metrics,
  children,
}: {
  asset: AssetConfig;
  metrics: Metric[];
  children: ReactNode;
}) {
  const { progress, save, temporary } = useLibrary();
  const { slug, groups } = asset;
  const { last, read, followed } = progress[slug];
  const resume = metrics.find((m) => m.key === last);
  const [active, setActive] = useState('');
  const directory = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const wide = matchMedia('(min-width: 961px)');
    const resize = () => {
      if (directory.current) directory.current.open = wide.matches;
    };
    resize();
    const anchors = metrics.map((m) => document.getElementById('metric-' + m.key));
    let frame = 0;
    const update = () => {
      frame = 0;
      const current = anchors.findLast(
        (node) => node && node.getBoundingClientRect().top <= Math.min(innerHeight * 0.35, 220),
      );
      setActive(current?.id ?? '');
    };
    const scroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    scroll();
    wide.addEventListener('change', resize);
    window.addEventListener('scroll', scroll, { passive: true });
    return () => {
      wide.removeEventListener('change', resize);
      window.removeEventListener('scroll', scroll);
      cancelAnimationFrame(frame);
    };
  }, [metrics]);
  return (
    <div className="guide-layout">
      <aside className="reading-progress panel">
        <details ref={directory}>
          <summary>
            指标目录{' '}
            <span>
              已读 {read.length}/{metrics.length} · 关注 {followed.length}
            </span>
          </summary>
          <progress
            className="reading-meter"
            value={read.length}
            max={metrics.length}
            aria-label={asset.symbol + ' 已读指标'}
          />
          <nav className="guide-jump" aria-label="指标目录">
            {groups.map((group, i) => (
              <div key={group}>
                <a className="group-link" href={'#group-' + (i + 1)}>
                  {group}
                </a>
                {metrics
                  .filter((m) => m.group === i + 1)
                  .map(({ key, title }) => (
                    <a
                      key={key}
                      aria-current={active === 'metric-' + key ? 'location' : undefined}
                      href={'#metric-' + key}
                      onClick={() => save(slug, key)}
                    >
                      <span className="metric-name">{title}</span>
                      <span className="metric-state">
                        {read.includes(key) && (
                          <span title="已读">
                            <Icon name="check" size={14} />
                          </span>
                        )}
                        {followed.includes(key) && (
                          <span title="已关注">
                            <Icon name="follow" size={14} />
                          </span>
                        )}
                      </span>
                    </a>
                  ))}
              </div>
            ))}
            <a className="group-link" href="#asset-information">
              基础资料与事件
            </a>
          </nav>
        </details>
        {resume && <a href={'#metric-' + last}>续读 · {resume.title}</a>}
        {temporary && <span role="status">浏览器无法保存进度，当前页仍可使用。</span>}
      </aside>
      <div className="guide-content">{children}</div>
    </div>
  );
}
export function ReadingActions({
  asset,
  metric,
  title,
}: {
  asset: string;
  metric: string;
  title: string;
}) {
  const { progress, save } = useLibrary();
  const { followed, read, last } = progress[asset];
  const actions = [
    ['follow', 'followed', followed.includes(metric), '关注', '取消关注'],
    ['check', 'read', read.includes(metric), '标为已读', '标为未读'],
    ['bookmark', undefined, last === metric, '下次从这里读', '已记住位置'],
  ] as const;
  return (
    <div className="reading-actions" role="group" aria-label={title + '阅读标记'}>
      {actions.map(([icon, list, pressed, off, on]) => (
        <button
          key={icon}
          type="button"
          title={pressed ? on : off}
          aria-label={off}
          aria-pressed={pressed}
          onClick={() => save(asset, metric, list)}
        >
          <Icon name={icon} size={17} />
        </button>
      ))}
    </div>
  );
}
