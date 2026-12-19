import { z } from 'zod';
import { withFeedDatabase } from '../../../../../server/db/feed-database.ts';
import { readNote } from '../../../../../server/research/journal.ts';
import { journalRead } from '../../../../../server/research/http.ts';
export const runtime = 'nodejs';
export function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return journalRead(request, async () => {
    const { id } = await context.params;
    const query = new URL(request.url).searchParams.get('revision');
    const revision = query === null ? undefined : z.coerce.number().int().positive().parse(query);
    return withFeedDatabase((db) => readNote(db, id, revision));
  });
}
