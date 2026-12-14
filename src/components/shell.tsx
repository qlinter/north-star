'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef, useEffect, useState } from 'react';
import { appVersion } from '../shared/version';
import { Icon } from './icon';
import { QuickSearch } from './quick-search';

const themes = [
  ['system', '跟随系统'],
  ['light', '浅色'],
  ['dark', '深色'],
] as const;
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
          <span className="brand-mark">
            <Icon name="star" size={23} />
          </span>
          <span>NorthStar</span>
        </Link>
        <button
          className="search-launch"
          aria-label="搜索标的、指标和主题"
          title="搜索 (Ctrl / ⌘ K)"
          onClick={() => dialog.current?.showModal()}
        >
          <Icon name="search" size={17} />
          <span>搜索</span>
          <kbd>Ctrl K</kbd>
        </button>
        <nav className="primary-nav" aria-label="主导航">
          {routes.map(([href, title, icon]) => (
            <Link
              href={href}
              prefetch={false}
              key={href}
              aria-current={pathname.startsWith(href) ? 'page' : undefined}
              title={title}
              aria-label={title}
            >
              <Icon name={icon} size={19} />
              <span>{title}</span>
            </Link>
          ))}
        </nav>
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
        <main id="main">{children}</main>
        <footer>
          <span>NorthStar v{appVersion}</span>
        </footer>
      </div>
    </>
  );
}
