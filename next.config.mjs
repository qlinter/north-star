/** @type {import('next').NextConfig} */
const config = {
  poweredByHeader: false,
  serverExternalPackages: ['better-sqlite3'],
  outputFileTracingIncludes: {
    '/settings': ['./docs/validation/*.json', './docs/validation/*.md'],
  },
  turbopack: { root: import.meta.dirname },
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
