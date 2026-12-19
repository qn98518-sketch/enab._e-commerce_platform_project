# Local API · Phases A–G

[Shared database and session refresh](database.md) · [Partner assistance tests](assistance.md) · [Team documentation](../README.md)

**Current shared database** — Start with the [team handoff](../overall/handoff.md), [frontend quickstart](../frontend/README.md) and [REST route index](../frontend/routes.md). Use `shared:start` and `shared:demo` for the team schema. The original development mode below uses separate records.

## Legacy local mode

See the [final test guide](phase-g.md) for cross-phase scenarios and the local seller page. Run these commands from the repository root with Docker Desktop running, Node 22 and pnpm 12.25.1.

```sh
pnpm install --frozen-lockfile
cd apps/api
node setup-local.mjs
docker compose up -d --wait
pnpm db:migrate
pnpm dev
```

Run setup once per checkout. Skip setup if both environment files already exist. The script generates ignored files with random credentials. Compose and owner commands use `.env`. Nest loads `.env.runtime`, which excludes the database owner password. Keep both files private. Edit PORT and WEB_ORIGIN in the runtime file. PostgreSQL initializes passwords only when creating a new volume. Keep the same credentials when restarting.

The API listens on [127.0.0.1:3100](http://127.0.0.1:3100/api/health). Open [Swagger](http://127.0.0.1:3100/docs) or [OpenAPI JSON](http://127.0.0.1:3100/docs-json). Stop the API with Ctrl+C and stop PostgreSQL with `docker compose stop`. The volume persists.

## Manual acceptance

1. GET /api/health must return 200 and data.status equal to ok. Check X-Request-Id.
2. GET /api/me without a token must return 401. In another terminal under apps/api run `pnpm local:session` twice. Each command creates a distinct fictional store and owner and prints a one-hour bearer token once. Keep tokens out of tickets, screenshots and Git.
3. In Swagger use Authorize with the first raw token. GET /api/me must return only the first user ID in data.
4. GET /api/stores/{storeId}/access should return owner for the first store, 403 for the second and 400 for an invalid UUID.
5. DELETE /api/me/session should return data.revoked equal to true. Reusing that token must return 401. Check that the second token still works.

## Verification

From apps/api run `pnpm check`, `pnpm lint`, `pnpm build`, `pnpm test` and `pnpm test:db`. Database tests require the migrated local container. They create unique fixtures and clean up those records. Unit tests and database tests are separate. Run `pnpm --filter web check` for the frontend.

Edit src/database/schema.ts and run `pnpm db:generate` for future schema changes. Review SQL, indexes and explicit grants before applying. Never edit a migration after applying it. The initial migration assumes the role created by init.sql.

## Design and limits

One Nest application with a global rate limiter, authenticated routes by default, Zod parameter validation, an explicit store membership policy and a database module. The API role can read memberships, local identity fields, session hashes and audit history, revoke sessions, append audit events and operate on seller records using explicit grants. It cannot create users, assign roles or edit audit records. Store isolation currently depends on server policy checks. No Supabase or RLS is configured. No browser database access is intended.

Authentication is a development fixture. Tokens are random, stored as SHA-256 digests and checked on each request. Revocation and audit insertion share a transaction. Replace local issuance and verification with Supabase Auth after project approval. The process refuses production mode. The database host, port and name are fixed to local PostgreSQL 17 on 127.0.0.1:55432 in enab_local. The compose owner is privileged and reserved for setup, tests and fixture creation.

Helmet, loopback binding, a single configured browser origin and an in-memory 100 requests per minute per IP per route limit apply locally. Request logs include request ID, method and status. Responses use the guide's proposed envelope pending frontend agreement. Keep NEXT_PUBLIC_API_BASE unset. The prototype expects raw product responses and this phase has no catalog endpoints.

See the [Phase B API and manual tests](phase-b.md) and [requirements and decisions](../overall/requirements-tracker.md).

[Phase C · Orders and shipping](phase-c.md)

[Phase D · Returns and communication](phase-d.md)

[Phase E · Finance and reconciliation](phase-e.md)

[Phase F · Seller growth](phase-f.md)

[Phase G · Final test guide](phase-g.md)
