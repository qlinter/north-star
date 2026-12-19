import { newsService } from '../../../server/industry-news.ts';
import { jsonResponse, errorResponse } from '../../../server/http.ts';
import { rejectNonlocalRead } from '../../../server/data/request-guard.ts';

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const denied = rejectNonlocalRead(request);
  if (denied) return denied;
  try {
    return jsonResponse(await newsService().read());
  } catch {
    return errorResponse('STORAGE_UNAVAILABLE', '新闻暂时无法读取，请稍后重试。', 503, true);
  }
}
