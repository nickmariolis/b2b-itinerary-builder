/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // @b2b/pricing and @b2b/proposal ship compiled ESM in dist/; build them
  // (npm run build -w @b2b/pricing -w @b2b/proposal) before running the web app.
  experimental: {
    // React-PDF (PDF route) must not be bundled by the server compiler.
    serverComponentsExternalPackages: ['@react-pdf/renderer'],
  },
};

export default nextConfig;
