import { validateApiBase } from "./lib/api-origin.mjs";
validateApiBase(process.env.NEXT_PUBLIC_API_BASE);

export default {
  devIndicators: false,
  transpilePackages: ["@enab/shared"],
  experimental: { cpus: 2 },
};
