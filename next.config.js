/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  // Don't bundle mupdf — it ships its own WASM and uses node:fs at runtime,
  // which webpack mangles. Telling Next.js to require it externally on the
  // server lets the API routes load it normally as a Node ESM module.
  experimental: {
    serverComponentsExternalPackages: ["mupdf"],
  },
  webpack: (config) => {
    config.resolve.alias.canvas = false;
    return config;
  },
};

module.exports = nextConfig;
