import {
  withFeedDatabase,
  withReadonlyMarketDatabase,
} from '../../../../server/db/feed-database.ts';
import { isReviewFilter } from '../../../../shared/journal-review.ts';
import { findAsset } from '../../../../config/assets.ts';
import { JournalError } from '../../../../server/research/requests.ts';
import { dueNotes, listNotes, writeNote } from '../../../../server/research/journal.ts';
import { Id } from '../../../../shared/contracts/primitives.ts';
import { journalRead, journalWrite } from '../../../../server/research/http.ts';
export const runtime = 'nodejs';
export function GET(request: Request) {
  return journalRead(request, () => {
    const params = new URL(request.url).searchParams;
    if (params.get('summary') === 'due')
      return withReadonlyMarketDatabase((db) => ({ due: dueNotes(db) }));
    const cursor = params.get('cursor');
    const filter = params.get('review') ?? 'all';
    const asset = params.get('asset') ?? '';
    if (!isReviewFilter(filter) || (asset && !findAsset(asset)))
      throw new JournalError('INVALID_REQUEST', '请检查标的和复盘筛选。');
    if (cursor !== null) Id.parse(cursor);
    return withFeedDatabase((db) => listNotes(db, cursor ?? '', filter, asset));
  });
}
export function POST(request: Request) {
  return journalWrite(request, writeNote);
}
