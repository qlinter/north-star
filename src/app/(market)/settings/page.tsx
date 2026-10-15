import { SourceStatus } from '../../../components/market/source-status';
import { getDataDiagnostics } from '../../../server/data-diagnostics';
import { PageHeading } from '../../../components/ui';
export const metadata = { title: '设置' };
export default function Settings() {
  return (
    <>
      <PageHeading
        eyebrow="WORKSPACE SETTINGS"
        title="工作台设置"
        description="查看数据连接、更新状态与运行记录。"
      />
      <SourceStatus initial={getDataDiagnostics()} />
    </>
  );
}
