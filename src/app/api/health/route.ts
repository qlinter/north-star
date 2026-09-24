import { getHealth } from '../../../server/health.ts';
export const dynamic = 'force-dynamic';
export function GET() {
  const health = getHealth();
  return Response.json(health, {
    status: health.storage.state === 'ready' ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
