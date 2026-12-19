# Explaining the enab. seller backend

[Bản tiếng Việt kèm bảng thuật ngữ và câu hỏi ôn tập](presentation-guide.vi.md)

Use the opening for a short update. For a technical review, show the permission demo, trace one request through the code, then explain the order example. The [team handoff](handoff.md) covers outstanding decisions and [frontend guide](../frontend/README.md) covers setup.

## 30-second introduction

> My responsibility was the Stage 1 seller backend. We built a local NestJS API that lets sellers manage drafts, ask for help, process orders and review their finances. The backend checks who is acting, which shop or draft they can access, and whether the requested action is valid. I manually tested authentication and seller assistance in Swagger. The rest of the workflow has automated coverage and still needs a joint frontend review.

### Giới thiệu bằng tiếng Việt

> Mình phụ trách backend cho các chức năng của người bán trong giai đoạn 1. Ví dụ, chủ gian hàng có thể nhờ một người khác chỉnh sửa mô tả sản phẩm. Người hỗ trợ chỉ được sửa bản nháp đã được cấp quyền và không được xem đơn hàng hay doanh thu của shop. Chủ shop có thể xem lịch sử thao tác và thu hồi quyền. Mình đã kiểm thử thủ công phần xác thực và hỗ trợ người bán trên Swagger. Các phần còn lại đã có kiểm thử tự động và cần được kiểm tra thêm khi tích hợp giao diện.

## How we worked

1. Read the requirements assigned to Cường and mapped them to [phases and IDs](requirements-tracker.md). For each action, identify the actor, the data they can touch, the allowed change and a failure case.
2. Used the team's chosen stack. Node.js 22 runs TypeScript compiled to JavaScript. NestJS organizes REST controllers and services. Zod validates input. Drizzle runs parameterized PostgreSQL queries and transactions. Swagger exposes the HTTP contract. Socket.IO signals inbox changes.
3. Built the workflows locally, then compared the team's SQL v2.0 with the v2.1 design. Kept the supplied SQL files and added [numbered migrations](../../apps/api/shared/sql). The latest local version is 2.1-cuog.2. It is a team review candidate.
4. Tested success and failure paths on disposable PostgreSQL, ran build and lint checks, committed changes and pushed to Cuog. Manual Swagger testing exposed expired sessions. We added a local refresh command that preserves test records and keeps the one-hour lifetime.
5. Documented [87 HTTP method and path combinations](../frontend/routes.md) and the remaining client differences. A route count includes local simulations and does not measure completed user stories.

## Five-minute demonstration

### Minute 1 — Start with an existing shop

Follow [setup](../frontend/README.md) once. For a previously initialized checkout, use two PowerShell terminals in apps/api with Node 22 and Docker Desktop running. If the updated API is already running, skip terminal 1.

```powershell
docker compose up -d --wait
pnpm.cmd shared:migrate
pnpm.cmd build
pnpm.cmd shared:start
```

In terminal 2, enter your saved demo shop UUID. For a new demo only, use `$s = node dist/shared/demo.js | Out-String | ConvertFrom-Json` instead of the first five lines. Continue from `$api` in either case.

```powershell
$store = Read-Host 'Existing demo shop UUID'
$raw = pnpm.cmd --silent shared:refresh --store $store
if ($LASTEXITCODE -ne 0) { throw 'Check the shop ID and local database' }
$s = $raw | ConvertFrom-Json
Remove-Variable raw
$api = 'http://127.0.0.1:3100/api'
$owner = @{ Authorization = "Bearer $($s.owner.token)" }
$helper = @{ Authorization = "Bearer $($s.other.token)" }
(Invoke-RestMethod "$api/health").data.status
(Invoke-RestMethod "$api/me" -Headers $owner).data.userId -eq $s.owner.id
```

Expect `ok` and `True`. Keep the terminal private when handling credentials. Never project the full demo object, bearer headers or invitation response.

### Minutes 2–3 — Show one permission changing

Create a separate demonstration draft. This creates local records and leaves earlier drafts untouched. Run each block separately. The variable holding the invitation is private.

```powershell
$id = [guid]::NewGuid().ToString()
$draft = "$api/seller/drafts/$id"
$body = @{id=$id; storeId=$s.storeId; name='Canvas bag demo'} | ConvertTo-Json
(Invoke-RestMethod "$api/seller/drafts" -Method Post -Headers $owner -ContentType 'application/json' -Body $body).data
function Get-HelperDraftStatus {
    try {
        (Invoke-WebRequest $draft -Headers $helper -UseBasicParsing -ErrorAction Stop).StatusCode
    } catch {
        if (!$_.Exception.Response) { throw }
        [int]$_.Exception.Response.StatusCode
    }
}
Get-HelperDraftStatus
```

Expect revision 1 and HTTP 403. A valid account alone does not grant access.

```powershell
$body = @{draftId=$id; email="$($s.other.id)@example.test"; permission='edit'; days=7} | ConvertTo-Json
$grant = (Invoke-RestMethod "$api/seller/delegations" -Method Post -Headers $owner -ContentType 'application/json' -Body $body).data
$grant.status
$accept = @{token=$grant.localToken} | ConvertTo-Json
(Invoke-RestMethod "$api/delegations/$($grant.id)/accept" -Method Post -Headers $helper -ContentType 'application/json' -Body $accept).data.status
Remove-Variable accept
Get-HelperDraftStatus
```

Expect pending, active and HTTP 200. Explain that the session identifies the helper and the invitation is bound to the intended email. A helper cannot grant themselves access to another draft.

