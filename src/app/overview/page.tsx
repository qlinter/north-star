import Link from 'next/link';
import { PageHeading } from '../../components/ui';
import { FeedBoard, SourceStatus } from '../../components/feed-board';
export const metadata = { title: '总览' };
export default function Overview() {
  return (
    <>
      <PageHeading
        eyebrow="RESEARCH OVERVIEW"
        title="市场变化，在这里汇合。"
        description="筛选五币行情、杠杆风险与链上资金，先看事实，再回到来源。"
        action={
          <Link className="button" href="/tracking">
            管理跟踪 →
          </Link>
        }
      />
      <FeedBoard />
      <SourceStatus />
      <div className="notice">
        已支持最新数据观察、固定证据和版本化笔记。完整历史图表、核心基本面组与模型研究仍在开发，最新值不替代完整研究窗口。
      </div>
    </>
  );
}
