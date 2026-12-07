import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // ponytail: compiler off until existing hook-rule violations are fixed.
  reactCompiler: false,
  // Hide the floating Next.js dev indicator in local dev.
  devIndicators: false,
  // Extra hosts that may load the dev server, e.g. your Mac's LAN IP for
  // testing on a phone. Next 16 blocks dev assets for any host but localhost.
  allowedDevOrigins:
    process.env.DEV_ALLOWED_ORIGINS?.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean) ?? [],
};

export default nextConfig;
