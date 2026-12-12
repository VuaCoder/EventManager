import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@scms/shared'],
  async rewrites() {
    const rawTarget =
      process.env.API_PROXY_TARGET ||
      process.env.NEXT_PUBLIC_API_URL ||
      '';
    const target = rawTarget.trim().replace(/\/api\/?$/, '').replace(/\/+$/, '');
    if (!target || target.startsWith('/')) {
      return [];
    }
    return [
      {
        source: '/api/:path*',
        destination: `${target}/api/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;

