import type { NextConfig } from "next";

// cacheComponents is left off on purpose: app/api/wfs/route.ts (spec 0001)
// uses `export const dynamic = "force-dynamic"`, which cacheComponents rejects.
const nextConfig: NextConfig = {};

export default nextConfig;
