import { ExternalLink } from '../external-link';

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
