import { jsonResponse } from '../../../../../server/http.ts';
import { rejectNonlocalRead } from '../../../../../server/data/request-guard.ts';
import { findAsset } from '../../../../../config/assets.ts';
import { getAssetSupply } from '../../../../../server/asset-supply.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = rejectNonlocalRead(request);
  if (denied) return denied;
  const { id } = await context.params;
  const asset = findAsset(id);
  if (!asset) return jsonResponse({ error: '标的不存在' }, 404);
  try {
    return jsonResponse(getAssetSupply(asset.slug));
  } catch {
    return jsonResponse({ error: '本地供给缓存暂不可读，请在设置页检查数据状态。' }, 503);
  }
}
