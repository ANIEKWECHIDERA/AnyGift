import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/v1/events/*/draw/feasibility": ["./scripts/matching-worker.mjs", "./src/features/matching/*.ts", "./node_modules/server-only/**"],
    "/api/v1/events/*/draw": ["./scripts/draw-candidate-worker.mjs", "./src/features/matching/*.ts", "./node_modules/server-only/**"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
