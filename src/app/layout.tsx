import type { Metadata } from 'next';
import { Shell } from '../components/shell';
import { DataProvider } from '../components/data-provider';
import { csrfToken, dashboard, withFeedDatabase } from '../server/db/feeds';
import type { Dashboard } from '../shared/dashboard';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Northstar · 个人投研工作台', template: '%s · Northstar' },
  description: '以可追溯的数据与研究记录，研究长期基本面和短期变化。',
};
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export default function RootLayout({ children }: { children: React.ReactNode }) {
  let initial: Dashboard | null = null;
  let token = '';
  try {
    const result = withFeedDatabase((db) => ({ data: dashboard(db), token: csrfToken(db) }));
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
