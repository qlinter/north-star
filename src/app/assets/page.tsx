import { assets } from '../../config/assets';
import { AssetList } from '../../components/asset-list';
export const metadata = { title: '标的' };
export default function Assets() {
  return <AssetList assets={assets} />;
}
