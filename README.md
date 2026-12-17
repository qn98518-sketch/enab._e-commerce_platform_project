# enab. Marketplace frontend prototype
See the [project structure](PROJECT_STRUCTURE.md), [web folder guide](apps/web/README.md) and [agreed Phase 1 SQL design](database/phase1/README.md) for the separate v2.1 integration.
[Minh’s Phase 1 handoff](docs/phase1/minh.md) lists local results and the remaining integration checks.


Temporary setup guide for the `do-hong-minh` demo branch. You can remove this README when the prototype is retired. The app does not load it.

This Vietnamese marketplace runs locally with sample data. You need **Git**, **Node.js 24** with npm, and **pnpm 12.25.1**. No database, backend, account, API key or environment file is required. Use fictional details for orders and invitations.

For the separate Phase 1 NestJS API, see the [server setup and verification guide](apps/api/PHASE1.md). It uses Node 22 and PostgreSQL. The browser checkout remains a local simulation.

## Start from a fresh copy

1. Check your tools in a terminal. If you already have pnpm 12.25.1, skip the npm install command.

   ```sh
   git --version
   node --version
   npm install --global pnpm@12.25.1
   pnpm --version
   ```

2. Clone the prototype branch and enter the project folder.

   ```sh
   git clone --branch do-hong-minh --single-branch https://github.com/qn98518-sketch/enab._e-commerce_platform_project.git
   cd enab._e-commerce_platform_project
   ```

   Already have the repository? Save your changes first, then run `git fetch origin` and `git switch do-hong-minh` from the repository root.

3. Install dependencies and start the web app from the folder containing `pnpm-workspace.yaml`.

   ```sh
   pnpm install --frozen-lockfile
   pnpm dev
   ```

