import { validateApiBase } from "./lib/api-origin.mjs";
validateApiBase(process.env.NEXT_PUBLIC_API_BASE);

export default {
  devIndicators: false,
  transpilePackages: ["@enab/shared"],
  experimental: { cpus: 2 },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};
