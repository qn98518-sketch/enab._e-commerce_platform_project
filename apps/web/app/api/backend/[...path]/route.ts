import { getVercelOidcToken } from "@vercel/oidc";
import { proxyBackend } from "@/lib/backend/proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const serviceUrl = process.env.API_SERVICE_URL;
  return proxyBackend(request, (await context.params).path, {
    upstream: serviceUrl || process.env.API_UPSTREAM_URL,
    deployed: process.env.VERCEL === "1",
    internalBinding: Boolean(serviceUrl),
    oidc: async () => getVercelOidcToken(),
  });
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
