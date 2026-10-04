import type { AssetConfig } from '../../config/assets';
import { assetEcosystem } from '../../config/asset-ecosystem';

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
            <a href={entry.url} target="_blank" rel="noopener noreferrer">
              官方入口 ↗<span className="sr-only">（{entry.name}，在新标签页打开）</span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
