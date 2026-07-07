import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone", // required by apps/web/Dockerfile
  transpilePackages: ["@legalos/db"],
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
  experimental: {
    serverActions: {
      bodySizeLimit: "25mb", // document uploads go through a server action
    },
  },
};

export default nextConfig;
