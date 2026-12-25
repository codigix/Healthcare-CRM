for (const name of ['NEXT_PUBLIC_API_URL', 'BACKEND_URL']) {
  if (!process.env[name]) throw new Error(`${name} is missing. Set it in frontend/.env.development or frontend/.env.production.`);
}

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
  // The shared data (src/data/serverStore.ts) is reached through this site's own address, so any computer that
  // opens http://<server-computer>:3000 reads and saves the same data.
  async rewrites() {
    const backend = process.env.BACKEND_URL.replace(/\/+$/, '');
    return [{ source: '/api/store/:path*', destination: `${backend}/api/store/:path*` }];
  },
  experimental: {
    missingSuspenseWithCSRBailout: false,
    webpackBuildWorker: true,
    optimizePackageImports: ['lucide-react', 'recharts'],
  },
};

module.exports = nextConfig;

