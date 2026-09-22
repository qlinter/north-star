import { getHealth } from '../../../server/health';
export const dynamic = 'force-dynamic';
export function GET() {
  const health = getHealth();
  return Response.json(health, {
    status: health.storage.driver === 'ok' ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
