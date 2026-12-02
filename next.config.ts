import type { NextConfig } from "next";

/**
 * `output: "standalone"` is REQUIRED for the Docker build.
 * It makes `next build` emit a self-contained server into `.next/standalone`
 * (including a `server.js` entrypoint and the pruned node_modules needed at
 * runtime). Without it, the Dockerfile's
 * `COPY --from=builder /app/.next/standalone ./` step fails because the
 * directory is never produced.
 */
const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["stripe"],
  outputFileTracingIncludes: {
    "/api/store/download/*": ["./store-assets/eternal-rivals-300dpi.jpg"],
  },
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;
