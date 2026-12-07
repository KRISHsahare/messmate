import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,

  // node-postgres has optional native bindings; leaving it external means the
  // runtime resolves it from node_modules instead of the bundler inlining it.
  serverExternalPackages: ["pg"],

  // `lib/schema.sql` is read at runtime (it is applied to a fresh Postgres
  // database on first use), so it has to be traced into the server bundle.
  outputFileTracingIncludes: {
    "/**/*": ["./lib/schema.sql"],
  },
};

export default nextConfig;
