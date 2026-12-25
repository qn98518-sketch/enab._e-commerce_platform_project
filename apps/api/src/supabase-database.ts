import type { PoolConfig } from "pg";

// No local/test-mode exception: every active database connector uses this policy.
export function supabaseDatabaseOptions(
  env: NodeJS.ProcessEnv,
  admin = false,
): PoolConfig {
  const raw = admin ? env.DATABASE_ADMIN_URL : env.DATABASE_URL;
  if (!raw)
    throw new Error(
      admin ? "DATABASE_ADMIN_URL is required" : "DATABASE_URL is required",
    );
  let url: URL, auth: URL;
  try {
    url = new URL(raw);
    auth = new URL(env.SUPABASE_URL ?? "");
  } catch {
    throw new Error("Supabase database/Auth configuration is invalid");
  }
  const ref = /^([a-z0-9]{20})\.supabase\.co$/.exec(auth.hostname)?.[1];
  if (
    !ref ||
    auth.protocol !== "https:" ||
    auth.username ||
    auth.password ||
    auth.search ||
    auth.hash
  )
    throw new Error("SUPABASE_URL must identify the configured hosted project");
  const user = decodeURIComponent(url.username);
  const direct = url.hostname === `db.${ref}.supabase.co`;
  const pooler =
    /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) &&
    user.endsWith("." + ref);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    (!direct && !pooler) ||
    !url.password ||
    url.pathname !== "/postgres" ||
    url.hash ||
    !["", "5432", "6543"].includes(url.port)
  )
    throw new Error(
      "Only the configured Supabase project database is allowed; local databases are disabled",
    );
  if (env.DATABASE_TLS === "false")
    throw new Error("Supabase database connections require TLS");
  // pg-connection-string lets query parameters override the hostname/user/database.
  // Only accept the SSL hint copied from Supabase; verified TLS below takes precedence.
  for (const key of url.searchParams.keys())
    if (key !== "sslmode")
      throw new Error("Database URL query overrides are not allowed");
  if (!admin && /^(postgres|supabase_admin|enab_owner)(\.|$)/i.test(user))
    throw new Error("Use a dedicated Supabase runtime role");
  url.search = "";
  const serverless = !admin && env.VERCEL === "1";
  // Serverless instances can freeze with idle session connections still held.
  // The active API uses unnamed queries + explicit transactions/SET LOCAL only.
  // Reuse the same hosted pooler, role and verified TLS in transaction mode.
  if (serverless && pooler) url.port = "6543";
  return {
    connectionString: url.toString(),
    ssl: {
      rejectUnauthorized: true,
      ...(env.DATABASE_CA ? { ca: env.DATABASE_CA.replace(/\\n/g, "\n") } : {}),
    },
    max: serverless ? 2 : 5,
    min: serverless ? 0 : 1,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
    connectionTimeoutMillis: 20000,
    idleTimeoutMillis: serverless ? 10000 : 60000,
    application_name: "enab-api",
  };
}
