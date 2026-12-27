import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { SellerLogistics } from "./logistics";
import { SellerFinance } from "./finance";
import type { Pool } from "pg";
import { createAuthGuard, type AuthRequest } from "../auth-context";
import { WorkspaceContext } from "../workspace/context";
import { SellerDelegations } from "./delegations";
import {operations,submitOperation} from "./operations";
import { dashboard } from "./dashboard";
import { SellerGrowth } from "./growth";
export function sellerToolsController(pool: Pool) {
  const ctx = new WorkspaceContext(pool),
    delegations = new SellerDelegations(ctx),
    growth = new SellerGrowth(ctx),
    finance = new SellerFinance(ctx),
    logistics = new SellerLogistics(ctx);
  @Controller("seller-tools")
  @UseGuards(createAuthGuard(pool))
  class SellerToolsController {
    @Get("operations") operations(@Req() r:AuthRequest,@Query() q:unknown){return operations(ctx,r.auth.id,q)}
 @Post("operations") submitOperation(@Req() r:AuthRequest,@Body() b:unknown){return submitOperation(ctx,r.auth.id,b)}
 @Get("finance/options") financeOptions(
      @Req() r: AuthRequest,
      @Query() q: unknown,
    ) {
      return finance.options(r.auth.id, q);
    }
    @Get("orders/:id/logistics") logistics(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return logistics.list(r.auth.id, id);
    }
    @Post("orders/:id/parcels") packParcel(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return logistics.pack(r.auth.id, id, b);
    }
    @Post("orders/:id/parcel-proofs") parcelProof(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return logistics.submit(r.auth.id, id, b);
    }
    @Get("shipments/review") shipmentQueue(
      @Req() r: AuthRequest,
      @Query() q: unknown,
    ) {
      return logistics.review(r.auth.id, q);
    }
    @Post("shipments/proofs/:id/decision") shipmentDecision(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return logistics.decide(r.auth.id, id, b);
    }
    @Get("shipments/proofs/:id/file") async shipmentFile(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Res() res: Response,
    ) {
      const f = await logistics.file(r.auth.id, id);
      res.setHeader("Content-Type", f.mime);
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="shipment-proof.' +
          (f.mime === "application/pdf" ? "pdf" : "webp") +
          '"',
      );
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.send(f.body);
    }

    @Get("skus") skus(@Req() r: AuthRequest, @Query("shopId") shopId?: string) {
      return growth.skus(r.auth.id, shopId);
    }
    @Get("finance-shops") financeShops(@Req() r: AuthRequest) {
      return finance.shops(r.auth.id);
    }
    @Get("finance") financeOverview(
      @Req() r: AuthRequest,
      @Query() q: unknown,
    ) {
      return finance.overview(r.auth.id, q);
    }
    @Get("finance/settlements/:id") financeDetail(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Query() q: unknown,
    ) {
      return finance.detail(r.auth.id, id, q);
    }
    @Post("finance/settlements") openSettlement(
      @Req() r: AuthRequest,
      @Query("shopId") shopId?: string,
      @Body() b?: unknown,
    ) {
      return finance.open(r.auth.id, shopId, b);
    }
    @Post("finance/payouts") requestPayout(
      @Req() r: AuthRequest,
      @Query("shopId") shopId?: string,
      @Body() b?: unknown,
    ) {
      return finance.payout(r.auth.id, shopId, b);
    }
    @Post("finance/proofs") submitFinanceProof(
      @Req() r: AuthRequest,
      @Query("shopId") shopId?: string,
      @Body() b?: unknown,
    ) {
      return finance.submit(r.auth.id, shopId, b);
    }
    @Post("finance/proofs/:id/decision") decideFinance(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return finance.decide(r.auth.id, id, b);
    }
    @Get("finance/proofs/:id/file") async financeFile(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Res() res: Response,
    ) {
      const f = await finance.file(r.auth.id, id);
      res.setHeader("Content-Type", f.mime);
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="finance-proof.' +
          (f.mime === "application/pdf" ? "pdf" : "webp") +
          '"',
      );
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.send(f.body);
    }

    @Get("preferences") preference(@Req() r: AuthRequest) {
      return growth.preference(r.auth.id);
    }
    @Patch("preferences") setPreference(
      @Req() r: AuthRequest,
      @Body() b: unknown,
    ) {
      return growth.preference(r.auth.id, b);
    }
    @Get("delegations") grants(
      @Req() r: AuthRequest,
      @Query("incoming") incoming?: string,
      @Query("shopId") shopId?: string,
    ) {
      return delegations.list(r.auth.id, incoming === "1", shopId);
    }
    @Post("delegations") invite(@Req() r: AuthRequest, @Body() b: unknown) {
      return delegations.invite(r.auth.id, b);
    }
    @Get("delegations/:id") detail(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return delegations.detail(r.auth.id, id);
    }
    @Post("delegations/:id/accept") accept(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return delegations.accept(r.auth.id, id);
    }
    @Post("delegations/:id/revoke") revoke(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return delegations.revoke(r.auth.id, id, b);
    }
    @Get("delegations/:id/draft") read(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return delegations.read(r.auth.id, id);
    }
    @Patch("delegations/:id/draft") save(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return delegations.save(r.auth.id, id, b);
    }
    @Post("delegations/:id/image") image(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return delegations.image(r.auth.id, id, b);
    }
    @Get("delegations/:id/events") history(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return delegations.history(r.auth.id, id);
    }
    @Post("drafts/:id/owner-review") ownerReview(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return delegations.review(r.auth.id, id, b);
    }
    @Get("expenses") expenses(@Req() r: AuthRequest, @Query() q: unknown) {
      return growth.expenses(r.auth.id, q);
    }
    @Get("header") header(@Req() r: AuthRequest, @Query("shopId") id: string) {
      return ctx.tx(r.auth.id, async (c) => {
        const shop = await ctx.shop(c, r.auth.id, id);
        const notices = (
          await c.query(
            "SELECT count(*)::int AS n FROM enab.notification WHERE recipient_id=$1 AND read_at IS NULL AND created_at<=now()",
            [r.auth.id],
          )
        ).rows[0].n;
        return { logo: shop.logo_key, status: shop.status, notices };
      });
    }
    @Get("dashboard") dashboard(@Req() r: AuthRequest, @Query() q: unknown) {
      return dashboard(ctx, r.auth.id, q);
    }
    @Get("analytics") analytics(@Req() r: AuthRequest, @Query() q: unknown) {
      return growth.analytics(r.auth.id, q);
    }
    @Get("promotions") promotions(@Req() r: AuthRequest, @Query() q: unknown) {
      return growth.promotions(r.auth.id, q);
    }
    @Get("reviews") reviews(@Req() r: AuthRequest, @Query() q: unknown) {
      return growth.reviews(r.auth.id, q);
    }
    @Post("expenses") createexpense(
      @Req() r: AuthRequest,
      @Query("shopId") shopId?: string,
      @Body() b?: unknown,
    ) {
      return growth.expense(r.auth.id, shopId, b);
    }
    @Patch("expenses/:id") editexpense(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Query("shopId") shopId?: string,
      @Body() b?: unknown,
    ) {
      return growth.expense(r.auth.id, shopId, b, id);
    }
    @Post("promotions") createpromotion(
      @Req() r: AuthRequest,
      @Query("shopId") shopId?: string,
      @Body() b?: unknown,
    ) {
      return growth.promotion(r.auth.id, shopId, b);
    }
    @Patch("promotions/:id") editpromotion(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Query("shopId") shopId?: string,
      @Body() b?: unknown,
    ) {
      return growth.promotion(r.auth.id, shopId, b, id);
    }
    @Post("promotions/:id/status") promotionStatus(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Query("shopId") shopId?: string,
      @Body() b?: unknown,
    ) {
      return growth.switchPromotion(r.auth.id, shopId, id, b);
    }
    @Post("reviews/:id/reply") reply(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Query("shopId") shopId?: string,
      @Body() b?: unknown,
    ) {
      return growth.reply(r.auth.id, shopId, id, b);
    }
    @Get("templates") templates(
      @Req() r: AuthRequest,
      @Query("shopId") shopId?: string,
    ) {
      return growth.templates(r.auth.id, shopId);
    }
    @Post("templates") template(
      @Req() r: AuthRequest,
      @Query("shopId") shopId?: string,
      @Body() b?: unknown,
    ) {
      return growth.template(r.auth.id, shopId, b);
    }
  }
  return SellerToolsController;
}
