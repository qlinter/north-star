import 'server-only';
import type Database from 'better-sqlite3';
import { sha256 } from '../checksum.ts';
import { checkRequestLog } from '../db/request-records.ts';

export class JournalError extends Error {
  code: 'INVALID_REQUEST' | 'NOT_FOUND' | 'CONFLICT';
  constructor(code: 'INVALID_REQUEST' | 'NOT_FOUND' | 'CONFLICT', message: string) {
    super(message);
    this.code = code;
  }
}

// Keep the original response and its immutable record in the same transaction.
export function writeResearchRequest<T>(
  db: Database.Database,
  operation: 'note' | 'snapshot' | 'history',
  payload: { request_id: string },
  action: () => T,
  codec?: { encode: (result: T) => string; decode: (raw: string) => T },
): T {
  const requestId = payload.request_id;
  return db
    .transaction(() => {
      const digest = sha256(JSON.stringify(payload));
      const prior = db
        .prepare('SELECT * FROM research_requests WHERE request_id=?')
        .get(requestId) as
        { operation: string; payload_hash: string; response: string } | undefined;
      if (prior) {
        if (prior.operation !== operation || prior.payload_hash !== digest)
          throw new JournalError('CONFLICT', '该请求标识已用于不同内容，请重新发起操作。');
        checkRequestLog(db, 'research', requestId);
        return codec ? codec.decode(prior.response) : (JSON.parse(prior.response) as T);
      }
      const response = action();
      db.prepare('INSERT INTO research_requests VALUES (?, ?, ?, ?)').run(
        requestId,
        operation,
        digest,
        codec ? codec.encode(response) : JSON.stringify(response),
      );
      return response;
    })
    .immediate();
}
