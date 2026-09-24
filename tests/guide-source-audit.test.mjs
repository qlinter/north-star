import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inventory, probeSource, scanSources } from '../scripts/guide-source-audit.mjs';

const manifest = JSON.parse(
  readFileSync(new URL('../docs/validation/public-guide-links.json', import.meta.url), 'utf8'),
);

test('every current guide link has a dated source review and affected metrics', () => {
  const sources = inventory(manifest);
  assert.equal(sources.length, 29);
  assert.equal(
    sources.reduce((sum, source) => sum + source.uses.length, 0),
    44,
  );
  assert.ok(sources.every((source) => source.checked_at === '2026-09-24'));
  assert.equal(sources.filter((source) => source.replaces).length, 2);

  assert.throws(() => inventory({ ...manifest, sources: manifest.sources.slice(1) }), /no review/);
  assert.throws(
    () => inventory({ ...manifest, sources: [...manifest.sources, manifest.sources[0]] }),
    /Duplicate source/,
  );
  assert.throws(
    () =>
      inventory({
        ...manifest,
        sources: [{ ...manifest.sources[0], checked_at: '' }, ...manifest.sources.slice(1)],
      }),
    /review is incomplete/,
  );
  assert.throws(
    () =>
      inventory({
        ...manifest,
        sources: [
          { ...manifest.sources[0], url: 'https://127.0.0.1/private' },
          ...manifest.sources.slice(1),
        ],
      }),
    /Unsafe source URL/,
  );
});

test('transport scan reports hints without certifying data access', async () => {
  const source = { url: 'https://example.com/chart' };
  const ok = await probeSource(source, async (_url, init) => {
    assert.equal(init.redirect, 'manual');
    assert.equal(init.credentials, 'omit');
    return new Response('<html>Empty chart</html>', { status: 200 });
  });
  assert.equal(ok.hint, 'reachable_only');
  const login = await probeSource(
    source,
    async () =>
      new Response('', {
        status: 302,
        headers: { location: 'https://example.com/login?return_token=private' },
      }),
  );
  assert.deepEqual(login, {
    url: source.url,
    status: 302,
    hint: 'login_redirect_hint',
    redirect_url: 'https://example.com/login',
  });
  const blocked = await probeSource(source, async () => new Response('', { status: 403 }));
  assert.equal(blocked.hint, 'access_block_hint');
  const offline = await probeSource(source, async () => {
    throw new Error('private path');
  });
  assert.deepEqual(offline, { url: source.url, status: null, hint: 'network_error_hint' });
  const results = await scanSources(
    [source, { url: 'https://example.com/other' }],
    async (url) => new Response('', { status: url.endsWith('other') ? 404 : 200 }),
    2,
  );
  assert.deepEqual(
    results.map((row) => row.hint),
    ['reachable_only', 'missing_page_hint'],
  );
});
