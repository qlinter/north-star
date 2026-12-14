import { StoragePanel } from '../../../components/market/storage-panel';
import { readStorageOverview } from '../../../server/storage';
import { SourceStatus } from '../../../components/market/source-status';
import { getDataDiagnostics } from '../../../server/data-diagnostics';
import { PageHeading } from '../../../components/ui';
import { ContentMaintenance } from '../../../components/market/content-maintenance';
import { readContentMaintenance } from '../../../server/content-maintenance';
export const metadata = { title: '设置' };
export default async function Settings() {
  const [maintenance, storage] = await Promise.all([
    readContentMaintenance(),
    readStorageOverview(),
  ]);
  return (
    <>
      <PageHeading title="工作台设置" />
      <SourceStatus initial={getDataDiagnostics()} />
      <StoragePanel initial={storage} />
      <ContentMaintenance report={maintenance} />
    </>
  );
}
