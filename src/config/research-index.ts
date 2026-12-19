import 'server-only';
import { assets } from './assets.ts';
import { guideGlossary } from './guide-glossary.ts';
import { metricGuides } from './metric-guide.ts';
import { readingGuides } from './reading-guide.ts';
import { topicsFor } from './research-topics.ts';
import evidence from '../../docs/validation/public-guide-links.json' with { type: 'json' };

import followups from '../../docs/validation/source-followups.json' with { type: 'json' };

const checked = new Map(evidence.sources.map((item) => [item.url, item.checked_at]));
const pending = new Set(followups.sources.map((item: { url: string }) => item.url));

// Keep the evidence text and instructions on the server. The client needs only the review state.
export function sourceReview(url: string): { checked: string; pending?: boolean } {
  const date = checked.get(url) ?? '';
  return pending.has(url) ? { checked: date, pending: true } : { checked: date };
}

export const researchIndex = assets.flatMap(({ slug }) =>
  metricGuides[slug].map(({ key, title, purpose, links }) => ({
    slug,
    key,
    title,
    purpose,
    href: '/assets/' + slug + '#metric-' + key,
    terms: readingGuides[slug].metrics[key].terms.map((term) => guideGlossary[term].label),
    topics: topicsFor(slug, key),
    links: links.map(({ label, url }) => ({ label, url, ...sourceReview(url) })),
  })),
);
export type ResearchItem = (typeof researchIndex)[number];
