import { AssetList } from '../../components/asset-list';
import { PageHeading } from '../../components/ui';
export const metadata = { title: '标的' };
export default function Assets() {
  return (
    <>
      <PageHeading eyebrow="ASSET LIBRARY" title="标的研究" />
      <AssetList />
    </>
  );
}
