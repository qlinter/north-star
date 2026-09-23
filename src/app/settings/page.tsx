import Link from 'next/link';
import { PageHeading } from '../../components/ui';
import { Icon } from '../../components/icon';
export const metadata = { title: '设置' };
export default function Settings() {
  return (
    <>
      <PageHeading
        eyebrow="WORKSPACE SETTINGS"
        title="让工作台按你的方式运行。"
        description="管理首页行情连接，查看指标范围与保留的研究记录。"
      />
      <div className="settings-grid">
        {[
          ['/tracking', '跟踪配置', '查看五币研究范围与显示口径。'],
          ['/data-health', '数据状态', '查看存储、采集与尚未解决的缺口。'],
          ['/settings/data', '数据连接', '查看公开数据源、可选 API Key 和刷新节奏。'],
          ['/research', '历史研究记录', '查看此前保存的笔记与固定证据；核心数据采集已暂停。'],
        ].map(([href, title, description]) => (
          <Link className="panel settings-card" href={href} key={href}>
            <Icon name="sliders" />
            <h2>{title}</h2>
            <p>{description}</p>
            <span className="text-link">
              打开 <Icon name="arrow" size={16} />
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
