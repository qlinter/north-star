'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import { Icon } from './icon';

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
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
            northstar<span className="brand-caption">个人投研工作台</span>
          </span>
        </Link>
        <nav className="primary-nav" aria-label="主导航">
          {[
            ['/overview', '总览'],
            ['/assets', '标的'],
            ['/research', '研究'],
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
          <button className="assistant-button" onClick={() => drawer.current?.showModal()}>
            <Icon name="spark" size={17} />
            研究助手
          </button>
        </div>
      </header>
      <div className="workspace">
        <main id="main">{children}</main>
        <footer>
          <span>Northstar · 用证据连接观察与判断</span>
          <span>
            行情与日频研究 <span className="footer-dot">·</span> USD{' '}
            <span className="footer-dot">·</span> Asia/Shanghai
          </span>
        </footer>
      </div>
      <dialog className="assistant-drawer" ref={drawer} aria-labelledby="assistant-title">
        <div className="drawer-header">
          <h2 id="assistant-title">研究助手</h2>
          <button
            className="icon-button"
            aria-label="关闭助手"
            onClick={() => drawer.current?.close()}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="drawer-content">
          <div className="empty-symbol">
            <Icon name="spark" size={30} />
          </div>
          <h3>先让证据准备好</h3>
          <p>接入数据后，可以在这里解释图表、对照长短期变化，并整理待验证的问题。</p>
          <div className="notice">
            DeepSeek 接口已准备。真实模型调用尚未启用，需要完成证据与预算校验。
          </div>
          <Link
            className="button primary"
            href="/settings/model"
            onClick={() => drawer.current?.close()}
          >
            查看模型配置 <Icon name="arrow" size={17} />
          </Link>
        </div>
      </dialog>
    </>
  );
}
