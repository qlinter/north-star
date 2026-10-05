import type { AssetConfig } from '../../config/assets';
import { assetEcosystem } from '../../config/asset-ecosystem';
import { ExternalLink } from '../external-link';

export function AssetEcosystem({ asset }: { asset: AssetConfig }) {
  return (
    <details className="asset-ecosystem">
      <summary>生态入口</summary>
      <ul className="ecosystem-list" aria-label={`${asset.symbol} 生态入口`}>
        {assetEcosystem[asset.slug].map((entry) => (
          <li key={entry.id} data-project-id={entry.id}>
            <div>
              <div className="ecosystem-heading">
                <h3>{entry.name}</h3>
                <span>{entry.category}</span>
              </div>
              <p>{entry.purpose}</p>
            </div>
            <ExternalLink href={entry.url} context={entry.name}>
              官方入口
            </ExternalLink>
          </li>
        ))}
      </ul>
    </details>
  );
}
