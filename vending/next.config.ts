import type { NextConfig } from 'next';

// Security headers that do not depend on the request are set here; the per-request CSP nonce is set in src/proxy.ts.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  turbopack: { root: process.cwd() },
  reactStrictMode: true,
  serverExternalPackages: ['@node-rs/argon2', '@prisma/client'],
  // The old separate pages are tabs of the Vending page now; links to them (bookmarks, alert emails) still land right.
  async redirects() {
    return [
      { source: '/machines', destination: '/?tab=machines', permanent: false },
      { source: '/machines/:id', destination: '/?machine=:id', permanent: false },
      { source: '/inventory', destination: '/?tab=stock', permanent: false },
      { source: '/restocks', destination: '/?tab=stock', permanent: false },
      { source: '/alerts', destination: '/?tab=alerts', permanent: false },
      { source: '/analytics', destination: '/?tab=sales', permanent: false },
      { source: '/orders', destination: '/?tab=sales&salesView=orders', permanent: false },
      { source: '/orders/:id', destination: '/?tab=sales&salesView=orders&search=:id', permanent: false },
    ];
  },
  experimental: {
    serverActions: { bodySizeLimit: '1mb' },
    proxyClientMaxBodySize: '1mb',
  },
};

export default nextConfig;
