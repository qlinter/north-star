import Link from 'next/link';
import Image from 'next/image';
import { Icon } from './icon';
import type { AssetConfig } from '../config/assets';

export function PageHeading({
  title,
  description,
}: {
  title: string;
  description?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
    </div>
  );
}
export function AssetIcon({ asset, size = 42 }: { asset: AssetConfig; size?: number }) {
  return (
    <Image className="coin-image" src={asset.icon} alt="" width={size} height={size} unoptimized />
  );
}
export function AssetIdentity({ asset }: { asset: AssetConfig }) {
  return (
    <span className="asset-identity">
      <span className="coin">
        <AssetIcon asset={asset} />
      </span>
      <span>
        <strong>{asset.symbol}</strong>
        {asset.name !== asset.symbol && <span className="asset-name">{asset.name}</span>}
      </span>
    </span>
  );
}
export function EmptyState({
  title,
  description,
  href,
  linkText,
}: {
  title: string;
  description: string;
  href?: string;
  linkText?: string;
}) {
  return (
    <div className="empty-state">
      <div className="empty-symbol">
        <Icon name="grid" size={24} />
      </div>
      <h1>{title}</h1>
      <p>{description}</p>
      {href && (
        <Link className="text-link" href={href}>
          {linkText}
          <Icon name="arrow" size={16} />
        </Link>
      )}
    </div>
  );
}
