import 'server-only';
import { timingSafeEqual } from 'node:crypto';
export function validLocalRead(request: Request) {
  try {
    const url = new URL(request.url),
      host = request.headers.get('host') ?? url.host;
    const expected = `${url.protocol}//${host}`,
      origin = request.headers.get('origin'),
      site = request.headers.get('sec-fetch-site');
    const local = (value: string) =>
      ['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname);
    return (
      local(url.href) &&
      local(expected) &&
      (!origin || origin === expected) &&
      (!site || ['same-origin', 'none'].includes(site))
    );
  } catch {
    return false;
  }
}
export function validLocalWrite(request: Request, token: string) {
  const url = new URL(request.url);
  const host = request.headers.get('host') ?? url.host;
  const expectedOrigin = `${url.protocol}//${host}`;
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(new URL(expectedOrigin).hostname) ||
    request.headers.get('origin') !== expectedOrigin
  )
    return false;
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return false;
  const supplied = request.headers.get('x-northstar-token') ?? '';
  const actual = Buffer.from(supplied),
    expected = Buffer.from(token);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
