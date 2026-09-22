import Link from 'next/link';
import { Icon } from './icon';
import type { AssetConfig } from '../config/assets';
import { SourceResolution, type SourceResolutionRecord } from '../shared/contracts/sources';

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
export function SourceGap({ resolution }: { resolution?: SourceResolutionRecord }) {
  const checked = resolution ? SourceResolution.parse(resolution) : null;
  const links =
    checked?.alternative_search_status === 'no_qualified_source_in_round'
      ? checked.external_links.filter((link) => link.check_status === 'available')
      : [];
  return (
    <div className="source-gap">
      <span className="badge">{links.length ? '暂未接入' : '待验证来源'}</span>
      <p>
        {checked?.unavailable_reason ??
          '尚未接入持续数据。先验证来源及替代路径，再提供对应的公开页面入口。'}
      </p>
      {links.map((link) => (
        <div key={link.link_id}>
          <a className="text-link" href={link.page_url} target="_blank" rel="noopener noreferrer">
            前往 {link.source_name} 查看 ↗
          </a>
          <small>
            {link.scope} ·{' '}
            {
              {
                public: '公开页面',
                login: '需要登录',
                paid: '需要付费',
                unknown: '访问要求待核实',
              }[link.access_requirement]
            }
          </small>
        </div>
      ))}
    </div>
  );
}
