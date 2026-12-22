import "reflect-metadata";
import { businessNeedsSchema } from "@enab/shared/workspace";
import { workspaceControllers } from "./workspace";
import {
  Controller,
  Get,
  Module,
  Query,
  ServiceUnavailableException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { sql } from "drizzle-orm";
import { connectDatabase } from "./database";
import { requireRuntimeDatabase } from "./runtime-readiness";
import { RuntimeExceptionFilter } from "./runtime-errors";
import { startupFailureSummary, type StartupPhase } from "./startup-status";
import { authController } from "./auth";
import { accountController } from "./account";
import { inboxController } from "./inbox";
import { buyerController, publicBuyerReviewsController } from "./buyer";
import { offersController } from "./offers";
import { commerceController } from "./commerce";
import { sharedCartController } from "./shared-cart";
import { sellerToolsController } from "./seller-tools";
import { fulfilmentController } from "./fulfilment";
import {
  publicVerificationController,
  verificationController,
} from "./verification";
import type { NestExpressApplication } from "@nestjs/platform-express";

let startupPhase: StartupPhase = "configuration";
async function main() {
  const { pool, db } = connectDatabase();
  startupPhase = "schema-version";
  const versions = await pool.query(
    "SELECT version FROM enab.schema_version WHERE version='2.1'",
  );
  if (!versions.rowCount) throw new Error("Database schema 2.1 is required");
  startupPhase = "auth-business-schema";
  await requireRuntimeDatabase(pool);

  @Controller()
  class CatalogController {
    @Get("health")
    async health() {
      try {
        await requireRuntimeDatabase(pool);
        return { status: "ok" };
      } catch {
        throw new ServiceUnavailableException("Database unavailable");
      }
    }

    @Get("products")
    async products(@Query("made") made?: string) {
      const result = await db.execute(sql`
        SELECT c.*, g.name AS category_name,sh.description AS shop_bio,
          (SELECT l.draft_data->'businessNeeds' FROM enab.listing l
            WHERE l.product_id=c.product_id AND l.status='approved'
            ORDER BY l.version DESC LIMIT 1) AS business_needs,
          coalesce((SELECT jsonb_agg(jsonb_build_object('id',v.id,'shopId',v.shop_id,'skuId',v.sku_id,'kind',v.kind,'summary',vc.public_summary,'validFrom',vc.valid_from,'validUntil',vc.valid_until)) FROM enab.visible_claim v JOIN enab.claim vc ON vc.id=v.id WHERE v.shop_id=c.shop_id AND (v.sku_id IS NULL OR v.sku_id=c.id)),'[]'::jsonb) AS claims,
          coalesce(r.rating, 0) AS rating, coalesce(s.sold, 0) AS sold
        FROM enab.catalog c JOIN enab.category g ON g.id=c.category_id
        JOIN enab.shop sh ON sh.id=c.shop_id
        LEFT JOIN LATERAL (
          SELECT avg(v.stars)::float8 AS rating FROM enab.review v
          JOIN enab.order_item i ON i.id=v.item_id
          WHERE i.sku_id=c.id AND v.visibility='public'
        ) r ON true
        LEFT JOIN LATERAL (
          SELECT sum(i.quantity) AS sold FROM enab.order_item i
          JOIN enab.sales_order o ON o.id=i.order_id
          WHERE i.sku_id=c.id AND o.status IN ('delivered','completed')
        ) s ON true
        WHERE (NOT ${made === "1"} OR c.made)
        ORDER BY c.id
      `);
      return result.rows.map((r: Record<string, unknown>) => {
        const price = Number(r.price);
        const stock = Number(r.available);
        const sold = Number(r.sold);
        if (![price, stock, sold].every(Number.isSafeInteger))
          throw new ServiceUnavailableException(
            "Catalog value exceeds supported range",
          );
        const key = String(r.object_key);
        const base = process.env.PRODUCT_IMAGE_BASE_URL;
        const image =
          /^https:\/\//.test(key) || key.startsWith("/")
            ? key
            : base
              ? `${base.replace(/\/$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}`
              : "";
        if (!image)
          throw new ServiceUnavailableException(
            "Product image delivery is not configured",
          );
        return {
          id: String(r.legacy_id ?? r.id),
          family: String(r.product_id),
          skuId: String(r.id),
          shopId: String(r.shop_id),
          shopBio: r.shop_bio ?? undefined,
          verificationClaims: r.claims,
          verified: (r.claims as { kind: string }[]).some(
            (v) => v.kind === "verified",
          ),
          variant: r.variant ? String(r.variant) : undefined,
          name: String(r.title),
          description: String(r.description),
          price,
          stock,
          sold,
          rating: Number(r.rating),
          image,
          alt: String(r.alt ?? r.title),
          shop: String(r.shop_name),
          category: String(r.category_name),
          businessNeeds:
            businessNeedsSchema.safeParse(r.business_needs).data ?? [],
          made: Boolean(r.made),
        };
      });
    }
  }

  @Module({
    controllers: [
      CatalogController,
      ...workspaceControllers(pool),
      authController(pool),
      accountController(pool),
      inboxController(pool),
      commerceController(pool),
      buyerController(pool),
      publicBuyerReviewsController(pool),
      offersController(pool),
      sharedCartController(pool),
      fulfilmentController(pool),
      sellerToolsController(pool),
      publicVerificationController(pool),
      verificationController(pool),
    ],
  })
  class AppModule {}
  startupPhase = "application";
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useGlobalFilters(new RuntimeExceptionFilter());
  app.useBodyParser("json", { limit: "3mb" });
  app.use(
    (
      _request: unknown,
      response: { setHeader: (name: string, value: string) => unknown },
      next: () => void,
    ) => {
      response.setHeader("Cache-Control", "no-store");
      next();
    },
  );
  const origins = (process.env.WEB_ORIGIN ?? "http://localhost:3000")
    .split(",")
    .map((x) => x.trim());
  app.enableCors({
    origin: origins,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["Content-Disposition"],
  });
  app.enableShutdownHooks();
  const close = app.close.bind(app);
  app.close = async () => {
    await close();
    await pool.end();
  };
  startupPhase = "listen";
  await app.listen(Number(process.env.PORT ?? 4000));
}
main().catch((error: unknown) => {
  console.error(startupFailureSummary(error, startupPhase));
  process.exit(1);
});
