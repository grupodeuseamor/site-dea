import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
    agentUpgrade: "security",
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Repassa a API pelo domínio do site: o cookie de sessão precisa ser do mesmo host que o lê.
  // Resolvido no build, então mudar `API_URL` exige novo deploy.
  async rewrites() {
    const apiUrl = process.env.API_URL?.trim().replace(/\/+$/, "");
    return apiUrl ? [{ source: "/api/v1/:path*", destination: `${apiUrl}/:path*` }] : [];
  },
  images: {
    // Default do Next 16 é [75]; 50 é usado na foto de fundo do rodapé.
    qualities: [50, 75],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.googleusercontent.com",
      },
    ],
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
