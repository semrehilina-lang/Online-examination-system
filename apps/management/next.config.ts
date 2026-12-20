import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

export default function config(phase: string): NextConfig {
  const development = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    reactStrictMode: true,
    poweredByHeader: false,
    // The project's own AGENTS.md (repository root) is the only agent rules file.
    agentRules: false,
    devIndicators: false,
    experimental: { agentUpgrade: false },
    // Internal packages are consumed as TypeScript source.
    transpilePackages: ['@oes/ui', '@oes/contracts'],
    // `*.dev.tsx` routes (the design-system page) exist only on the development server.
    pageExtensions: development ? ['dev.tsx', 'tsx', 'ts'] : ['tsx', 'ts'],
    async headers() {
      return [{ source: '/:path*', headers: securityHeaders }];
    },
  };
}
