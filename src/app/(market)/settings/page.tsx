import { SourceStatus } from '../../../components/market/source-status';
import { getDataDiagnostics } from '../../../server/data-diagnostics';
import { PageHeading } from '../../../components/ui';
import { ContentMaintenance } from '../../../components/market/content-maintenance';
import { readContentMaintenance } from '../../../server/content-maintenance';
export const metadata = { title: '设置' };
export default async function Settings() {
  const maintenance = await readContentMaintenance();
  return (
    <>
      <PageHeading
        eyebrow="WORKSPACE SETTINGS"
        title="工作台设置"
        description="查看数据连接、更新状态与运行记录。"
      />
      <SourceStatus initial={getDataDiagnostics()} />
      <ContentMaintenance report={maintenance} />
    </>
  );
}
