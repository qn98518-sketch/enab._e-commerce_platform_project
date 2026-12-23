# Production registration investigation — 23/12/2026

**Closed by user:** the user confirmed the person entered the wrong login information. No Auth fix/deployment or further signup UAT is requested for this incident. The remaining-UAT section below records the earlier investigation boundary, not an active request.

## Scope and current result

Investigated the report that registration appeared successful but the login email did not exist. At the investigation time, Production was application commit c252e9b176746b5edd651a893ab86836e9b470a5, deployment dpl_JAHyx9oLwwSLypNF5cT9dtfwm26M. No application-code fix or new deployment was justified by the observed results. Added a reusable browser regression harness only; later release/handover status is recorded in docs/handover/CURRENT_STATE.md.

Live checks were read-only. The exact reported email has zero rows in both auth.users and enab.account. A similar but different email has an Auth user created on 19/12, an email confirmation and a business profile. The difference was explained privately to the project owner; customer emails/IDs are intentionally not recorded here. These findings suggest a possible login-identifier mismatch, but do not prove which address was entered in the original registration. The original registration URL/time is still needed to correlate that specific report.

## Live configuration and logs

- Public Production registration page returned 200. Its downloaded assets reference only project qkafgpdhtqqwduoyojcx.
- Public Auth settings: email enabled, signup enabled, email confirmation required (mailer_autoconfirm=false). Confirmation was not disabled for testing.
- Runtime enab_app has EXECUTE on enab.bind_auth_account and enab.auth_session_deadline.
- enab.account is bound by the API after verified authentication, rather than by the initial unverified signup. Absence of a business profile alone would not establish signup failure; auth.users was checked independently.
- The bounded default last-24-hour log query found successful confirmation-request/repeated-signup events, but none tied to the exact reported email. This is not evidence that the reported user never submitted a signup outside the inspected window or under another email.
- Project health check completed without a listed health issue. Separate warnings for disabled leaked-password protection and overlapping workspace-file SELECT policies were observed; they do not establish this signup incident's cause and were not changed. See [password protection documentation](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) and [policy performance guidance](https://supabase.com/docs/guides/database/database-linter?lint=0006_multiple_permissive_policies).

## Verification

21 focused unit/contract tests passed: registration outcome, field validation, redirects, recovery state, session synchronization, return paths, verified-user/profile binding, expired/revoked/locked sessions and seven-day deadline handling. These tests use fixtures and do not insert cloud accounts.

9/9 browser cases passed against the actual Production page/JavaScript, using isolated fresh browser contexts and intercepted Auth responses:

1. Invalid fields do not submit a signup request.
2. New unconfirmed email shows pending confirmation, not a signed-in state.
3. Repeated unconfirmed signup remains pending confirmation.
4. Obfuscated existing-user response is rejected as a new signup.
5. Explicit duplicate-email response is shown as an error.
6. Rate limit is shown as an error.
7. Mailer/server failure is not shown as success.
8. Empty HTTP 200 response is not shown as success.
9. Network failure is not shown as success.

The harness mocks Supabase Auth only; these browser cases do not prove real mail delivery or new-user insertion. All Auth writes were fulfilled/blocked in the isolated browser and no real account, email, password, role, migration or session settings were created/changed. The first harness iteration lacked the API-version/CORS response headers required by the installed SDK to expose modern duplicate-email codes; the fixture was corrected and the full matrix rerun. That mismatch was a harness issue, not an application defect.

Harness: [scripts/registration-ui.mjs](../scripts/registration-ui.mjs). Run from source with node scripts/registration-ui.mjs. Optional REGISTRATION_UI_BASE selects a test deployment; REGISTRATION_UI_REPORT writes a sanitized JSON receipt. Latest sanitized [browser result](../docs/handover/registration-production-regression.json).

## Remaining real UAT

A controlled, previously unregistered mailbox is still needed for signup → real mail receipt → confirmation → first password login → profile binding. The user has been asked for that mailbox and the reported registration URL/time. Do not claim this complete end-to-end test has passed, use the exposed screenshot password, register a customer email, auto-confirm an account or insert an Auth record directly to bypass the missing step.

No app deployment or commit/push was performed in this investigation. No causal fix has been claimed for an incident that has not been reproduced.
