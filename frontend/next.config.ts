import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Don't advertise the framework in an X-Powered-By header.
  poweredByHeader: false,
  // undici (lib/publicFetch.ts) is plain Node code: load it from
  // node_modules instead of bundling it, which keeps the VPS build in memory.
  serverExternalPackages: ["undici"],
  // The Docker build on the VPS skips the type check: CI (check.yml) runs
  // `tsc --noEmit` before every deploy, and the check alone runs the small
  // server out of memory.
  typescript: {
    ignoreBuildErrors: process.env.NEXT_SKIP_TYPECHECK === "1",
  },
  // List thumbnails go through the image optimizer (lib/thumbnail.ts), so
  // phones get a ~20-60 KB WebP instead of the publisher's full image.
  // Feeds can use any host. Private/local addresses stay blocked (Next's
  // default), and Caddy only serves /_next/image to signed-in browsers.
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "**" },
    ],
    formats: ["image/webp"],
    minimumCacheTTL: 7 * 24 * 60 * 60,
    maximumDiskCacheSize: 500 * 1024 * 1024,
    maximumResponseBody: 15 * 1024 * 1024,
  },
  // Memoizes components and hooks automatically. Keep `pnpm lint` clean:
  // the react-hooks compiler rules flag code it can't optimize.
  reactCompiler: true,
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
