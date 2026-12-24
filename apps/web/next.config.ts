import path from "node:path";
import type { NextConfig } from "next";
import { ACTION_BODY_LIMIT, PROXY_BODY_LIMIT, SECURITY_HEADERS } from "./src/lib/security-headers";

// The repo root. Next infers a workspace root on its own, but in this monorepo it guesses
// wrong (the domain package is symlinked in from outside apps/web), so it is set here.
const repoRoot = path.resolve(__dirname, "..", "..");

const nextConfig: NextConfig = {
  // Emits a self-contained server bundle with only the dependencies actually used, so the
  // Docker image does not have to carry the whole workspace's node_modules.
  output: "standalone",
  outputFileTracingRoot: repoRoot,
  turbopack: { root: repoRoot },
  // Dev only: lets the app be opened at 127.0.0.1 (a separate cookie jar from other apps on
  // localhost). Next 16 blocks dev resources for any other host, which leaves pages without JS.
  allowedDevOrigins: ["127.0.0.1"],
  // The repo keeps its own guide for agents; without this `next dev` writes an AGENTS.md here.
  agentRules: false,
  poweredByHeader: false,
  // The cards had a page of their own; "Hoje" starts the same session. Old links still arrive here.
  redirects: async () => [{ source: "/:locale(pt|en|es)?/cartoes", destination: "/painel", permanent: false }],
  headers: async () => [{ source: "/:path*", headers: SECURITY_HEADERS }],
  // No page uses next/image: this turns its endpoint (/_next/image) off.
  images: { unoptimized: true },
  experimental: {
    serverActions: { bodySizeLimit: ACTION_BODY_LIMIT },
    proxyClientMaxBodySize: PROXY_BODY_LIMIT,
  },
};

export default nextConfig;
