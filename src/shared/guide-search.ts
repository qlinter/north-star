import type { AssetConfig } from '../config/assets';
import type { GuideMetric } from '../config/metric-guide';

export function matchesGuideQuery(query: string, asset: AssetConfig, metric: GuideMetric) {
  const terms = query.normalize('NFKC').toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const haystack = [
    asset.symbol,
    asset.name,
    asset.category,
    metric.title,
    metric.purpose,
    metric.definition,
    metric.reading,
    metric.caution,
  ]
    .join(' ')
    .normalize('NFKC')
    .toLocaleLowerCase();
  return terms.every((term) => haystack.includes(term));
}
