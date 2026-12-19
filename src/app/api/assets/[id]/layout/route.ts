import { csrfToken, withFeedDatabase } from '../../../../../server/db/feed-database.ts';
import { readWorkspace, saveLayout } from '../../../../../server/db/workspace.ts';
import { journalRead, journalWrite } from '../../../../../server/research/http.ts';
export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };
export function GET(request: Request, context: Context) {
  return journalRead(
    request,
    async () => {
      const { id } = await context.params;
      return withFeedDatabase((db) => ({ ...readWorkspace(db, id), token: csrfToken(db) }));
    },
    '布局',
  );
}
export async function PUT(request: Request, context: Context) {
  const { id } = await context.params;
  return journalWrite(request, (db, body) => saveLayout(db, id, body), '布局');
}
