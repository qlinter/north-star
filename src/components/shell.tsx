'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useRef, useEffect, useState } from 'react';
import { appVersion } from '../shared/version';
import { Icon } from './icon';
import { QuickSearch } from './quick-search';
import { AssetIcon } from './ui';
import { useLibrary } from './guide/library';
import { useAssetOrder } from './asset-order/use-order';
import { useLauncherSession } from './use-launcher-session';

import { useJournalDraft } from './journal/use-journal-draft';
function SessionNotice() {
  const { dirty, storageWarning } = useJournalDraft();
  const pathname = usePathname();
  const [port, setPort] = useState('');
  useEffect(() => {
    if (location.port === '3000') return;
    const frame = requestAnimationFrame(() => setPort(location.port));
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <>
      {dirty && pathname !== '/research' && (
        <Link className="session-notice" href="/research" prefetch={false}>
          有未保存的草稿{storageWarning ? ' · 暂存不可用，请勿关闭标签页' : ''} · 返回草稿 →
        </Link>
      )}
      {port && (pathname === '/settings' || pathname === '/overview') && (
        <p className="session-notice">
          当前端口 {port} · 关注、已读和排序与默认端口 3000 分开保存。
          {pathname === '/overview' && (
            <Link href="/settings#preferences" prefetch={false}>
              迁移偏好 →
            </Link>
          )}
        </p>
      )}
    </>
  );
}
const themes = [
  ['system', '跟随系统'],
  ['light', '浅色'],
  ['dark', '深色'],
] as const;
function GuideShortcuts({ pathname }: { pathname: string }) {
  const { items, progress } = useLibrary();
  const { orderedAssets } = useAssetOrder();
  return (
    <nav className="guide-shortcuts" aria-label="标的指南">
      <div aria-hidden="true">
        <span>标的指南</span>
        <span>已读</span>
      </div>
      {orderedAssets.map((asset) => {
        const href = '/assets/' + asset.slug;
        const read = progress[asset.slug].read.length;
        const total = items.filter((i) => i.slug === asset.slug).length;
        return (
          <Link
            key={asset.id}
            href={href}
            prefetch={false}
            title={asset.name + ' · 已读 ' + read + '/' + total}
            aria-current={pathname === href ? 'page' : undefined}
            aria-label={asset.symbol + ' 指南，已读 ' + read + ' 项，共 ' + total + ' 项'}
          >
            <AssetIcon asset={asset} size={22} />
            <span>{asset.symbol}</span>
            <span className="rail-count">
              {read}/{total}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
const routes = [
  ['/overview', '总览', 'chart'],
  ['/assets', '标的', 'grid'],
  ['/topics', '研究', 'book'],
] as const;
function preference(key: string, value: string) {
  document.documentElement.setAttribute('data-' + key, value);
  try {
    localStorage.setItem('northstar.' + key, value);
  } catch {}
}
export function Shell({ children }: { children: React.ReactNode }) {
  useLauncherSession();
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mode, setMode] = useState(0);
  useEffect(() => {
    const { theme, rail } = document.documentElement.dataset;
    const frame = requestAnimationFrame(() => {
      setMode(
        Math.max(
          0,
          themes.findIndex(([id]) => id === theme),
        ),
      );
      setCollapsed(rail === 'small');
    });
    const open = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        dialog.current?.showModal();
      }
    };
    window.addEventListener('keydown', open);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', open);
    };
  }, []);
  const next = (mode + 1) % themes.length;
  const modeLabel = '当前' + themes[mode][1] + '，切换至' + themes[next][1];
  const railLabel = collapsed ? '展开导航' : '收起导航';
  return (
    <>
      <a className="skip-link" href="#main">
        跳至主要内容
      </a>
      <header className="site-header">
        <Link className="brand" href="/overview" prefetch={false} aria-label="NorthStar 总览">
          <Image
            src="/northstar.svg"
            className="brand-mark"
            alt=""
            width={36}
            height={36}
            unoptimized
          />
          <span>NorthStar</span>
        </Link>
        <button
          className="search-launch"
          aria-label="搜索标的、指标、主题和笔记入口"
          title="搜索 (Ctrl / ⌘ K)"
          onClick={() => dialog.current?.showModal()}
        >
          <Icon name="search" size={17} />
          <span>全局搜索</span>
          <kbd>Ctrl K</kbd>
        </button>
        <nav className="primary-nav" aria-label="主导航">
          {routes.map(([href, title, icon]) => (
            <Link
              href={href}
              prefetch={false}
              key={href}
              aria-current={pathname === href ? 'page' : undefined}
              data-section={
                pathname.startsWith(href + '/') ||
                (href === '/topics' && pathname === '/research') ||
                undefined
              }
              title={title}
              aria-label={title}
            >
              <Icon name={icon} size={19} />
              <span>{title}</span>
            </Link>
          ))}
        </nav>
        <GuideShortcuts pathname={pathname} />
        <div className="header-actions">
          <button
            title={modeLabel}
            aria-label={modeLabel}
            className="theme-toggle"
            onClick={() => {
              setMode(next);
              preference('theme', themes[next][0]);
            }}
          >
            <Icon name={mode === 0 ? 'system' : mode === 1 ? 'sun' : 'moon'} size={18} />
            <span>{themes[mode][1]}</span>
          </button>
          <Link
            className="settings-link"
            href="/settings"
            prefetch={false}
            title="设置"
            aria-label="设置"
            aria-current={pathname.startsWith('/settings') ? 'page' : undefined}
          >
            <Icon name="sliders" size={18} />
            <span>设置</span>
          </Link>
          <button
            className="rail-toggle"
            title={railLabel}
            aria-label={railLabel}
            onClick={() => {
              setCollapsed(!collapsed);
              preference('rail', collapsed ? 'wide' : 'small');
            }}
          >
            <Icon name="panel" size={18} />
            <span>{railLabel}</span>
          </button>
        </div>
      </header>
      <QuickSearch dialog={dialog} />
      <div className="workspace">
        <main id="main">
          <SessionNotice />
          {children}
        </main>
        <footer>
          <span>NorthStar v{appVersion}</span>
          <a href="#main">
            回到顶部 <span aria-hidden="true">↑</span>
          </a>
        </footer>
      </div>
    </>
  );
}
