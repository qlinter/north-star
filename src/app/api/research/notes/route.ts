import { withFeedDatabase } from '../../../../server/db/feed-database.ts';
import { listNotes, writeNote } from '../../../../server/research/journal.ts';
import { Id } from '../../../../shared/contracts/primitives.ts';
import { journalRead, journalWrite } from '../../../../server/research/http.ts';
export const runtime = 'nodejs';
export function GET(request: Request) {
  return journalRead(request, () => {
    const cursor = new URL(request.url).searchParams.get('cursor');
    if (cursor !== null) Id.parse(cursor);
    return withFeedDatabase((db) => listNotes(db, cursor ?? ''));
  });
}
export function POST(request: Request) {
  return journalWrite(request, writeNote);
}
