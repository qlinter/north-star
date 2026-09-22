import { assets } from '../../config/assets';
import { AssetList } from '../../components/asset-list';
import { PageHeading } from '../../components/ui';
export const metadata = { title: '标的' };
export default function Assets() {
  return (
    <>
      <PageHeading
        eyebrow="CORE ASSETS"
        title="持续跟踪，保持自己的问题。"
        description="从共同的量价背景，进入每个标的独有的长期逻辑。"
      />
      <AssetList assets={assets} />
    </>
  );
}
