import { assets } from './assets.ts';
import { guideGlossary } from './guide-glossary.ts';
import { metricGuides } from './metric-guide.ts';
import { readingGuides } from './reading-guide.ts';
import { topicsFor } from './research-topics.ts';
import evidence from '../../docs/validation/public-guide-links.json' with { type: 'json' };

export const sourceChecks = new Map(evidence.sources.map((item) => [item.url, item.checked_at]));
export const researchIndex = assets.flatMap(({ slug }) =>
  metricGuides[slug].map(({ key, title, purpose, links }) => ({
    slug,
    key,
    title,
    purpose,
    href: '/assets/' + slug + '#metric-' + key,
    terms: readingGuides[slug].metrics[key].terms.map((term) => guideGlossary[term].label),
    topics: topicsFor(slug, key),
    links: links.map(({ label, url }) => ({ label, url, checked: sourceChecks.get(url) ?? '' })),
  })),
);
export type ResearchItem = (typeof researchIndex)[number];
