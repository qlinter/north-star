import Link from 'next/link';
import { Icon } from './icon';
import type { AssetConfig } from '../config/assets';

export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
export function AssetIdentity({ asset }: { asset: AssetConfig }) {
  return (
    <span className="asset-identity">
      <span className={`coin coin-${asset.color}`}>
        {asset.symbol === 'BTC' ? '₿' : asset.symbol === 'ETH' ? 'Ξ' : asset.symbol.slice(0, 1)}
      </span>
      <span>
        <strong>{asset.symbol}</strong>
        <span className="asset-name">{asset.name}</span>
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
      <h3>{title}</h3>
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
