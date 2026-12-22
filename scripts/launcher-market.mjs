import { updateMarketData } from '../src/components/market/market-request.ts';
import { marketCoverage } from '../src/shared/market-policy.ts';
import { launcherOrigin } from './launcher-core.mjs';

// Prime the same guarded scheduler before the launcher opens the overview.
export async function prepareMarketStartup(
  base = launcherOrigin(),
  transport = fetch,
  signal = AbortSignal.timeout(45000),
) {
  const origin = new URL(base);
  if (
    origin.protocol !== 'http:' ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) ||
    origin.username ||
    origin.password
  )
    throw new Error('Startup updates require a local NorthStar instance.');
  let latest = null;
  try {
    const result = await updateMarketData(
      signal,
      (data) => {
        latest = data;
      },
      (input, options) => {
        const target = new URL(input, origin);
        if (target.origin !== origin.origin) throw new Error('Invalid startup update destination.');
        const headers = new Headers(options?.headers);
        headers.set('origin', origin.origin);
        return transport(target, { ...options, headers });
      },
      { startup: true },
    );
    const coverage = marketCoverage(result.data.values);
    return {
      state:
        coverage.fresh === coverage.total ? 'fresh' : result.pending ? 'pending' : 'incomplete',
      coverage,
    };
  } catch {
    return {
      state: signal.aborted ? 'pending' : 'unavailable',
      coverage: latest ? marketCoverage(latest.values) : null,
    };
  }
}
