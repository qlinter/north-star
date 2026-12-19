import { ExternalLink } from '../external-link';

import { sourceChecks as checked } from '../../config/research-index';
import followups from '../../../docs/validation/source-followups.json';
const pending = new Set(followups.sources.map((item: { url: string }) => item.url));
export function SourceReview({ url, compact = false }: { url: string; compact?: boolean }) {
  const date = checked.get(url);
  if (!date) return null;
  return (
    <small className="source-review" data-pending={pending.has(url) || undefined}>
      {pending.has(url) ? '动态内容待补查' : compact ? '核对' : '核对时公开可读 ·'}{' '}
      <time dateTime={date}>{date}</time>
    </small>
  );
}
export function SourceLinks({
  links,
  className = 'guide-links',
}: {
  links: readonly { label: string; url: string; note: string; steps?: readonly string[] }[];
  className?: string;
}) {
  return (
    <ul className={className}>
      {links.map((link) => (
        <li key={link.url}>
          <ExternalLink href={link.url}>{link.label}</ExternalLink>
          <p>{link.note}</p>
          <SourceReview url={link.url} />
          {Boolean(link.steps?.length) && (
            <details className="guide-link-instructions">
              <summary>查看步骤</summary>
              <ol>
                {link.steps!.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}
