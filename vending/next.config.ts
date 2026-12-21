import type { NextConfig } from 'next';

// Security headers that do not depend on the request are set here; the per-request CSP nonce is set in src/proxy.ts.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  turbopack: { root: process.cwd() },
  reactStrictMode: true,
  serverExternalPackages: ['@node-rs/argon2', '@prisma/client'],
  // The dashboard was the home page, and before that separate pages; links to them (bookmarks, alert emails) still land
  // right. A home-page link with dashboard state in its query (/?tab=stock, /?machine=M1, …) goes to the dashboard, query
  // and all.
  async redirects() {
    const dashboardKeys = ['tab', 'machine', 'stockMachine', 'range', 'from', 'salesView', 'status', 'search', 'ordersPage', 'alertsView', 'denied'];
    return [
      ...dashboardKeys.map((key) => ({ source: '/', has: [{ type: 'query' as const, key }], destination: '/dashboard', permanent: false })),
      { source: '/machines', destination: '/dashboard?tab=machines', permanent: false },
      { source: '/machines/:id', destination: '/dashboard?machine=:id', permanent: false },
      { source: '/inventory', destination: '/dashboard?tab=stock', permanent: false },
      { source: '/restocks', destination: '/dashboard?tab=stock', permanent: false },
      { source: '/alerts', destination: '/dashboard?tab=alerts', permanent: false },
      { source: '/analytics', destination: '/dashboard?tab=sales', permanent: false },
      { source: '/orders', destination: '/dashboard?tab=sales&salesView=orders', permanent: false },
      { source: '/orders/:id', destination: '/dashboard?tab=sales&salesView=orders&search=:id', permanent: false },
    ];
  },
  experimental: {
    serverActions: { bodySizeLimit: '1mb' },
    proxyClientMaxBodySize: '1mb',
  },
};

export default nextConfig;
