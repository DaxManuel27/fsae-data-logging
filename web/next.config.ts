import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // signals.json is read at request time (lib/signals.ts); ship it with the API routes on Vercel.
  outputFileTracingIncludes: {
    "/api/run": ["./data/signals.json"],
  },
};

export default nextConfig;
