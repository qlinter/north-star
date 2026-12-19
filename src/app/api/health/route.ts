import { rejectNonlocalRead } from '../../../server/data/request-guard.ts';
import { getHealth } from '../../../server/health.ts';
export const dynamic = 'force-dynamic';
export function GET(request: Request) {
  const denied = rejectNonlocalRead(request);
  if (denied) return denied;
  const health = getHealth();
  return Response.json(health, {
    status: health.storage.state === 'ready' ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
