import type { AssetConfig } from '../../config/assets';
import { assetDevelopment } from '../../config/asset-development';
import { SourceLinks } from './source-links';

export function AssetDevelopment({ asset }: { asset: AssetConfig }) {
  const development = assetDevelopment[asset.slug];
  return (
    <details className="asset-development">
      <summary>治理与开发</summary>
      <p className="development-summary">{development.summary}</p>
      <SourceLinks links={development.links} className="development-list" />
    </details>
  );
}
