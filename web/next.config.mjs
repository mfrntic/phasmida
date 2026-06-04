import path from 'node:path';
import { fileURLToPath } from 'node:url';

const configDir = path.dirname(fileURLToPath(import.meta.url));
const storageContainer = process.env.AZURE_STORAGE_CONTAINER || 'phasmida';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  output: 'standalone',
  outputFileTracingRoot: configDir,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.blob.core.windows.net',
        port: '',
        pathname: `/${storageContainer}/**`,
      },
    ],
  },
  turbopack: {
    root: configDir,
  },
};

export default nextConfig;
