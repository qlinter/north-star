import { csrfToken, requestRefresh, withMarketDatabase } from '../../../../server/db/feeds';
import { validLocalWrite } from '../../../../server/data/request-guard';
import { errorResponse } from '../../../../server/http';
import { WriteRequest } from '../../../../shared/contracts/primitives';
import { reportLocalFailure } from '../../../../server/diagnostics';
import { startDataWorker } from '../../../../server/data/worker-host';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    if (!validLocalWrite(request, withMarketDatabase(csrfToken)))
      return errorResponse('INVALID_REQUEST', '请从本机工作台发起刷新。', 403);
    if (Number(request.headers.get('content-length') ?? 0) > 512)
      return errorResponse('INVALID_REQUEST', '刷新请求过大。', 413);
    const body = await request.text();
    if (body.length > 512) return errorResponse('INVALID_REQUEST', '刷新请求过大。', 413);
    let parsed;
    try {
      parsed = WriteRequest.safeParse(JSON.parse(body));
    } catch {
      return errorResponse('INVALID_REQUEST', '刷新请求格式不正确。', 400);
    }
    if (!parsed.success) return errorResponse('INVALID_REQUEST', '刷新请求格式不正确。', 400);
    const created = withMarketDatabase((db) =>
      requestRefresh(db, parsed.data.request_id, new Date().toISOString()),
    );
    startDataWorker();
    return Response.json(
      {
        request_id: parsed.data.request_id,
        created,
        message: '到期任务由后台执行；未到期或退避中的来源继续使用缓存。',
      },
      { status: 202, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    reportLocalFailure('market-refresh', error);
    return errorResponse('STORAGE_UNAVAILABLE', '无法登记刷新请求，请检查本地存储。', 503, true);
  }
}
