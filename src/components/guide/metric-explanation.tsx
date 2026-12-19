import type { AssetSlug } from '../../config/market-catalog';
import { metricGuides, type GuideMetric } from '../../config/metric-guide';
import { metricLesson } from '../../config/metric-lessons';
import { readingGuides } from '../../config/reading-guide';
import { guideGlossary } from '../../config/guide-glossary';

export function MetricExplanation({ asset, metric }: { asset: AssetSlug; metric: GuideMetric }) {
  const lesson = metricLesson(asset, metric.key);
  const reading = readingGuides[asset].metrics[metric.key];
  return (
    <details className="guide-explanation">
      <summary>指标详解</summary>
      <dl>
        <div>
          <dt>它衡量什么</dt>
          <dd>{metric.definition}</dd>
        </div>
        <div>
          <dt>统计口径与计算</dt>
          <dd>{lesson.calculation}</dd>
        </div>
        <div>
          <dt>如何一步步观察</dt>
          <dd>
            <ol>
              <li>{metric.reading}</li>
              {lesson.checks.map((check) => (
                <li key={check}>{check}</li>
              ))}
            </ol>
          </dd>
        </div>
        <div>
          <dt>举个例子 · 假设情景</dt>
          <dd>{lesson.example}</dd>
        </div>
        <div>
          <dt>结合哪些指标判断</dt>
          <dd>
            <p>{lesson.crosscheck}</p>
            <ul className="guide-related" aria-label={`${metric.title}的相关指标`}>
              {reading.related.map((key) => {
                const target = metricGuides[asset].find((metric) => metric.key === key)!;
                return (
                  <li key={key}>
                    <a href={`#metric-${key}`}>
                      {target.title}
                      <span aria-hidden="true"> →</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </dd>
        </div>
        <div className="reading-caution">
          <dt>容易误读的地方</dt>
          <dd>{metric.caution}</dd>
        </div>
      </dl>
      <details className="guide-terms">
        <summary>术语速查</summary>
        <dl>
          {reading.terms.map((key) => (
            <div key={key} data-term={key}>
              <dt>{guideGlossary[key].label}</dt>
              <dd>{guideGlossary[key].definition}</dd>
            </div>
          ))}
        </dl>
      </details>
    </details>
  );
}
