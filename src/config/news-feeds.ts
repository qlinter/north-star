export const newsFeeds = [
  {
    id: 'cointelegraph',
    name: 'Cointelegraph',
    url: 'https://cointelegraph.com/rss',
    hosts: ['cointelegraph.com', 'www.cointelegraph.com'],
    language: 'en',
  },
  {
    id: 'coindesk',
    name: 'CoinDesk',
    url: 'https://www.coindesk.com/arc/outboundfeeds/rss/',
    hosts: ['www.coindesk.com', 'coindesk.com'],
    language: 'en',
  },
] as const;
export const newsTopics = {
  all: '全部',
  market: '市场',
  regulation: '监管',
  security: '安全',
  technology: '技术',
  industry: '行业',
} as const;
export type NewsSourceId = (typeof newsFeeds)[number]['id'];
export type NewsTopic = Exclude<keyof typeof newsTopics, 'all'>;
