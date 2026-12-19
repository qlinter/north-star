import { jsonResponse } from '../../../server/http.ts';
import { rejectNonlocalRead } from '../../../server/data/request-guard.ts';
import { getDataDiagnostics } from '../../../server/data-diagnostics.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  const denied = rejectNonlocalRead(request);
  if (denied) return denied;
  const report = getDataDiagnostics();
  const headers: Record<string, string> = {};
  if (new URL(request.url).searchParams.get('download') === '1')
    headers['Content-Disposition'] =
      `attachment; filename="northstar-diagnostics-${report.checked_at.replace(/[:.]/g, '-')}.json"`;
  return jsonResponse(report, report.storage.state === 'ready' ? 200 : 503, headers);
}
