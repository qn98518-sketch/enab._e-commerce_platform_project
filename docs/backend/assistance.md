# Phase B • SEL-09.03 partner assistance

Use shared PostgreSQL 2.1-cuog.2 with the updated API. From apps/api, run pnpm.cmd shared:migrate and pnpm.cmd build, then start with pnpm.cmd shared:start. If upgrading an already running process, restart it when convenient. Keep your PowerShell window containing $s open. If no active demo session exists, run `$s = node dist/shared/demo.js | Out-String | ConvertFrom-Json`. The demo creates accounts and a shop. Slots are published separately.

Use the API port shown by your running instance. Each block below uses the accounts from Phase B. PowerShell prints an error for expected 4xx responses. Check the status and continue with the next command. Keep bearer tokens private.

## B23 • Check the catalogue and publish local offers

```powershell
$base = 'http://127.0.0.1:3100/api'
$owner = @{Authorization="Bearer $($s.owner.token)"}
$ops = @{Authorization="Bearer $($s.operations.token)"}
$buyer = @{Authorization="Bearer $($s.buyer.token)"}
$slots = "$base/seller/assistance/slots"
$requests = "$base/seller/assistance/requests"
(Invoke-RestMethod $slots -Headers $owner).data.items
```

Expect 200. An empty items array means there are no upcoming slots on this page. Display an unavailable message when the first page is empty. Never assume a provider is present. Use limit and offset for more results.

```powershell
$start = [datetime]::UtcNow.AddDays(1)
$partner = "Demo " + [guid]::NewGuid().ToString().Substring(0,8)
foreach ($service in 'listing','packing') {
    $body = @{
        partner=$partner
        service=$service
        startsAt=$start.ToString('o')
        endsAt=$start.AddHours(1).ToString('o')
        feeVnd=25000
        capacity=1
    } | ConvertTo-Json
    Invoke-RestMethod "$base/local/operations/assistance/slots" -Method Post -Headers $ops -ContentType 'application/json' -Body $body
    $start = $start.AddHours(2)
}
$offers = (Invoke-RestMethod "$($slots)?limit=100" -Headers $owner).data.items | Where-Object partner -eq $partner
$offers | Format-Table service,partner,startsAt,endsAt,feeVnd,remaining,status
```

Expect two 201 responses and two available slots with one place each. All fees are sample VND amounts. Timestamps include a timezone. Only local operations can publish. To verify, retry a publish as the owner and expect 403. GET slots as the buyer should also return 403.

## B24 • Reserve and test capacity

```powershell
$slot = $offers | Where-Object service -eq 'packing'
$body = @{slotId=$slot.id;requestKey=[guid]::NewGuid().ToString();expectedFeeVnd=$slot.feeVnd} | ConvertTo-Json
$reservation = (Invoke-RestMethod $requests -Method Post -Headers $owner -ContentType 'application/json' -Body $body).data
$reservation
(Invoke-RestMethod $requests -Method Post -Headers $owner -ContentType 'application/json' -Body $body).data.id -eq $reservation.id
(Invoke-RestMethod "$($slots)?limit=100" -Headers $owner).data.items | Where-Object id -eq $slot.id
```

Expect reserved, then True for a retry with the same key, then full with zero remaining. Disable booking for full slots. A new request key simulates a stale page trying to book after the final place was taken.

```powershell
$retry = @{slotId=$slot.id;requestKey=[guid]::NewGuid().ToString();expectedFeeVnd=$slot.feeVnd} | ConvertTo-Json
Invoke-RestMethod $requests -Method Post -Headers $owner -ContentType 'application/json' -Body $retry
```

Expect 409 with an explanation in error.fields.slotId. No second booking is saved. Submitting a different fee for an available slot also returns 409 in error.fields.expectedFeeVnd.

## B25 • History, authorization and cancellation

```powershell
(Invoke-RestMethod $requests -Headers $owner).data.items
Invoke-RestMethod "$requests/$($reservation.id)" -Headers $buyer -Method Delete
Invoke-RestMethod "$requests/$($reservation.id)" -Headers $owner -Method Delete
(Invoke-RestMethod $requests -Headers $owner).data.items
(Invoke-RestMethod "$($slots)?limit=100" -Headers $owner).data.items | Where-Object id -eq $slot.id
```

Expect one reserved record for this request, 403 for the buyer, 200 for the owner, cancelled in history, then one available place. Repeat B24–B25 with listing in place of packing. For a shop owner with multiple stores, set X-Store-Id on the owner headers.

## Prototype assumptions

A partner slot is a published offer for one service, shared across shops. Each shop may hold one place per slot. Fees and times are fixed when operations publishes the slot. Owners may cancel before the start. A reservation records the local request without charging money, sending data to a partner, or granting access to a draft or order. Provider synchronization, actual fees, service areas and cancellation rules require team agreement.
