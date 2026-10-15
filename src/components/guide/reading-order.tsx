import type { AssetSlug } from '../../config/market-catalog';
import type { GuideMetric } from '../../config/metric-guide';
import { readingGuides } from '../../config/reading-guide';

export function ReadingOrder({ asset, metrics }: { asset: AssetSlug; metrics: GuideMetric[] }) {
  return (
    <nav className="guide-reading" aria-label="优先阅读顺序">
      <h2>优先阅读</h2>
      <ol>
        {readingGuides[asset].priority.map((step, index) => {
          const metric = metrics.find((metric) => metric.key === step.key)!;
          return (
            <li key={step.key}>
              <a
                href={`#metric-${step.key}`}
                aria-label={`${index + 1}. ${metric.title}：${step.reason}`}
              >
                <span className="reading-step" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span>
                  <strong>{step.label}</strong>
                  <small>{step.reason}</small>
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
