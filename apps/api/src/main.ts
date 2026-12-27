import { cmsControllers } from "./cms";
import { communityController, publicCommunityController } from "./community";
import { b2bController } from "./b2b";
import { academyController, academyPublicController } from "./academy";
import { adminController } from "./admin";
import "reflect-metadata";
import { catalogQuery, catalogProduct } from "./catalog-presentation";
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
      const result = await db.execute(catalogQuery(made === "1"));
      return result.rows.map((r: Record<string, unknown>) =>
        catalogProduct(r, process.env.PRODUCT_IMAGE_BASE_URL),
      );
    }
  }

  @Module({
    controllers: [
      CatalogController,
      adminController(pool),
      ...cmsControllers(pool),
      academyController(pool),
      academyPublicController(pool),
      b2bController(pool),
      communityController(pool),publicCommunityController(pool),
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
