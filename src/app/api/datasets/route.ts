import { captureSnapshot } from '../../../server/research/journal.ts';
import { journalWrite } from '../../../server/research/http.ts';
export const runtime = 'nodejs';
export function POST(request: Request) {
  return journalWrite(request, captureSnapshot);
}
