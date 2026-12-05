import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // ponytail: compiler off until existing hook-rule violations are fixed.
  reactCompiler: false,
  // Hide the floating Next.js dev indicator in local dev.
  devIndicators: false,
};

export default nextConfig;
