import type { AssetConfig } from '../../config/assets';
import { assetInfo } from '../../config/asset-info';
import { AssetSupply } from './asset-supply';
import { AssetEvents } from './asset-events';
import { AssetEcosystem } from './asset-ecosystem';
import { AssetDevelopment } from './asset-development';
import { ExternalLink } from '../external-link';

export function AssetInformation({ asset }: { asset: AssetConfig }) {
  const info = assetInfo[asset.slug];
  return (
    <section
      id="asset-information"
      tabIndex={-1}
      className="asset-information"
      aria-label={`${asset.symbol} 基础资料`}
    >
      <details className="asset-profile">
        <summary>
          基础资料{' '}
          <span className="asset-profile-preview">
            {asset.category} · {info.role}
          </span>
        </summary>
        <p className="asset-summary">{info.summary}</p>
        <dl className="asset-basics">
          {[
            ['类别', asset.category],
            ['网络', info.network],
            ['资产关系', info.role],
            ['主要用途', info.uses],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="asset-info-links">
          {info.links.map((link) => (
            <ExternalLink key={link.url} href={link.url}>
              {link.label}
            </ExternalLink>
          ))}
        </div>
      </details>
      <AssetSupply key={asset.slug} asset={asset} supply={info.supply} />
      <AssetDevelopment asset={asset} />
      <AssetEvents asset={asset} />
      <AssetEcosystem asset={asset} />
    </section>
  );
}
