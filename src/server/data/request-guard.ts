import 'server-only';
import { errorResponse } from '../http.ts';
import { timingSafeEqual } from 'node:crypto';
function localOrigin(request: Request) {
  try {
    const url = new URL(request.url),
      host = request.headers.get('host') ?? url.host;
    if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/i.test(host)) return null;
    const expected = `${url.protocol}//${host}`;
    const local = (value: string) =>
      ['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname);
    return local(url.href) && local(expected) ? expected : null;
  } catch {
    return null;
  }
}
export function validLocalRead(request: Request) {
  const expected = localOrigin(request),
    origin = request.headers.get('origin'),
    site = request.headers.get('sec-fetch-site');
  return Boolean(
    expected &&
    (!origin || origin === expected) &&
    (!site || ['same-origin', 'none'].includes(site)),
  );
}
export function rejectNonlocalRead(request: Request) {
  return validLocalRead(request)
    ? null
    : errorResponse('INVALID_REQUEST', '请从本机工作台读取数据。', 403);
}
export function validLocalWrite(request: Request, token: string | (() => string)) {
  const expectedOrigin = localOrigin(request);
  if (!expectedOrigin || request.headers.get('origin') !== expectedOrigin) return false;
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return false;
  const supplied = request.headers.get('x-northstar-token');
  if (!supplied) return false;
  // Open storage only after verifying the caller and presence of a token.
  const actual = Buffer.from(supplied),
    expected = Buffer.from(typeof token === 'function' ? token() : token);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
