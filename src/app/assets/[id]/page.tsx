import { notFound } from 'next/navigation';
import { assets, findAsset } from '../../../config/assets';
import { AssetGuide } from '../../../components/guide/asset-guide';
export function generateStaticParams() {
  return assets.map((asset) => ({ id: asset.slug }));
}
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const asset = findAsset((await params).id);
  return { title: asset ? `${asset.symbol} · 核心指标指引` : '标的不存在' };
}
export default async function AssetPage({ params }: { params: Promise<{ id: string }> }) {
  const asset = findAsset((await params).id);
  if (!asset) notFound();
  return <AssetGuide asset={asset} />;
}
