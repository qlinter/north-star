import 'server-only';
import { ZodError } from 'zod';
import { csrfToken, withFeedDatabase } from '../db/feeds.ts';
import { validLocalWrite } from '../data/request-guard.ts';
import { errorResponse } from '../http.ts';
import { JournalError } from './journal.ts';

export function journalResponse(value: unknown) {
  return Response.json(value, { headers: { 'Cache-Control': 'no-store' } });
}
export function journalFailure(error: unknown, area = '研究') {
  if (error instanceof JournalError)
    return errorResponse(
      error.code,
      error.message,
      error.code === 'NOT_FOUND' ? 404 : error.code === 'CONFLICT' ? 409 : 400,
    );
  if (error instanceof ZodError || error instanceof SyntaxError)
    return errorResponse('INVALID_REQUEST', `输入格式不正确，请检查${area}内容。`, 400);
  return errorResponse('STORAGE_UNAVAILABLE', `本地${area}数据暂不可用，草稿仍保留。`, 503, true);
}
export async function journalBody(request: Request, area = '研究', limit = 512 * 1024) {
  if (!validLocalWrite(request, withFeedDatabase(csrfToken)))
    return { response: errorResponse('INVALID_REQUEST', `请从本机工作台保存${area}。`, 403) };
  if (Number(request.headers.get('content-length') ?? 0) > limit)
    return { response: errorResponse('INVALID_REQUEST', `${area}请求过大。`, 413) };
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError('Missing body');
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      return { response: errorResponse('INVALID_REQUEST', `${area}请求过大。`, 413) };
    }
    chunks.push(value);
  }
  return { body: JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown };
}
