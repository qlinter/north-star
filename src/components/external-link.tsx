import type { ComponentPropsWithoutRef } from 'react';

export function ExternalLink({
  href,
  children,
  context,
  ...props
}: Omit<ComponentPropsWithoutRef<'a'>, 'href' | 'target' | 'rel'> & {
  href: string;
  children: React.ReactNode;
  context?: string;
}) {
  return (
    <a {...props} href={href} target="_blank" rel="noopener noreferrer">
      {children} <span aria-hidden="true">↗</span>
      <span className="sr-only">（{context ? `${context}，` : ''}在新标签页打开）</span>
    </a>
  );
}
