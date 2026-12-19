import {
  csrfToken,
  withReadonlyMarketDatabase,
  withMarketDatabase,
} from '../../../../server/db/feed-database.ts';
import { requestRefresh } from '../../../../server/db/feed-jobs.ts';
import { validLocalRead, validLocalWrite } from '../../../../server/data/request-guard.ts';
import { errorResponse, readJsonBody } from '../../../../server/http.ts';
import { WriteRequest } from '../../../../shared/contracts/primitives.ts';
import { reportLocalFailure } from '../../../../server/diagnostics.ts';
import { startDataWorker } from '../../../../server/data/worker-host.ts';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    if (
      !validLocalRead(request) ||
      !validLocalWrite(request, withReadonlyMarketDatabase(csrfToken))
    )
      return errorResponse('INVALID_REQUEST', '请从本机工作台发起刷新。', 403);
    let parsed;
    try {
      const input = await readJsonBody(request, 512, '刷新请求过大。');
      if (input.response) return input.response;
      parsed = WriteRequest.safeParse(input.body);
    } catch {
      return errorResponse('INVALID_REQUEST', '刷新请求格式不正确。', 400);
    }
    if (!parsed.success) return errorResponse('INVALID_REQUEST', '刷新请求格式不正确。', 400);
    if (process.env.NORTHSTAR_DISABLE_WORKER === '1')
      return Response.json(
        {
          request_id: parsed.data.request_id,
          created: false,
          paused: true,
          message: '自动更新已暂停，仅可读取缓存。',
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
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
