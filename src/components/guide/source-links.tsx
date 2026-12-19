import { ExternalLink } from '../external-link';
import type { GuideLink } from '../../config/metric-guide';
import { sourceReview } from '../../config/research-index';
import { SourceReview } from './source-review';

export function SourceLinks({
  links,
  className = 'guide-links',
}: {
  links: readonly GuideLink[];
  className?: string;
}) {
  return (
    <ul className={className}>
      {links.map((link) => (
        <li key={link.url}>
          <ExternalLink href={link.url}>{link.label}</ExternalLink>
          <p>{link.note}</p>
          <SourceReview {...sourceReview(link.url)} />
          {link.steps?.length ? (
            <details className="guide-link-instructions">
              <summary>查看步骤</summary>
              <ol>
                {link.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </details>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
