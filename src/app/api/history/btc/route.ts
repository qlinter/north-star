import { captureHistory } from '../../../../server/db/history.ts';
import { journalWrite } from '../../../../server/research/http.ts';
export const runtime = 'nodejs';
export function POST(request: Request) {
  return journalWrite(request, captureHistory);
}
