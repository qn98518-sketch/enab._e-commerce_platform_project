# enab. Marketplace frontend prototype (Stage 1)

For the new local API, database setup, test identities, and implementation boundaries, see [the backend guide](backend/README.md). The review and messaging workflows require the API; test sign-in is available only in development. Use fictional data.

Temporary setup guide for the `main` demo branch. You can remove this README when the prototype is retired. The app does not load it.

This Vietnamese marketplace runs locally with sample data. You need **Git**, **Node.js 24** with npm, and **pnpm 12.25.1**. Browsing the sample catalog does not require a database or backend. The new review, messaging and support workflows need the local API and PostgreSQL described in the API README. Use fictional details for all demo data.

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
   git clone https://github.com/qn98518-sketch/enab._e-commerce_platform_project.git
   cd enab._e-commerce_platform_project
   ```

   Already have the repository? Save your changes first, then run `git fetch origin` and `git switch do-hong-minh` from the repository root.

3. Install dependencies and start the web app from the folder containing `pnpm-workspace.yaml`.

   ```sh
   pnpm install --frozen-lockfile
   pnpm dev
   ```

4. Open [the marketplace](http://localhost:3000) in your browser. If port 3000 is busy, use the local address printed in the terminal. You should see the enab. homepage and featured products. Keep the terminal open during the demo. Press **Ctrl+C** to stop it.

For subsequent sessions, run `pnpm dev` from the same folder. To reset browser data, open a fresh private browsing session. Use the test sign-in to choose a role; each browser tab has its own simulated identity.

## Rehearse the production build

Stop the development server first. Run these commands in order. The last command starts the preview at [localhost:3000](http://localhost:3000). This production preview supports browsing only: test sign-in is disabled, so run `pnpm dev` to exercise test workflows.

```sh
pnpm check
pnpm build
pnpm start
```

For a presentation without a running server, open [the screenshot gallery](screenshots/index.html) locally in a browser. Keep the PNG files alongside it. See the [three-minute walkthrough in Vietnamese](screenshots/DEMO.md).

## Walkthrough

1. Open the homepage. Use **Trợ năng** to enlarge text or reduce movement. Search for **tui xach** without accents, then open the woven bag and its verification explanation. Try **/product/29** to compare headphone colors, including an unavailable option.
2. Add the bag and choose the **Người mua thử nghiệm** identity when prompted. Add it again, open the cart and apply **ENAB10**. The sample total is 259,000 − 25,900 + 25,000 = 258,100₫. Review with fictional details, scroll through the sample policies and place the simulated order.
3. Open **/shared**. Create an invitation using helper@example.com, preview the helper, accept, add a product and hand the cart back for buyer review. No invitation leaves the browser.
4. With the API running, sign in as **Người bán thử nghiệm** and open **/seller**. Start a listing and reload to resume the local draft. Submit it for review, switch to **Người duyệt thử nghiệm**, and use **Duyệt thử nghiệm** to approve it. Only then does it appear in the API-backed catalog.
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

- The Next.js App Router entry is in apps/web/app/[[...path]]/page.tsx. Marketplace.tsx owns navigation and current catalog/cart state. Product and catalog definitions are in packages/shared/index.ts.
- With no configuration, app/model.ts uses catalog.json plus locally published items. To connect a development catalog, set NEXT_PUBLIC_API_BASE in apps/web/.env.local and restart or rebuild. The proposed gateway expects GET /products to return a Product array and POST /products to accept and return one Product with a stable ID. The request includes Idempotency-Key. Coordinate URLs, authentication and signed image uploads with NestJS before enabling writes. Never put secrets in public environment variables.
- app/demoStore.ts contains browser persistence. The new API stores product submissions, review decisions, buyer–shop conversations and support tickets, but uses development-only simulated identities. Replace the local demo workflows with authenticated domain services before a live pilot. Checkout.tsx still needs server quotes, inventory reservations, cart permissions, order idempotency and payment status. The original seller form needs server-backed recovery before its first submission and real grants. Socket.IO, moderation policy and lesson progress remain to be integrated. Quotes.tsx needs authenticated buyer and supplier services. Server-side policies must enforce every grant. The demo's local storage and UI controls cannot provide account isolation.
- The demo assumes a single language and mock accounts. It does not implement the full production sitemap, live bidding, shipping integrations or payouts. Verify image rights and replace illustrative claims before public release.

## Verification

Run `pnpm check` for types. With the preview running, use `node scripts/demo.mjs` for screenshots, browser assertions and automated accessibility findings, and `node scripts/reflow.mjs` for document overflow at 100% and 200% text. Set BROWSER_BIN to a Chromium executable and APP_URL to the local preview if different. The tests use a fresh context and submit synthetic orders and listings. Run only against the local mock app. Open screenshots/index.html for the gallery.
