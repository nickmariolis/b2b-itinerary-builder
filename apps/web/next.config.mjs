/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // @b2b/pricing ships compiled ESM in dist/; build it (npm run build -w @b2b/pricing)
  // before running the web app. transpilePackages is not needed for plain JS dist.
};

export default nextConfig;
