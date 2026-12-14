import { openMarketDatabase } from '../src/server/db/feed-database.ts';
import { reportLocalFailure } from '../src/server/diagnostics.ts';

try {
  openMarketDatabase().close();
} catch (error) {
  reportLocalFailure('startup-storage', error);
  process.exitCode = 1;
}
