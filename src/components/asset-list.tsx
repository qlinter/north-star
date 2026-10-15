'use client';

import Link from 'next/link';
import { AssetIdentity } from './ui';
import { useAssetOrder } from './asset-order/use-order';
import { useAssetDrag } from './asset-order/use-drag';
import { AssetOrderFeedback } from './asset-order/feedback';
import { Icon } from './icon';

export function AssetList() {
  const { order, move, saved, message, orderedAssets } = useAssetOrder();
  const sorting = useAssetDrag(order, move);
  return (
    <>
      <div className="asset-grid" data-asset-sort>
        {orderedAssets.map((asset) => (
          <Link
            className="asset-card asset-card-link asset-drag-surface"
            href={`/assets/${asset.slug}`}
            key={asset.id}
            {...sorting.itemProps(asset.slug)}
            {...sorting.surfaceProps(asset.slug)}
          >
            <div className="asset-card-top">
              <AssetIdentity asset={asset} />
              <span className="category">{asset.category}</span>
            </div>
            <h2>{asset.question}</h2>
            <span className="asset-card-action">
              查看研究指引 <Icon name="arrow" size={16} />
            </span>
          </Link>
        ))}
      </div>
      <AssetOrderFeedback saved={saved} message={message} sorting={sorting} />
    </>
  );
}
