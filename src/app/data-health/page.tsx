import { PageHeading } from '../../components/ui';
import { RefreshBar, SourceStatus } from '../../components/feed-board';
import { getHealth } from '../../server/health';
export const metadata = { title: '数据状态' };
export default function DataHealth() {
  const health = getHealth();
  return (
    <>
      <PageHeading
        eyebrow="DATA HEALTH"
        title="知道数据，也知道边界。"
        description="每个来源独立更新；旧值保留原时间，失败和权限缺口始终可见。"
      />
      <RefreshBar />
      <div className="metric-cards">
        <section className="panel metric-card">
          <span>已保存观测版本</span>
          <span className="large-value">{health.observations}</span>
          <p>含历史采样和修订，不等于有效核心指标数</p>
        </section>
        <section className="panel metric-card">
          <span>本地存储</span>
          <h2>{health.storage.state === 'ready' ? '已初始化' : '需要检查'}</h2>
          <p>{health.storage.message}</p>
        </section>
        <section className="panel metric-card">
          <span>更新策略</span>
          <h2>行情 5 分钟</h2>
          <p>链上每小时检查；后台随应用启动，关闭网页继续执行</p>
        </section>
      </div>
      <SourceStatus detailed />
      <div className="notice">
        已保存观测修订、所选证据快照和笔记版本，项目内备份恢复已验证。图表回填、逐绑定到期完整率、完整窗口快照及独立备份验收尚未完成。公开页面链接不计作数值覆盖。
      </div>
    </>
  );
}
