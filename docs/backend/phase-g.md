# Phase G · Final test guide

## Start the local review

Use Node.js 22, pnpm 12.25.1 and Docker Desktop. Run from the Cuog checkout. On Windows, if the temporary tools from the initial setup still exist, prepend them in each PowerShell terminal with the following command. Otherwise use your installed Node 22 and pnpm.

```powershell
$env:Path="$env:TEMP/enab-phase-a-tools/node_modules/node/bin;$env:TEMP/enab-phase-a-tools/node_modules/.bin;$env:Path"
node.exe -v
pnpm.cmd -v
```

In terminal 1, install from the lockfile, start PostgreSQL and run the API. Never overwrite the environment files of an existing installation.

```powershell
pnpm.cmd install --frozen-lockfile
Set-Location apps/api
if (!(Test-Path .env)) { node.exe setup-local.mjs }
docker compose up -d --wait
pnpm.cmd db:migrate
pnpm.cmd dev
```

In terminal 2, generate the test accounts and start the frontend.

```powershell
pnpm.cmd --filter @enab/api local:demo
$env:ENAB_LOCAL_REVIEW="1"
pnpm.cmd --filter web dev --hostname 127.0.0.1
```

Open [local seller review](http://localhost:3000/local-seller) using localhost for the web page. Use only the owner.token value in the page. The UI keeps the token in memory. Disconnect clears the page session. DELETE /api/me/session revokes the server session. Local identities expire after one hour. Running local:demo again creates a fresh store with different IDs. Use fictional data only.

Use [Swagger](http://127.0.0.1:3100/docs) for the full workflow. Switch bearer tokens using Authorize. The printed owner, buyer, carrier, operations and finance are different identities. The other identity has no store access. Do not share console output. Create new UUIDs with PowerShell `[guid]::NewGuid()`. Current UTC timestamps can be generated with `[DateTime]::UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ")`.

The local page covers preferences, order confirmation and preparation, alerts, finance totals, estimated profit and activity counts. It loads the first page of each list. The existing Marketplace and Seller Hub demo routes retain their browser data. Keep NEXT_PUBLIC_API_BASE unset. No checkout integration, real providers, warehouse restocking, uploaded files, live product approval or promotion activation is enabled.

## Suggested manual test order

| Stage | Exercise | Expected outcome |
| --- | --- | --- |
| [A](README.md) | Health, session, denied access and logout | Anonymous 401, wrong store 403, revoked session 401 |
| [B](phase-b.md) | T04 and T05, view and edit grants in separate sessions, revoke mid-edit, review changes and complete the draft | Stale saves fail, history remains. Submission and publishing need the team's listing workflow. |
| [C](phase-c.md) | T06, use the generated pending order, confirm and prepare exactly once using the UI or API, then pack, hand over, deliver and complete | One parcel per line and stable tracking. Duplicate carrier events have no second effect. |
| [D](phase-d.md) | T07, return one of two items, add evidence, approve as operations and settle as finance. Exchange messages and read alerts. | Private thread and a separate paid refund of 150,000 VND |
| [E](phase-e.md) | Include that completed order with fees 15,000 and deductions 0. Check the period before adjustments. Replay a mock payout callback. | Gross 300,000 minus 150,000 refund minus 15,000 fees gives 135,000 VND, recorded once |
| [F](phase-f.md) | Check analytics, costs, promotion drafts and replies | Two completed units, one returned unit. Personal costs leave the ledger unchanged. |
| G | T08, keyboard and screen reader review | Record outcomes and defects before acceptance |

For T08 check A01 keyboard-only paths and A02 focus after errors, navigation and dialogs. Inspect A03 contrast in every state, A04 reflow at 320 CSS px and 200% text, A05 text spacing and A06 primary targets of at least 48 by 48 CSS px. Use NVDA, TalkBack or VoiceOver for A07 announcements and reading order. Check A08 field errors and retained input and A09 reduced motion, captions and audio controls. Record browser, assistive technology, build, account role and observed result. Never record tokens or private evidence.

## Repeat automated verification

Stop the API and web servers before the browser script. Leave the local database running. Run from the repository root.

```powershell
pnpm.cmd --filter @enab/api check
pnpm.cmd --filter @enab/api lint
pnpm.cmd --filter @enab/api build
pnpm.cmd --filter @enab/api test
./scripts/test-fresh-db.ps1
pnpm.cmd --filter web check
pnpm.cmd --filter web build
$env:BROWSER_BIN="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
node.exe scripts/backend-review.mjs
```

The fresh-database script uses a temporary PostgreSQL instance at loopback port 55439, applies migrations twice, runs integration tests and stops the instance. The standard database stays on 55432. The browser script uses the standard database, creates fictional records, starts separate servers on 3100 and 3210, tests the API contract, measures 20 sequential local order reads, runs Playwright and axe, then stops the servers. This sample is not a load test.

## Evidence for the Phase G commit

Node 22.24.0, pnpm 12.25.1, PostgreSQL 17, Next.js 16.5.1 and headless Edge on Windows. Phase C b513403, D 2aaa978, E 15593cd and F 6db0441 are the preceding checkpoints. The Phase G suite passed 15 unit and 29 database/API tests. T04 and the draft portion of T05 are in seller.integration.ts. T06 and T07 use fixture orders in workflow.integration.ts. The browser check covers keyboard confirmation, preference persistence, rejected session feedback, enlarged text, spacing, target sizing and automated scans of the local review, home, seller and cart states. Manual screen-reader and full workflow acceptance remain open.

On 16 December 2026 the final browser run checked 67 documented API paths by count and asserted representative routes. The deliberately invalid session returned 401. Axe reported no violations for the four sampled states. Home, seller and cart had zero horizontal overflow at 320 CSS px. The local review also passed the 320 px check with enlarged and spaced text. Twenty sequential local order-list requests measured 18.5 ms at the 95th percentile in this run. Results vary by machine and database size.
