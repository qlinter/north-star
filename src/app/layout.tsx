import type { Metadata } from 'next';
import { Shell } from '../components/shell';
import { DataProvider } from '../components/data-provider';
import { csrfToken, guideDashboard, withFeedDatabase } from '../server/db/feeds';
import type { Dashboard } from '../shared/dashboard';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Northstar · 数据聚合指引中心', template: '%s · Northstar' },
  description: '查看五币行情，按核心指标寻找外部数据来源与阅读说明。',
};
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export default function RootLayout({ children }: { children: React.ReactNode }) {
  let initial: Dashboard | null = null;
  let token = '';
  try {
    const result = withFeedDatabase((db) => ({ data: guideDashboard(db), token: csrfToken(db) }));
    initial = result.data;
    token = result.token;
  } catch {
    /* Keep navigation available when local storage needs attention. */
  }
  return (
    <html lang="zh-CN">
      <body>
        <DataProvider initial={initial} token={token}>
          <Shell>{children}</Shell>
        </DataProvider>
      </body>
    </html>
  );
}
