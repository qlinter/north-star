import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { sql } from 'drizzle-orm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  const db = new Database(':memory:');
  try {
    const result = drizzle(db).get(sql`select sqlite_version() as sqlite_version`);
    return Response.json({ probe: true, ...result as Record<string, unknown> });
  } finally { db.close(); }
}
