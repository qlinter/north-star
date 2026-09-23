import { PageHeading } from '../../components/ui';
import { RefreshBar } from '../../components/market/refresh-bar';
import { SourceStatus } from '../../components/market/source-status';
import { getHealth } from '../../server/health';
export const metadata = { title: '数据状态' };
export default function DataHealth() {
  const health = getHealth();
  return (
    <>
      <PageHeading
        eyebrow="DATA HEALTH"
        title="知道数据，也知道边界。"
        description="这里只显示首页行情的采集状态；标的页外链由对应网站更新。"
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
          <p>仅运行行情主备任务；后台随应用启动，关闭网页继续执行</p>
        </section>
      </div>
      <SourceStatus detailed />
      <div className="notice">
        历史观测、证据和笔记仍保留。历史回填、链上与合约指标的自动采集已暂停；标的页提供外部数据入口。
      </div>
    </>
  );
}
