import 'server-only';
import type Database from 'better-sqlite3';
import { ZodError } from 'zod';
import { csrfToken, withFeedDatabase } from '../db/feed-database.ts';
import { rejectNonlocalRead, validLocalWrite } from '../data/request-guard.ts';
import { errorResponse, jsonResponse, readJsonBody } from '../http.ts';
import { JournalError } from './requests.ts';

type Area = '研究' | '布局';

function journalFailure(error: unknown, area = '研究') {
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
export async function journalRead(request: Request, load: () => unknown, area: Area = '研究') {
  const denied = rejectNonlocalRead(request);
  if (denied) return denied;
  try {
    const result = await load();
    return result instanceof Response ? result : jsonResponse(result);
  } catch (error) {
    return journalFailure(error, area);
  }
}

export async function journalWrite(
  request: Request,
  save: (db: Database.Database, body: unknown) => unknown,
  area: Area = '研究',
) {
  try {
    if (!validLocalWrite(request, () => withFeedDatabase(csrfToken)))
      return errorResponse('INVALID_REQUEST', `请从本机工作台保存${area}。`, 403);
    const limit = area === '布局' ? 32 * 1024 : 512 * 1024;
    const input = await readJsonBody(request, limit, `${area}请求过大。`);
    if (input.response) return input.response;
    return jsonResponse(withFeedDatabase((db) => save(db, input.body)));
  } catch (error) {
    return journalFailure(error, area);
  }
}
