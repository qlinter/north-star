'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from './icon';

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <>
      <a className="skip-link" href="#main">
        跳至主要内容
      </a>
      <header className="site-header">
        <Link className="brand" href="/overview" aria-label="Northstar 总览">
          <span className="brand-mark">
            <Icon name="star" size={25} />
          </span>
          <span>
            northstar<span className="brand-caption">数据聚合指引中心</span>
          </span>
        </Link>
        <nav className="primary-nav" aria-label="主导航">
          {[
            ['/overview', '总览'],
            ['/assets', '标的'],
          ].map(([href, title]) => (
            <Link
              href={href}
              key={href}
              aria-current={pathname.startsWith(href) ? 'page' : undefined}
            >
              {title}
            </Link>
          ))}
        </nav>
        <div className="header-actions">
          <Link className="status-link" href="/data-health">
            <span className="status-dot" />
            数据状态
          </Link>
          <Link className="icon-button settings-link" href="/settings" aria-label="设置">
            <Icon name="sliders" />
          </Link>
        </div>
      </header>
      <div className="workspace">
        <main id="main">{children}</main>
        <footer>
          <span>Northstar · 从核心问题出发，找到数据来源</span>
          <span>
            行情与指标指引 <span className="footer-dot">·</span> USD{' '}
            <span className="footer-dot">·</span> Asia/Shanghai
          </span>
        </footer>
      </div>
    </>
  );
}