```powershell
$edit = @{revision=1; description='Reusable bag with reinforced handles'} | ConvertTo-Json
(Invoke-RestMethod $draft -Method Patch -Headers $helper -ContentType 'application/json' -Body $edit).data.revision
$grantUrl = "$api/seller/delegations/$($grant.id)"
(Invoke-RestMethod "$grantUrl/revoke" -Method Post -Headers $owner -ContentType 'application/json' -Body '{}').data.status
Get-HelperDraftStatus
(Invoke-RestMethod $draft -Headers $owner).data | Select-Object revision,description
(Invoke-RestMethod "$grantUrl/audit" -Headers $owner).data | Select-Object action,createdAt
```

Expect revision 2, revoked, then 403. The owner still sees the saved description. The audit lists invitation, acceptance, view, edit and revocation. If a session expires, refresh and rebuild both header variables. Keep the same draft ID. A failed request with 401 says nothing about the helper's permission until authentication succeeds.

### Minute 4 — Trace the edit through the code

| Step | What to show | Why it matters |
| --- | --- | --- |
| 1 | [Authentication guard](../../apps/api/src/auth/auth.guard.ts) and [session lookup](../../apps/api/src/auth/session.service.ts) | Match a token digest to an active, unexpired, unrevoked local session. Reject invalid sessions with 401. |
| 2 | [Seller controller](../../apps/api/src/seller/seller.controller.ts) and [Zod contracts](../../apps/api/src/seller/contracts.ts) | PATCH takes the draft ID, revision and permitted fields. Unknown fields such as price yield 400. |
| 3 | [Shared module](../../apps/api/src/shared/shared.module.ts) and [seller service](../../apps/api/src/shared/seller.ts) | Shared mode connects the controller to SharedDrafts. It locks the listing, verifies owner or active edit access, then checks revision. Denied access gives 403. A stale edit gives 409. |
| 4 | [Transaction wrapper](../../apps/api/src/shared/base.ts) | The update and audit work commit together. An error rolls them back. This prevents a partial save. |
| 5 | [API bootstrap](../../apps/api/src/bootstrap.ts) and [error handler](../../apps/api/src/common/error.filter.ts) | The UI receives data or structured error fields. X-Request-Id helps identify the failed request. |

### Minute 5 — Connect the remaining phases through one order

The [local fixture](../../apps/api/src/shared/fixture.ts) creates a pending paid order for two bags at 150,000 VND each and a separate cancelled order. The following example assumes zero shipping, no discount, one approved refund settled before the period is calculated, and one eligible order. These are illustrative figures, not a live payment receipt.

| Phase | What happens | Effect |
| --- | --- | --- |
| C · [Orders](../../apps/api/src/shared/orders.ts) | Checkout holds two units. The seller confirms, prepares, packs and hands over the shipment. A simulated carrier reports delivery and operations completes it. | The order moves from pending to confirmed, processing, shipping, delivered and completed. The seller cannot force completion. |
| D · [Returns](../../apps/api/src/shared/after.ts) | The buyer reports one damaged bag. The seller responds, operations approves and finance simulates the refund. | A 150,000 VND refund reduces the eligible amount. A second claim for two more bags exceeds the purchased quantity. |
| E · [Finance](../../apps/api/src/shared/finance.ts) | Finance creates a period with a 5,000 VND fee, verifies the entries, approves it and simulates the payout. | 300,000 − 150,000 − 5,000 = **145,000 VND** payable. A repeated success callback should not pay twice. |
| F · [Growth](../../apps/api/src/shared/growth.ts) | The seller records a 1,000 VND packing expense in the same period. | The prototype's profit measure is **144,000 VND**. The seller expense changes the estimate, not the provider payout. Unrecorded costs are excluded. |
| G · [Verification](../../apps/api/test/schema.shared.ts) | Review the same order across screens. Exercise retries, denied requests and reloads. | Check that statuses, totals and permissions agree. Manual browser review remains open. |

## Questions to rehearse

**How is partner assistance different from delegation?** Delegation gives a named person view or edit permission on one draft. SEL-09.03 reserves a listing or packing service with a displayed price and schedule. Booking does not grant data access or collect money.

**What happens if two sellers choose the last place?** The [booking service](../../apps/api/src/shared/assistance.service.ts) locks the slot and checks capacity and start time inside one transaction. One request succeeds. The other receives 409 and should reload availability. Reusing the same request key for the same booking returns the original result.

**What did we do with the database?** Local PostgreSQL runs in Docker. The enab schema holds shared business data, cuog holds supplementary records and public supplies local identities and sessions. Choosing shared mode does not synchronize legacy orders or frontend browser data.

**What did you personally test?** I manually tested A and B in Swagger, including authentication and seller permissions. The last backend run recorded 58 passing tests across unit, shared and original database suites. I have not personally completed C–G manual acceptance. Check the [handoff](handoff.md) for remaining review items.

**What was the most useful bug investigation?** I expected a forbidden response for an uninvited helper but saw 401. Both demo sessions had expired. After refreshing the same accounts, the owner received 200 and the helper received 403 for the same draft. This demonstrated the difference between verifying identity and checking access.

**What is still simulated?** Local operators stand in for carriers, partner scheduling and financial providers. Frontend integration, Supabase authentication, external providers, approved business rules and accessibility acceptance remain open.

**How did you use AI?** I supplied the requirements and team technology choices, reviewed progress, identified a missing assistance requirement, and manually tested the first phases. Codex helped implement the backend, write and run tests, investigate failures and prepare integration documentation. I can demonstrate the behavior and point to the code that enforces it.
