import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  // Next 16.3 + Vercel's adapter skips next-server.js.nft.json when standalone
  // is on; Vercel ignores standalone anyway. Keep it for Docker / self-host.
  ...(process.env.VERCEL ? {} : { output: "standalone" as const }),
  turbopack: {
    root: process.cwd(),
  },
  // Minification stays on. With turbopackMinify off the home route shipped
  // 3.04 MB of raw JS (626 KB gzip) and the palace grid took 6.3s to appear
  // on a throttled phone profile. Measured 2026-12-11, see SCORECARD.md.
};

export default nextConfig;
