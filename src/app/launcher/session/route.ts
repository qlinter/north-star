import { validLocalRead } from '../../../server/data/request-guard.ts';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Installed by the Windows launcher only. A normal Next server responds with
// 204, which also tells EventSource not to reconnect.
const host = globalThis as typeof globalThis & {
  northstarBrowserConnected?: () => () => void;
};

export function GET(request: Request) {
  if (
    request.method !== 'GET' ||
    request.headers.get('sec-fetch-site') !== 'same-origin' ||
    request.headers.get('accept') !== 'text/event-stream' ||
    !validLocalRead(request)
  )
    return new Response(null, { status: 403 });
  if (!host.northstarBrowserConnected || request.signal.aborted)
    return new Response(null, { status: 204 });

  const release = host.northstarBrowserConnected();
  const ping = new TextEncoder().encode(': Northstar\n\n');
  let timer: ReturnType<typeof setInterval>;
  function disconnect() {
    clearInterval(timer);
    request.signal.removeEventListener('abort', disconnect);
    release();
  }
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(ping);
      timer = setInterval(() => controller.enqueue(ping), 15_000);
      request.signal.addEventListener('abort', disconnect, { once: true });
    },
    cancel: disconnect,
  });
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store, no-transform',
    },
  });
}
