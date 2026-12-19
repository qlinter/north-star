import { marketResponse } from '../helpers/market-response.mjs';

globalThis.fetch = async (input) => {
  const url = String(input);
  if (process.env.NORTHSTAR_TEST_FEED_MODE === 'offline') return new Response('', { status: 503 });
  if (url.includes('coinmarketcap')) return new Response('', { status: 503 });
  if (!url.includes('coingecko')) throw new Error('Unexpected test transport');
  return marketResponse();
};
