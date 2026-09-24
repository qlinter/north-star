import Link from 'next/link';
import Image from 'next/image';
import { Icon } from './icon';
import type { AssetConfig } from '../config/assets';

export function PageHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
    </div>
  );
}
export function AssetIdentity({ asset }: { asset: AssetConfig }) {
  return (
    <span className="asset-identity">
      <span className="coin">
        <Image
          className="coin-image"
          src={`/coins/${asset.slug}.${asset.slug === 'hype' ? 'jpg' : 'png'}`}
          alt=""
          width={42}
          height={42}
          unoptimized
        />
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
