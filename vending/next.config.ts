import type { NextConfig } from 'next';

// Security headers that do not depend on the request are set here; the per-request CSP nonce is set in src/proxy.ts.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  turbopack: { root: process.cwd() },
  reactStrictMode: true,
  serverExternalPackages: ['@node-rs/argon2', '@prisma/client'],
  experimental: {
    serverActions: { bodySizeLimit: '1mb' },
    proxyClientMaxBodySize: '1mb',
  },
};

export default nextConfig;