4. Open [the marketplace](http://localhost:3000) in your browser. If port 3000 is busy, use the local address printed in the terminal. You should see the enab. homepage and featured products. Keep the terminal open during the demo. Press **Ctrl+C** to stop it.

For subsequent sessions, run `pnpm dev` from the same folder. To reset the demo, open a fresh private browsing session. Keep all roles in the same browser session and use the same address throughout.

## Rehearse the production build

Stop the development server first. Run these commands in order. The last command starts the preview at [localhost:3000](http://localhost:3000).

```sh
pnpm check
pnpm build
pnpm start
```

For a presentation without a running server, open [the screenshot gallery](screenshots/index.html) locally in a browser. Keep the PNG files alongside it. See the [three-minute walkthrough in Vietnamese](screenshots/DEMO.md).

## Walkthrough

1. Open the homepage. Use **Trợ năng** to enlarge text or reduce movement. Search for **tui xach** without accents, then open the woven bag and its verification explanation. Try **/product/29** to compare headphone colors, including an unavailable option.
2. Add the bag, open the cart and apply **ENAB10**. The sample total is 259,000 − 25,900 + 25,000 = 258,100₫. Review with fictitious details, place the test order and open its message thread.
3. Open **/shared**. Create an invitation using helper@example.com, preview the helper, accept, add a product and hand the cart back for buyer review. No invitation leaves the browser.
4. In **/seller**, start a listing and reload. Resume under **Sản phẩm**. Try **Trợ năng & hỗ trợ** to delegate draft edits. Return as owner, review and publish. Search for the new item from the header.
5. Explore **/business**, **/academy**, **/community** and **/admin** for sample quotation, lesson, story and review workflows.

Use a fresh browser profile for a clean demo. The simulated roles share one browser. No real sign-in, transfers, payments, public publishing or backend permissions are enabled.

## Business demo for BA review

1. Open [Business](http://localhost:3000/business). Under **Nhà cung cấp**, search for **nha may** and open **Nhà Mây**. Review the capability profile and expand **Phạm vi xác minh**.
2. Choose **Yêu cầu báo giá** on a product. Enter a positive whole quantity, a delivery date from tomorrow onward, a province or city, and any packaging instructions. Review, send and note the request code.
3. In [Seller Hub](http://localhost:3000/seller), choose **Yêu cầu báo giá**. Select the code, confirm capacity, then enter a unit price, delivery date and terms. Alternatively, decline the request.
4. Open [Yêu cầu của tôi](http://localhost:3000/business?view=requests) to see the reply. The goods subtotal is unit price times quantity. Discuss additional charges with the supplier before committing.

This demo routes one product to one supplier per request. The simulated inbox shows requests from all demo shops on this browser. Quote status and terms are stored locally under `enab-rfqs-v1`. Sending a quote creates no order, contract or payment. Authentication, seller-specific inboxes, server validation and durable records are required before live use.

Run `node scripts/business.mjs` with the local demo running to replay the flow and capture desktop and mobile screenshots. Set `A11Y=1` to include automated accessibility checks. See the [Business gallery](screenshots/index.html#business) in the local copy.

## Integration handoff

- The Next.js App Router entry is in apps/web/app/[[...path]]/page.tsx. [Marketplace.tsx](apps/web/features/marketplace/Marketplace.tsx) owns navigation and current catalog/cart state. Product and catalog definitions are in packages/shared/index.ts.
- The demo reads public products from the Next.js server at `GET /api/products`. It uses sample catalog data. Browser-only publications and profile edits stay on their original device. Signing out or switching demo accounts removes private local records including orders and drafts. First sign-in keeps the guest cart.
- For an external catalog set `NEXT_PUBLIC_API_BASE` to the service base including its API prefix, then restart or rebuild. The client supports both a product array and the team's `{ success: true, data: [...] }` response. The external service must provide its own products endpoint. The local read-only endpoint is disabled in this mode. Publishing to an external service still requires authenticated seller authorization and idempotency. Never put secrets in public environment variables.
- The public route accepts `q`, `id`, `shopId`, `categoryId`, `need`, `sort` (new, best, asc, desc), `page` and `limit` (1–100). Unpaged reads return all public demo SKUs. Responses include total count, page, sales period when available, server time and a request ID header. Try `/api/products?q=tui+xach&page=1&limit=12`. This prototype reads a bundled public fixture. Keep real private records outside the web bundle.
- With the local server running, run `node scripts/catalog-api.mjs`, `node scripts/catalog-browser.mjs` and `node scripts/logout-b08.mjs` from the repository root. The browser tests use isolated profiles and accept `BROWSER_BIN` and `APP_URL`.
- apps/web/lib/storage/demoStore.ts contains browser persistence. Replace the local demo workflows with authenticated domain services before a live pilot. Checkout.tsx needs server quotes, inventory, cart permissions, order idempotency and payment status. Seller.tsx needs draft revisions, signed uploads, grants, revocation and audit events. Portals.tsx needs conversation history and Socket.IO updates, moderation and lesson progress. Quotes.tsx needs authenticated buyer and supplier services. Server-side policies must enforce every grant. The demo's local storage and UI controls cannot provide account isolation.
- The demo assumes a single language and mock accounts. It does not implement the full production sitemap, live bidding, shipping integrations or payouts. Verify image rights and replace illustrative claims before public release.

## Verification

Run `pnpm check` for types. With the preview running, use `node scripts/demo.mjs` for screenshots, browser assertions and automated accessibility findings, and `node scripts/reflow.mjs` for document overflow at 100% and 200% text. Set BROWSER_BIN to a Chromium executable and APP_URL to the local preview if different. The tests use a fresh context and submit synthetic orders and listings. Run only against the local mock app. Open screenshots/index.html for the gallery.

## Sitemap review

Open [the sitemap gallery](screenshots/sitemap/index.html) from a local copy to compare the supplied homepage reference with both screen sizes. See [the coverage notes](docs/sitemap-review.md) for design choices and demo limits. With the app running, use `node scripts/sitemap.mjs` for route and reflow checks, `node scripts/sitemap-flows.mjs` for the populated buyer and quote examples, and `node scripts/sitemap-gallery.mjs` to refresh the index. The reference image is a fixed capture of the supplied HTML. Run `node scripts/buy-now.mjs` to check direct purchases and refresh the featured and checkout screenshots before rebuilding the gallery. Use `node scripts/discovery.mjs` for browser assertions and targeted accessibility checks.
