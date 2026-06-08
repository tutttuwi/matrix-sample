import type { NextConfig } from "next";
import path from "node:path";

const matrixBrowserEntry = path.join(
  process.cwd(),
  "node_modules/matrix-js-sdk/lib/browser-index.js",
);

const nextConfig: NextConfig = {
  webpack: (config, { isServer }) => {
    config.resolve = {
      ...config.resolve,
      alias: {
        ...config.resolve?.alias,
        // SSR とクライアントで main / browser の二重読み込みを防ぐ
        "matrix-js-sdk": matrixBrowserEntry,
      },
    };

    if (!isServer) {
      config.experiments = {
        ...config.experiments,
        asyncWebAssembly: true,
      };
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
      };
    }
    return config;
  },
};

export default nextConfig;
