# Shared-cart release and real Production UAT

Released2026-12-20 by explicit user request: commit/push branch test, deploy Vercel, test using two real accounts. Source commit42bbb685034dceb827ef08d51ba2a00a1fe4a017; branch codex/test-merge-minh-quan. GitHub SHA verified equal after push. Follow-up evidence commits change docs/read-only test artifacts only; application source remains the released404files.

Production https://enab-e-commerce-platform.vercel.app/shared. Deployment dpl_HqHjTpBoJcKp17LeHD1pFP8om2xP READY arn1; immutable enab-e-commerce-platform-c4q205yug-hms-343f.vercel.app. Both main/team aliases map to this deployment. Same Vercel Services project prj_5UysmXkFi1yioW0sOfxGTyTPS7Io/team_aabfzWMLRVXlDc9QMx1KSnYA, web+private Nest API/internal binding; no environment or protection change. No additional migration;20261220051634 already applied, do not rerun.

Snapshot404files SHA256229f8843cb95acfa76cde5805b19a71b0fc980c2601ef3b2e157992bcda01f86. All files were compared to the committed Git tree; byte differences allowed only CRLF/LF normalization. Manifest2026-12-20-shared-cart-source-manifest.json; local receipt root/tools/production-shared-cart/deployment.json. No env/auth/browser state in artifacts.

## Real signed-in UAT

Existing isolated QA contexts remained authenticated as owner qn98518@gmail.com and helper quannmth03121@fpt.edu.vn. No passwords/OTP requested, tokens/cookies exported, users created or roles granted. The user explicitly approved at most3invites, temporary reopening of the existing marked UAT shop, one84200VND checkout split into two unpaid COD orders, immediate cancellation/restoration and shop closure. No business email, payment collection or shipment.

10unique groups passed:

1. Real UI creates invitation; same request key reuses ID/deadlines; self-accept403. Pending24h/support30days computed from invitation.
2. Intended verified recipient receives in-app notice, opens correct link, accepts and edits the separate shared cart.
3. Owner revoke immediately blocks stale helper write409 and hides shared lines.
4. Empty handoff409; helper approve/revoke403; handoff locks edits, notifies owner; stale owner approval409.
5. Helper direct checkout denied with no recipient form or private account request.
6. Owner reopens, helper edits, old quote rejected409; new handoff and explicit approval required.
7. ENAB10 on two shops: goods38000-discount3800+delivery50000=84200. Real orders EN-18(34000) and EN-19(50200), COD unpaid. Browser dropped the response after server confirmation; two reloads recovered the same two orders without another placement.
8. Completed support hides helper lines/completion IDs; owner's checkout404 and owner orders absent from helper purchase history; writes409.
9. Both personal carts unchanged.
10. Both orders cancelled through buyer UI.

Evidence2026-12-20-shared-cart-production-uat.json. Initial harness attempt incorrectly asserted absence of the generic checkout page title, rather than recipient inputs. Inspection confirmed inputs0/private requests0; the assertion was corrected and the test resumed within3invite scope. The second invitation was revoked during cleanup, the third completed the checkout. This was not a security bypass or application defect; no application patch/redeployment was needed.

## Cleanup verified in Supabase

- EN-18/EN-19 cancelled and retained for audit; two reservations released; two voucher uses released(1000+2800=3800), payment records0.
- Nazarbattu stock10/held0; UAT SKU stock2/held0, matching baseline.
- Existing sample UAT shop18f016db-c5d6-4dbc-8e46-d6b618c11812 closed again; catalog6, sample SKU absent.
- Three invitation histories remain:2owner_revoked,1completed with completed_by=owner. No active test grant. Expected in-app notices/audit/history are retained; do not delete them or replay old outbox.

## Smoke and limits

Production read-only smoke:10HTTP checks,3guestUI cases, scan10browser assets,0pageerrors/credential markers. Guest shared/checkout requires enab login and preserves return link; API401; cross-origin POST403; invalid bearer401. Mobile390px/200% without horizontal overflow. Evidence2026-12-20-shared-cart-production-smoke.json; script scripts/shared-cart-production-readonly.mjs. Vercel runtime error/fatal counts empty for deployment in the15minute window.

Pre-release45regression tests,11mock UI cases, build3/3+browser scan28 and runtime/DB rollback tests remain valid; no app code changed since. Boundary expiry tested by unit/DB, not waiting30days or mutating Production clocks. No claim of full-SRS/WCAG/load/pentest completion. S02/S03 remain existing separate backlog. For app rollback use previous avatar deployment dpl_C4F8Mx47DBD5LuSzokBJVgbuTGWG, preserving schema/audit/history; do not reset DB or rerun applied migrations.
