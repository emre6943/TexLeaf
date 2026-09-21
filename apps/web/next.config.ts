import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `packages/shared` ships raw TypeScript (its `main` points at `src/index.ts`),
  // so Next has to compile it rather than treat it as runtime code. Turbopack does
  // this for workspace packages automatically; declaring it keeps the webpack path
  // and every future build mode honest.
  transpilePackages: ["@texleaf/shared"],

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none';" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
    ];
  },
};

export default nextConfig;
