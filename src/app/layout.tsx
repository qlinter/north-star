import type { Metadata } from 'next';
import { Shell } from '../components/shell';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'NorthStar · Personal Crypto Research OS', template: '%s · NorthStar' },
  description: '查看标的行情，按核心指标寻找外部数据来源与阅读说明。',
};
export const runtime = 'nodejs';
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
