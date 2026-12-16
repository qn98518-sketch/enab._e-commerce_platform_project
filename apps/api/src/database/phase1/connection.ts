import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { z } from "zod";

const config = z.object({
  ENAB_DATABASE_URL: z.string().url(),
  ENAB_DATABASE_CA_FILE: z.string().min(1).optional(),
});

// Deliberately separate from localPool and the Drizzle migration owner.
// Explicit connection fields prevent URL options from overriding TLS settings.
export function phase1Pool(env: NodeJS.ProcessEnv = process.env) {
  const settings = config.parse(env);
  const url = new URL(settings.ENAB_DATABASE_URL);
  const user = decodeURIComponent(url.username);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    url.search ||
    url.hash ||
    !url.hostname ||
    !user ||
    !url.password ||
    !/^\/[\w-]+$/.test(url.pathname) ||
    /^(postgres|supabase_admin|enab_owner)(\.|$)/i.test(user)
  )
    throw new Error(
      "Use a dedicated Phase 1 runtime role and a plain PostgreSQL URL",
    );
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  return new Pool({
    host: url.hostname.replace(/^\[|\]$/g, ""),
    port: Number(url.port || 5432),
    user,
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    ssl: local
      ? false
      : {
          rejectUnauthorized: true,
          ...(settings.ENAB_DATABASE_CA_FILE && {
            ca: readFileSync(settings.ENAB_DATABASE_CA_FILE, "utf8"),
          }),
        },
    max: 5,
    connectionTimeoutMillis: 5000,
    query_timeout: 10000,
  });
}
