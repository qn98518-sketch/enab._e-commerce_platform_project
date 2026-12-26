# Admin V1.3 · manual testing on Windows

**No local database?** Follow the [standalone demo guide](khoi-dong-nhanh.vi.md). Use port 4320 for the checklist below, skip the two-terminal setup, and expect fewer records than a copy of an existing project database.

This guide covers the Next.js portal at [127.0.0.1:4310/admin/portal](http://127.0.0.1:4310/admin/portal). Port 4311 serves the separate Admin-00 reference preview. Existing marketplace review links remain available.

## Start safely

Use the Cuog working tree, Docker Desktop, the existing enab-cuong-postgres-1 container and the existing apps/api/.env PG_PASSWORD. This workflow was tested on Windows with Node 24 and Edge. Use the project's Node 22 runtime with parseEnv support or newer. Install dependencies with pnpm install --frozen-lockfile if missing.

Open **PowerShell 1** in the repository and run

```powershell
Set-Location D:\enab._e-commerce_platform_project
docker start enab-cuong-postgres-1
docker exec enab-cuong-postgres-1 pg_isready -U enab_owner -d enab_local
pnpm admin:web
```

Expect “accepting connections”, then Next.js “Ready”. The web command builds @enab/shared first. Keep this terminal open.

Open **PowerShell 2** and run

```powershell
Set-Location D:\enab._e-commerce_platform_project
pnpm admin:manual
```

This command copies enab_local into a temporary PostgreSQL database, adds fictional UAT records, and runs the local NestJS service on port 4313. Expect 11 private keys labeled by role. Keep this terminal open. **Pressing Enter in this terminal ends the test and discards the copy.** The copy contains local project data. Keep it and its keys private. No shared Supabase project is required.

1. Visit [Admin Portal](http://127.0.0.1:4310/admin/portal) in a private browser window. Use the exact host and port. An old browser session can be cleared by closing the private window.
2. Enter an invalid key. Expect a Vietnamese error and no dashboard.
3. Paste only the value beside verification in PowerShell 2. Choose **Đăng nhập**. Expect **Tổng quan vận hành**, a teal hero and the menus available to Verification Officer.
4. Click the AD account button to sign out before switching roles. Sessions expire after one hour. Sign in again using the key from the same running terminal. Keep the manual service running during the entire checklist.
5. Append a hash below to the portal URL, for example [seller applications](http://127.0.0.1:4310/admin/portal#seller-app). Ctrl+K opens the screen directory. The profile selects the role. Typing a URL cannot grant a permission.

## Checks by phase

Use only fictional records or the temporary copy. Record the ID of any item you create. Search is case insensitive. Choose **Chi tiết** for an item, select an available action, enter a reason, then choose **Xác nhận thao tác**. Check the state after refreshing. Some screens are empty when no channel event exists.

|Phase and role|Steps|Expected result|
|---|---|---|
|01 · verification|Open the dashboard, resize to 390 px, toggle the menu, return to desktop and press Ctrl+K.|Header and cards reflow. The narrow screen has a slide-out sidebar. The directory contains the role’s screens.|
|02 · system|Open #roles, #permissions, #sessions and #access-log. In #staff create a staff member with name UAT, role catalog and scope catalog. Open #role-assignments and approve it. Save the generated code privately. Log in with that key in another browser profile. Lock the staff member from the system profile and refresh the second profile.|The assigned key appears once on approval. The second session loses access after locking. The bootstrap System Administrator role cannot disable itself.|
|03 · verification|At #seller-app search UAT Seller. Choose Duyệt and submit an empty reason, then a valid one. Reload and open #stores.|The empty reason blocks submission. Approval changes the application to Đã duyệt and creates a shop named UAT Seller. Do this only once per copy.|
|04 · catalog|Open #buyers directly, then #stores. Copy an active shop ID. In #taxonomy create a unique category with - as the parent. Activate it, copy its ID, create a draft in #products and a variant in #variants. Activate the variant, then adjust inventory in #inventory.|Buyers are denied. Stores are readable. The draft and SKU persist. A reduction below reserved stock is rejected. A valid adjustment appears in #stock-history.|
|04 · content|Create a banner at #banners. Submit, approve, publish, then hide. Check #cms-versions after each change.|Publishing is unavailable before approval. Published content receives a local content record. Hiding ends its visibility.|
|05 · operations|Compare #orders, #order-items and #order-timeline. Confirm a pending test order if present.|Only valid actions appear. Successful confirmation updates the order. Shipment transitions depend on packaging and payment evidence.|
|05 · support|Find UAT Support in #tickets. Assign it and use the reply action. Enter the message in the reason field. Open #support-messages, reopen and resolve the ticket.|The reply is stored and the ticket moves through processing, waiting and resolved states. #physical uses local assistance requests. A cancellation releases the reserved slot.|
|06 · finance|Review #payments, #reconcile, #bank-accounts and #fees. Create a test fee policy. Try to complete an unconfirmed transaction if one is present.|Account details are masked. Amounts are compared against local orders. A role key alone cannot supply settlement evidence or transfer funds.|
|07 · b2b|Find UAT Bulk in #b2b-app. Grant Pilot and check #b2b-assessments, #b2b-grants and #b2b-enforcement.|For an eligible active shop there is one Pilot grant. A later grant change adds a history entry. The fixture requires an active shop.|
|08 · academy|Create a course in #courses, submit, approve, publish and refresh. Also create a workshop with capacity 1.|The workflow progresses from draft to published. Learner progress, certification and waitlist events are tested by the API suite.|
|09 · moderator|Find UAT Post in #posts. Approve, hide and restore it. Check #moderation-history.|Status and moderation history reflect each decision. Auction bids require an open lot and a higher amount.|
|09 · impact|Inspect #consents and #beneficiaries. Create a report in #impact-report. Use only fictional data.|The report persists. Beneficiary approval requires valid consent, an approved claim and the matching owner.|
|10 · system|Open #audit and #access-log. Export CSV. Try an operation in two browser tabs using the same original row.|The logs distinguish business changes and access. The second stale update fails with 409 in Network. Refresh to see the first result.|

For all titles, fields and state transitions see [screens](screens.md) and [permissions](permissions.md). The HTML design reference is available under [Admin-00](README.md). The operational portal uses role-specific data and real local IDs. Demo-only shortcuts and the all-access demo role are intentionally excluded.

## Finish and repeat

Press Enter in PowerShell 2. Wait for it to return to the prompt. The random ops_test_ database is discarded. A new manual run starts with a fresh copy and different keys. Stop Next.js with Ctrl+C in PowerShell 1 when finished. Leave the Docker volume intact.

To repeat the automated tests, keep PowerShell 1 running, stop the manual service first and run these commands in PowerShell 2

```powershell
pnpm admin:test
pnpm admin:browser
```

Expect 11 role results, three Axe checks and a final browser count of 150. Each run uses a separate copy. Browser automation uses Edge by default. If port 4313 is occupied, close the previous test server. If the web app cannot resolve @enab/shared/academy, stop it and restart with pnpm admin:web.

## Integration boundaries

The Node/TypeScript NestJS service uses pg, Zod, parameterized SQL and the existing enab and cuog schemas. Additional records, reviews, roles, sessions, audit and receipts live under admin_ops. Login keys issued by the terminal are development credentials. The Next.js proxy runs in development on loopback only. It uses an HTTP-only session cookie. There is no production SSO, hosted deployment or external payment integration here.

Screen-specific actions span direct SQL changes, independent review decisions, and generic workflow transitions. Imported data such as learning events and live bids requires an authenticated channel adapter. Provider confirmations require a separate receipt. The tests supply local events. The service does not call banks, send payouts, or connect external websites automatically. The 150-screen check covers navigation, headings, data requests and rendering. It does not certify every business transition, visual detail or accessibility requirement.
