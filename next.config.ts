import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Image Docker minimale : `next build` produit un serveur autonome.
  output: "standalone",
  // Ne pas annoncer la techno du serveur
  poweredByHeader: false,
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
