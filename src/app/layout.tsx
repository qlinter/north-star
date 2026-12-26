import type { Metadata } from 'next';
import { DraftProvider } from '../components/journal/use-journal-draft';
import { Shell } from '../components/shell';
import './globals.css';
import './market.css';
import './workspace.css';
import './guide.css';
import { researchIndex } from '../config/research-index';
import { LibraryProvider } from '../components/guide/library';

export const metadata: Metadata = {
  title: { default: 'NorthStar · 个人研究工作台', template: '%s · NorthStar' },
  icons: { icon: '/northstar.svg' },
  description: '查看标的行情，按核心指标寻找外部数据来源与阅读说明。',
};
export const runtime = 'nodejs';
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{for(const key of ['theme','rail']){const value=localStorage.getItem('northstar.'+key);if(value)document.documentElement.dataset[key]=value}}catch{}",
          }}
        />
      </head>
      <body>
        <LibraryProvider items={researchIndex}>
          <DraftProvider>
            <Shell>{children}</Shell>
          </DraftProvider>
        </LibraryProvider>
      </body>
    </html>
  );
}
