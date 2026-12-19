import { jsonResponse } from '../../../server/http.ts';
import { rejectNonlocalRead } from '../../../server/data/request-guard.ts';
import { getHealth } from '../../../server/health.ts';
export const dynamic = 'force-dynamic';
export function GET(request: Request) {
  const denied = rejectNonlocalRead(request);
  if (denied) return denied;
  const health = getHealth();
  return jsonResponse(health, health.storage.state === 'ready' ? 200 : 503);
}
