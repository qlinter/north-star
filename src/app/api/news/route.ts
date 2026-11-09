import { newsService } from '../../../server/industry-news';
import { errorResponse } from '../../../server/http';
import { validLocalRead } from '../../../server/data/request-guard';

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  if (!validLocalRead(request))
    return errorResponse('INVALID_REQUEST', '请从本机工作台读取新闻。', 403);
  try {
    return Response.json(await newsService().read(), { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return errorResponse('STORAGE_UNAVAILABLE', '新闻暂时无法读取，请稍后重试。', 503, true);
  }
}
