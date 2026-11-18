'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { appVersion } from '../shared/version';
import { Icon } from './icon';

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <>
      <a className="skip-link" href="#main">
        跳至主要内容
      </a>
      <header className="site-header">
        <Link className="brand" href="/overview" prefetch={false} aria-label="NorthStar 总览">
          <span className="brand-mark">
            <Icon name="star" size={25} />
          </span>
          <span>
            NorthStar<span className="brand-caption">CRYPTO RESEARCH WORKSPACE</span>
          </span>
        </Link>
        <nav className="primary-nav" aria-label="主导航">
          {[
            ['/overview', '总览'],
            ['/assets', '标的'],
          ].map(([href, title]) => (
            <Link
              href={href}
              prefetch={false}
              key={href}
              aria-current={pathname.startsWith(href) ? 'page' : undefined}
            >
              <Icon name={href === '/overview' ? 'chart' : 'grid'} size={16} />
              {title}
            </Link>
          ))}
        </nav>
        <div className="header-actions">
          <Link
            className="icon-button settings-link"
            href="/settings"
            prefetch={false}
            aria-label="设置"
            aria-current={pathname.startsWith('/settings') ? 'page' : undefined}
          >
            <Icon name="sliders" />
            <span>设置</span>
          </Link>
        </div>
      </header>
      <div className="workspace">
        <main id="main">{children}</main>
        <footer>
          <span>NorthStar v{appVersion}</span>
          <span className="footer-caption">独立思考，循证研究。</span>
        </footer>
      </div>
    </>
  );
}
