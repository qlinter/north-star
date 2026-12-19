import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function markdownFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? markdownFiles(file) : file.endsWith('.md') ? [file] : [];
  });
}
const files = [path.join(root, 'README.md'), ...markdownFiles(path.join(root, 'docs'))];
const withoutCode = (content) => content.replace(/```[\s\S]*?```/g, '');
const documents = new Map(files.map((file) => [file, withoutCode(fs.readFileSync(file, 'utf8'))]));
const headingCache = new Map();
function headings(file) {
  if (headingCache.has(file)) return headingCache.get(file);
  const counts = new Map();
  const ids = new Set(
    documents
      .get(file)
      .split(/\r?\n/)
      .filter((line) => /^#{1,6} /.test(line))
      .map((line) => {
        const base = line
          .replace(/^#+\s*/, '')
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '')
          .replace(/\s/g, '-');
        const count = counts.get(base) ?? 0;
        counts.set(base, count + 1);
        return count ? `${base}-${count}` : base;
      }),
  );
  headingCache.set(file, ids);
  return ids;
}
let links = 0;
const errors = [];
for (const [file, content] of documents) {
  for (const match of content.matchAll(/\]\(([^)]+)\)/g)) {
    const href = match[1].replace(/^<|>$/g, '');
    if (/^[a-z][a-z\d+.-]*:/i.test(href) || href.startsWith('//')) continue;
    links++;
    try {
      const [relative, fragment] = href.split('#');
      const target = relative
        ? path.resolve(path.dirname(file), decodeURIComponent(relative))
        : file;
      const local = path.relative(root, target);
      if (local.startsWith('..') || path.isAbsolute(local)) throw new Error('outside repository');
      if (!fs.existsSync(target)) throw new Error('missing target');
      if (
        fragment &&
        target.endsWith('.md') &&
        (!documents.has(target) || !headings(target).has(decodeURIComponent(fragment)))
      ) {
        throw new Error('missing heading');
      }
    } catch (error) {
      errors.push(`${path.relative(root, file)}: ${href} (${error.message})`);
    }
  }
}
// JSON evidence points back to Markdown. Validate the cited URL, not just the document path.
const manifest = (name) =>
  JSON.parse(fs.readFileSync(path.join(root, 'docs', 'validation', name), 'utf8'));
const coverage = manifest('ecosystem-coverage.json');
const references = manifest('public-content-links.json').sources.filter(
  (row) => row.method === 'documented-reference',
);
for (const { reference, url } of [...references, { reference: coverage.evidence_document }]) {
  const doc = reference && documents.get(path.resolve(root, reference));
  if (!doc || (url && !doc.includes('](' + url + ')')))
    errors.push('Missing evidence in ' + reference + (url ? ' for ' + url : ''));
}
console.log(
  `Documentation: ${files.length} files, ${links} local links, ${references.length + 1} evidence references, ${errors.length} errors.`,
);
for (const error of errors) console.error(error);
process.exitCode = errors.length ? 1 : 0;
