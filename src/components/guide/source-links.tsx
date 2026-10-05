import { ExternalLink } from '../external-link';

export function SourceLinks({
  links,
  className = 'guide-links',
}: {
  links: readonly { label: string; url: string; note: string }[];
  className?: string;
}) {
  return (
    <ul className={className}>
      {links.map((link) => (
        <li key={link.url}>
          <ExternalLink href={link.url}>{link.label}</ExternalLink>
          <p>{link.note}</p>
        </li>
      ))}
    </ul>
  );
}
