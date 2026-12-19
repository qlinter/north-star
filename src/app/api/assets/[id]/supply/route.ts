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
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (!asset) return Response.json({ error: '标的不存在' }, { status: 404, headers });
  try {
    return Response.json(getAssetSupply(asset.slug), { headers });
  } catch {
    return Response.json(
      { error: '本地供给缓存暂不可读，请在设置页检查数据状态。' },
      { status: 503, headers },
    );
  }
}
