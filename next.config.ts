import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Image Docker minimale : `next build` produit un serveur autonome.
  output: "standalone",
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
