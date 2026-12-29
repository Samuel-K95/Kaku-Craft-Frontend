import path from 'path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Docker / Azure Container Apps: ship a minimal Node server.
  // Vercel injects its own adapter; Next 16.3 + standalone fails that build
  // looking for `.next/next-server.js.nft.json`.
  output: process.env.VERCEL ? undefined : 'standalone',
  // Keep Turbopack rooted on this app — a Desktop-level package-lock was making
  // it watch the whole Desktop and Fast-Refresh-loop the storefront.
  turbopack: {
    root: path.join(__dirname),
  },
  // Compat: any stray /api/<django-app>/... calls (missing /backend) still hit the BFF.
  // Auth stays at /api/auth/* and is not rewritten.
  async rewrites() {
    return [
      {
        source: '/api/orders/:path*',
        destination: '/api/backend/orders/:path*',
      },
      {
        source: '/api/users/:path*',
        destination: '/api/backend/users/:path*',
      },
      {
        source: '/api/products/:path*',
        destination: '/api/backend/products/:path*',
      },
      {
        source: '/api/reviews/:path*',
        destination: '/api/backend/reviews/:path*',
      },
      {
        source: '/api/messaging/:path*',
        destination: '/api/backend/messaging/:path*',
      },
      {
        source: '/api/notifications/:path*',
        destination: '/api/backend/notifications/:path*',
      },
      {
        source: '/api/cms/:path*',
        destination: '/api/backend/cms/:path*',
      },
      {
        source: '/api/discounts/:path*',
        destination: '/api/backend/discounts/:path*',
      },
    ];
  },
  images: {
    // Fetch Cloudinary (and other remotes) in the browser. The built-in optimizer
    // was timing out on slow upstream responses and leaving product photos blank.
    loader: 'custom',
    loaderFile: './src/lib/cloudinaryLoader.ts',
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'i.pravatar.cc',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: '127.0.0.1',
        port: '8000',
        pathname: '/media/**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '8000',
        pathname: '/media/**',
      },
      {
        protocol: 'https',
        hostname: 'kaku-craft-backend.onrender.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.azurecontainerapps.io',
        port: '',
        pathname: '/**',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.tiktok.com https://*.tiktok.com",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com data:",
              "img-src 'self' data: blob: https: http://127.0.0.1:8000 http://localhost:8000",
              "media-src 'self' blob: https://www.tiktok.com https://*.tiktok.com https://*.tiktokcdn.com",
              "frame-src 'self' https://www.tiktok.com https://*.tiktok.com",
              "connect-src 'self' http://127.0.0.1:8000 http://localhost:8000 ws://127.0.0.1:8000 ws://localhost:8000 https: wss:",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join('; '),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
