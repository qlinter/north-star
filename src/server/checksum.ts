import 'server-only';
import { createHash } from 'node:crypto';

// Callers supply the exact stored bytes or the original UTF-8 text, without re-encoding JSON.
export function sha256(content: string | Uint8Array) {
  return createHash('sha256').update(content).digest('hex');
}
