'use client';
import { useState, type RefObject } from 'react';
import Link from 'next/link';
import { assets } from '../config/assets';
import { researchTopics } from '../config/research-topics';
import { matchesMetric, useLibrary } from './guide/library';
import { Icon } from './icon';
export function QuickSearch({ dialog }: { dialog: RefObject<HTMLDialogElement | null> }) {
  const [query, setQuery] = useState('');
  const { items } = useLibrary();
  const search = query.trim().toLowerCase();
  const results = [
    ...assets.map((a) => ({
      label: a.symbol === a.name ? a.symbol : a.symbol + ' · ' + a.name,
      kind: '标的',
      href: '/assets/' + a.slug,
    })),
    ...researchTopics.map((t) => ({ label: t.name, kind: '主题', href: '/topics?topic=' + t.id })),
    { label: '研究笔记与复盘', kind: '工具', href: '/research' },
  ].filter((r) => r.label.toLowerCase().includes(search));
  if (search)
    for (const item of items)
      if (matchesMetric(item, search))
        results.push({ label: item.title, kind: item.slug.toUpperCase(), href: item.href });
  return (
    <dialog
      className="quick-search"
      aria-label="全局搜索"
      ref={dialog}
      onClose={() => setQuery('')}
      onClick={(e) => {
        if (e.target === e.currentTarget) dialog.current?.close();
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        const links = Array.from(e.currentTarget.querySelectorAll('a'));
        const index = links.findIndex((a) => a === document.activeElement);
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) links[0]?.click();
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const to = index + (e.key === 'ArrowDown' ? 1 : -1);
          if (to < 0) e.currentTarget.querySelector('input')?.focus();
          else links[to]?.focus();
        }
      }}
    >
      <div>
        <div className="search-field">
          <Icon name="search" />
          <input
            autoFocus
            type="search"
            aria-label="搜索关键词"
            placeholder="搜索标的、指标、术语、主题、来源或笔记入口"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button aria-label="关闭搜索" onClick={() => dialog.current?.close()}>
            <Icon name="close" size={17} />
          </button>
        </div>
        <div className="search-results" key={search}>
          {!results.length && <p>未找到相关内容，请更换关键词。</p>}
          {results.map((r) => (
            <Link
              key={r.href}
              href={r.href}
              prefetch={false}
              onClick={() => dialog.current?.close()}
            >
              <small>{r.kind}</small>
              <span>{r.label}</span>
              <Icon name="enter" size={16} />
            </Link>
          ))}
        </div>
        <div className="search-hints">
          <span role="status">{results.length} 个结果</span>
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> 选择
          </span>
          <span>
            <kbd>Enter</kbd> 打开
          </span>
          <span>
            <kbd>Esc</kbd> 关闭
          </span>
        </div>
      </div>
    </dialog>
  );
}
