import { csrfToken, withReadonlyMarketDatabase } from '../../../../server/db/feed-database.ts';
import { validLocalRead, validLocalWrite } from '../../../../server/data/request-guard.ts';
import { backupStorage } from '../../../../server/storage.ts';
import { errorResponse } from '../../../../server/http.ts';
export const runtime = 'nodejs';
async function hasPayload(request: Request) {
  if (!request.body) return false;
  const reader = request.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return false;
      if (value.byteLength) {
        await reader.cancel();
        return true;
      }
    }
  } finally {
    reader.releaseLock();
  }
}
export async function POST(request: Request) {
  try {
    if (
      !validLocalRead(request) ||
      !validLocalWrite(request, withReadonlyMarketDatabase(csrfToken)) ||
      (await hasPayload(request))
    )
      return errorResponse('INVALID_REQUEST', '请从本机设置页创建备份。', 403);
    const overview = await backupStorage();
    if (!overview?.backup?.created) throw Error('Incomplete backup');
    return Response.json(overview, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return errorResponse(
      'STORAGE_UNAVAILABLE',
      '备份未完成，请检查本地目录和可用空间后重试。',
      503,
      true,
    );
  }
}
