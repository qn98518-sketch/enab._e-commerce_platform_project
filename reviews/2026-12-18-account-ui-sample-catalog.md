# Account screens and sample catalog

Implemented on `codex/test-merge-minh-quan`.

## Account screens

The supplied `ENAB_4_man_tai_khoan (1).html` is the visual reference for guest account, sign in, registration and recovery. Shared card layout, spacing, typography, buttons and password visibility controls are implemented in AccountEntry and account-entry.css. Password reset uses the same design. Existing Supabase auth, stable callback URLs, account synchronization and recovery/session checks are preserved.

Validation uses shared account schemas, field messages, aria-invalid/describedby, a summary alert and focus on the first invalid input. Sign in still accepts existing passwords shorter than the current registration policy; registration/reset require 12–128 characters. No credential values are logged or added to source control.

## Supabase sample catalog

Six current products from [DivyangKart](https://divyangkart.uptoskills.org/) were translated to Vietnamese and imported into the existing cloud project. Source: Hathon ka Hunar, Dehradun, India. Titles: chậu hoa hướng dương, kẹp tóc nơ, móc khóa Nazarbattu, dây buộc tóc scrunchie, cành hoa hồng and túi rút Potli.

The shop is explicitly named `Gian hàng mẫu enab.`. Listings identify sample data, original source URLs and indicative prices; stock is illustrative. There are no fabricated reviews, sales or verification claims. Original HTTPS image URLs are stored as listing images; availability depends on the source host.

An administrator-run, repeatable data import lives in `apps/api/scripts/import-divyangkart-samples.sql`, with the adjacent public JSON. It does not run at application startup. Set transaction-local `enab.sample_owner` and `enab.sample_reviewer` to different existing active account UUIDs, and `enab.sample_products` to the JSON array, inside an explicit transaction. It changes data and role assignments only, with no schema/RLS/trigger bypass or new Auth user.

The user-selected owner and independent reviewer are existing accounts. The reviewer role has exactly `application.review` and `listing.review`; no account administration, role delegation or claim review. Confirmed six sample SKUs, one active reviewer grant, zero sample claims and no owner self-review permission.

## Validation

- 10 focused frontend auth tests passed, including three new validation tests.
- Next.js production build and TypeScript passed; browser security scan passed for 28 assets.
- Browser checks: guest, sign in, registration and recovery; empty submit errors/focus, password visibility toggle, mobile registration without horizontal overflow.
- Catalog: six Vietnamese products and all six images loaded; product detail displays source/sample description and indicative VND price.
- No new sign-in, signup or recovery email was submitted during the UI checks; delivery and authenticated happy paths were not re-tested with a real password in this change.
- Supabase security check completed: the existing leaked-password protection warning remains. See [Supabase password security](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). No auth setting was changed by this task.

## Vercel test deployment

Code commit `ec284242b829a7338342ccb6fb589fcfcadcfbbe` includes the remote guest-greeting fix (97fe9fc). Deployment `dpl_29BswGA62G96C8e3VQU5jHhXHWpe` reached READY and was assigned to [the existing test site](https://enab-test-hms-343f.vercel.app). Vercel build and credential scan passed (26 browser assets).

Cookie-free HTTP checks passed: public registration 200, proxied health 200, six catalog products 200; direct API and immutable Preview remained protected (302). All 13 protected account routes returned 401 with no-store headers, including malformed-token rejection.

Browser verification on the deployed site confirmed the new sign-in design, registration field errors/focus, and all six translated products with six successfully loaded images. The main frontend production alias was not changed.
