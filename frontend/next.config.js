/** @type {import('next').NextConfig} */
const nextConfig = {
  // Lets a production build live beside a running `next dev` (which uses .next).
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: true,
  swcMinify: true,
  staticPageGenerationTimeout: 120,
  eslint: { ignoreDuringBuilds: true },
  // The codebase type-checks cleanly (`npm run typecheck`), so a type error now
  // fails the build instead of shipping a broken page.
  typescript: {
    ignoreBuildErrors: false,
    tsconfigPath: './tsconfig.json',
  },
  // The shared JSON data (src/data/serverStore.ts) is reached through this site's own address, so any computer that
  // opens http://<server-computer>:3000 reads and saves the same files on the server computer.
  async rewrites() {
    const backend = (process.env.BACKEND_URL || 'http://localhost:5000').replace(/\/+$/, '');
    return [{ source: '/api/store/:path*', destination: `${backend}/api/store/:path*` }];
  },
  experimental: {
    missingSuspenseWithCSRBailout: false,
    webpackBuildWorker: true,
    optimizePackageImports: ['lucide-react', 'recharts', 'date-fns'],
  },
};

module.exports = nextConfig;

