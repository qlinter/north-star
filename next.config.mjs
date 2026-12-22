/** @type {import('next').NextConfig} */
const config = {
  poweredByHeader: false,
  serverExternalPackages: ['better-sqlite3'],
  outputFileTracingIncludes: {
    '/settings': [
      './docs/validation/public-guide-links.json',
      './docs/validation/public-content-links.json',
      './docs/validation/source-followups.json',
      './docs/validation/source-maintenance.md',
    ],
  },
  // The dynamic settings loader would otherwise trace every JSON file in this directory.
  outputFileTracingExcludes: {
    '/settings': [
      './docs/validation/btc-core-probe.json',
      './docs/validation/ecosystem-coverage.json',
    ],
  },
  turbopack: { root: import.meta.dirname },
  experimental: {
    turbopackFileSystemCacheForBuild: process.env.NORTHSTAR_RETRY_BUILD !== '1',
  },
  async redirects() {
    return [
      { source: '/', destination: '/overview', permanent: false },
      ...['/data-health', '/tracking', '/settings/data', '/settings/model'].map((source) => ({
        source,
        destination: '/settings',
        permanent: false,
      })),
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};
export default config;
