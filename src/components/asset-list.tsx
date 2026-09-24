import Link from 'next/link';
import type { AssetConfig } from '../config/assets';
import { AssetIdentity } from './ui';

export function AssetList({ assets }: { assets: AssetConfig[] }) {
  return (
    <div className="asset-grid">
      {assets.map((asset) => (
        <Link className="asset-card" href={`/assets/${asset.slug}`} key={asset.id}>
          <div className="asset-card-top">
            <AssetIdentity asset={asset} />
            <span className="category">{asset.category}</span>
          </div>
          <h2>{asset.question}</h2>
        </Link>
      ))}
    </div>
  );
}
