import { assets } from '../../config/assets';
import { AssetList } from '../../components/asset-list';
import { PageHeading } from '../../components/ui';
export const metadata = { title: '标的' };
export default function Assets() {
  return (
    <>
      <PageHeading
        eyebrow="CORE ASSETS"
        title="选择标的，从核心问题开始。"
        description="每个标的提供三组核心指标、外部数据入口和可折叠的阅读说明。"
      />
      <AssetList assets={assets} />
    </>
  );
}
