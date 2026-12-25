const configFailures = new Map([
  ["DATABASE_URL is required", "MISSING_DATABASE_URL"],
  [
    "Supabase database/Auth configuration is invalid",
    "INVALID_CONNECTION_CONFIG",
  ],
  [
    "SUPABASE_URL must identify the configured hosted project",
    "INVALID_AUTH_PROJECT_URL",
  ],
  [
    "Only the configured Supabase project database is allowed; local databases are disabled",
    "DATABASE_PROJECT_MISMATCH",
  ],
  ["Supabase database connections require TLS", "DATABASE_TLS_REQUIRED"],
  [
    "Database URL query overrides are not allowed",
    "DATABASE_URL_OVERRIDE_DENIED",
  ],
  ["Use a dedicated Supabase runtime role", "INVALID_RUNTIME_ROLE"],
  ["Database schema 2.1 is required", "SCHEMA_VERSION_MISSING"],
]);

export type StartupPhase =
  | "configuration"
  | "schema-version"
  | "auth-business-schema"
  | "application"
  | "listen";

// Report only fixed labels / driver codes. Never serialize an error, URL or SQL.
export function startupFailureSummary(
  error: unknown,
  phase: StartupPhase,
): string {
  let current = error;
  let reason = "UNCLASSIFIED_STARTUP_ERROR";
  for (
    let depth = 0;
    depth < 4 && current && typeof current === "object";
    depth++
  ) {
    const value = current as {
      message?: unknown;
      code?: unknown;
      cause?: unknown;
    };
    if (typeof value.message === "string") {
      const known = configFailures.get(value.message);
      if (known) {
        reason = known;
        break;
      }
      if (value.message.startsWith("Auth database is not ready.")) {
        reason = "AUTH_SCHEMA_NOT_READY";
        break;
      }
      if (value.message.startsWith("Business database is not ready.")) {
        reason = "BUSINESS_SCHEMA_NOT_READY";
        break;
      }
    }
    if (
      typeof value.code === "string" &&
      /^[A-Z0-9_]{2,50}$/.test(value.code)
    ) {
      reason = value.code;
      break;
    }
    current = value.cause;
  }
  return `API startup failed [${phase}; ${reason}].`;
}
