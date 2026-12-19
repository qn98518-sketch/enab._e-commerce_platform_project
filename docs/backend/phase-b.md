# Phase B · Seller access and text support

For the shared PostgreSQL backend, use [SEL-09.03 manual tests](assistance.md) for partner listing and packing requests. The legacy setup below uses separate data.

The local API runs on Node 22. Follow the [setup guide](README.md), including the migration command. For an existing Phase A installation, run `pnpm db:migrate` under apps/api and issue fresh fixtures. Older local users have no verified email. The existing frontend still uses browser storage.

## Integration contract

All paths below are relative to /api and require a local bearer session. See [Swagger](http://127.0.0.1:3100/docs) for request bodies. List, thread and history queries accept limit (1–100, default 25) and offset (default 0). IDs are UUIDs. Generate a new UUID per draft, ticket or message and retain it for retries. Repeated IDs return 409 without a second insert.

| Requirement | Endpoint | Server behavior |
| --- | --- | --- |
| SEL-09.01 | GET, PUT /seller/preferences | Persist simple mode per account. Toggling leaves the draft unchanged. The UI owns focus, position, guidance and step rendering. |
| SEL-09.02 | POST, GET /seller/tickets | Create with id, storeId, category and description. List only the requester's current owner stores. |
| SEL-09.02 | GET /seller/tickets/{id}, POST /seller/tickets/{id}/messages | View status and replies or append text using id and message. A follow-up on an answered ticket changes it to open. |
| SEL-09.02 | GET /support/tickets/{id}, POST /support/tickets/{id}/messages | Local agent access by ticket ID. Replies require id, message and status of answered or closed. Closed threads reject further writes. |
| SEL-09.04 | GET /seller/delegation-options | Show the configured choices before confirming the invitation. |
| SEL-09.04 | POST /seller/drafts | Minimal local draft with id, storeId, name and optional description and alt. Reconcile with the team's product draft service before integration. |
| SEL-09.04 | POST, GET /seller/delegations and GET /seller/delegations/{id} | Owner invites by draftId, email, permission and days. Owner lists and inspects grants. One pending or active grant per draft and recipient. |
| UQ01 | POST /delegations/{id}/accept | A matching verified local account presents the invitation token once. |
| UQ02–03 | GET, PATCH /seller/drafts/{id} | View can read. Edit can change name, description or alt with the current revision. No other capability follows from the grant. |
| SEL-09.05 | POST /seller/delegations/{id}/revoke | Send an empty object or a reason. Repeated revocations are safe. |
| SEL-09.05 | GET /seller/delegations/{id}/audit | Original owner with continued store authority sees actors, times, changed draft fields and revocation reason. |
| UQ04 | POST /seller/drafts/{id}/complete | Owner confirms the reviewed revision. Pending and active grants close. Completion does not submit or publish a product. |

HTTP 400 indicates invalid fields, 401 missing or invalid authentication, 403 unavailable or unauthorized resources, 409 conflicting state, duplicate operations or stale revisions, and 429 throttling. Refresh on 409 before attempting another change. Never automatically overwrite a newer draft.

## Manual checks with fictional data

1. Run `pnpm local:session` twice for separate owner and helper identities. Run `pnpm local:session --agent` for a local support fixture. Keep all credentials private. Use the owner token to create two drafts in the owner's store. Toggle simple mode and verify the drafts retain their revisions.
2. Review the recipient, draft, permission and duration before sending. Use the helper's generated email and an allowed duration. The local creation response includes a one-time **localToken**. Pass it to the helper privately. This simulates delivery without sending email. It must never be returned to the owner in a live deployment. The database stores only the digest. If lost, revoke and invite again.
3. Attempt acceptance with a different account, then with the helper. Expect 403 followed by 200. Repeating acceptance returns 409. Confirm view-only access rejects PATCH and the second draft is inaccessible.
4. Revoke, invite again with edit, and accept. Save a change with revision 1. Retry the same revision and expect 409. Verify the owner sees both versions in the audit. Keep the helper tab open, revoke, then retry reading and saving. Both should return 403.
5. With a fresh grant, try completing as the helper and expect 403. As owner review the current revision and complete. Confirm the helper loses access and the owner can still inspect the history.
6. Submit a text ticket. Check another account cannot read it. Use the agent session and ticket ID to respond, then supplement as the requester. Close as the agent and verify the ordered thread and rejection of new messages.

## Design and boundaries

Each delegation stores a single scope and invitation on one row. Store ownership comes from the draft and current memberships. All grant mutations and draft access take the same draft lock before checking permissions. Successful edits and audit entries commit together. Expiration is evaluated on access, without relying on a scheduled job. Defaults are INVITE_HOURS=24 and GRANT_DAYS=1,7,30 in .env.runtime. Days run from acceptance. These values, editable fields and completion rules remain provisional.

The local agent flag is operator-created. Agent access by ticket ID is for demonstration only. Define support assignment, retention, verified email delivery and Supabase authorization before deployment. The API role can read audit history and write new events, without update or delete permission. Restrict access to the database and protect audit snapshots as private seller data.

Run `pnpm test` for boundaries and denied capabilities and `pnpm test:db` for authorization, concurrency, revision checks, ticket isolation and audit evidence. Publication, order and finance routes do not exist yet. Their denials are policy tests only. Add endpoint tests when those modules integrate. Frontend confirmation, keyboard and screen-reader checks remain pending.
