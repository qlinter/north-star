import type { AssetConfig } from '../../config/assets';
import { assetInfo } from '../../config/asset-info';
import { AssetSupply } from './asset-supply';
import { AssetEvents } from './asset-events';
import { AssetEcosystem } from './asset-ecosystem';

export function AssetInformation({ asset }: { asset: AssetConfig }) {
  const info = assetInfo[asset.slug];
  return (
    <section className="asset-information" aria-label={`${asset.symbol} 基础资料`}>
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
          <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">
            {link.label} ↗<span className="sr-only">（在新标签页打开）</span>
          </a>
        ))}
      </div>
      <AssetSupply key={asset.slug} asset={asset} supply={info.supply} />
      <AssetEvents asset={asset} />
      <AssetEcosystem asset={asset} />
    </section>
  );
}
