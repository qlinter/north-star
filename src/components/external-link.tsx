export function ExternalLink({
  href,
  children,
  context,
}: {
  href: string;
  children: React.ReactNode;
  context?: string;
}) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children} <span aria-hidden="true">↗</span>
      <span className="sr-only">（{context ? `${context}，` : ''}在新标签页打开）</span>
    </a>
  );
}
