/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // @b2b/pricing and @b2b/proposal ship compiled ESM in dist/; build them
  // (npm run build -w @b2b/pricing -w @b2b/proposal) before running the web app.
  experimental: {
    // These must not be bundled by the server compiler: React-PDF (native-ish),
    // node-postgres, and @b2b/db (reads SQL migration files via fs at runtime).
    serverComponentsExternalPackages: ['@react-pdf/renderer', 'pg', '@b2b/db'],
  },
};

export default nextConfig;
