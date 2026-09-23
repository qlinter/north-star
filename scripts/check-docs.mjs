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
const files = [
  path.join(root, 'README.md'),
  ...markdownFiles(path.join(root, 'docs')),
  path.join(root, 'scripts/feasibility/README.md'),
];
const withoutCode = (content) => content.replace(/```[\s\S]*?```/g, '');
const headingCache = new Map();
function headings(file) {
  if (headingCache.has(file)) return headingCache.get(file);
  const counts = new Map();
  const ids = new Set(
    withoutCode(fs.readFileSync(file, 'utf8'))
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
for (const file of files) {
  const content = withoutCode(fs.readFileSync(file, 'utf8'));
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
        !headings(target).has(decodeURIComponent(fragment))
      ) {
        throw new Error('missing heading');
      }
    } catch (error) {
      errors.push(`${path.relative(root, file)}: ${href} (${error.message})`);
    }
  }
}
console.log(`Documentation: ${files.length} files, ${links} local links, ${errors.length} errors.`);
for (const error of errors) console.error(error);
process.exitCode = errors.length ? 1 : 0;
