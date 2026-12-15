# enab. Marketplace frontend prototype

Temporary setup guide for the `do-hong-minh` demo branch. You can remove this README when the prototype is retired. The app does not load it.

This Vietnamese marketplace runs locally with sample data. You need **Git**, **Node.js 24** with npm, and **pnpm 12.25.1**. No database, backend, account, API key or environment file is required. Use fictional details for orders and invitations.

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

## Integration handoff

- The Next.js App Router entry is in apps/web/app/[[...path]]/page.tsx. Marketplace.tsx owns navigation and current catalog/cart state. Product and catalog definitions are in packages/shared/index.ts.
- With no configuration, app/model.ts uses catalog.json plus locally published items. To connect a development catalog, set NEXT_PUBLIC_API_BASE in apps/web/.env.local and restart or rebuild. The proposed gateway expects GET /products to return a Product array and POST /products to accept and return one Product with a stable ID. The request includes Idempotency-Key. Coordinate URLs, authentication and signed image uploads with NestJS before enabling writes. Never put secrets in public environment variables.
- app/demoStore.ts contains browser persistence. Replace the local demo workflows with authenticated domain services before a live pilot. Checkout.tsx needs server quotes, inventory, cart permissions, order idempotency and payment status. Seller.tsx needs draft revisions, signed uploads, grants, revocation and audit events. Portals.tsx needs conversation history and Socket.IO updates, moderation, RFQs and lesson progress. Server-side policies must enforce every grant. The demo's local storage and UI controls cannot provide account isolation.
- The demo assumes a single language and mock accounts. It does not implement the full production sitemap, live bidding, shipping integrations or payouts. Verify image rights and replace illustrative claims before public release.

## Verification

Run `pnpm check` for types. With the preview running, use `node scripts/demo.mjs` for screenshots, browser assertions and automated accessibility findings, and `node scripts/reflow.mjs` for document overflow at 100% and 200% text. Set BROWSER_BIN to a Chromium executable and APP_URL to the local preview if different. The tests use a fresh context and submit synthetic orders and listings. Run only against the local mock app. Open screenshots/index.html for the gallery.
