import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone", // required by apps/web/Dockerfile
  transpilePackages: ["@legalos/db"],
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
};

export default nextConfig;
