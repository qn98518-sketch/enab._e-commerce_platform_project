import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";
import type { Pool } from "pg";
import type { Response } from "express";
import { z } from "zod";
import { createAuthGuard, type AuthRequest } from "../auth-context";
import { validate } from "../account";
import { WorkspaceContext } from "./context";
import { LibraryService } from "./library";
import { WorkspaceContent } from "./content";
import { WorkspaceSupport } from "./support";
import { WorkspaceApplications } from "./applications";
import { WorkspaceProducts } from "./products";
import { WorkspaceShops } from "./shops";
import { WorkspaceFiles } from "./files";
export function workspaceControllers(pool: Pool) {
  const ctx = new WorkspaceContext(pool),
    library = new LibraryService(ctx),
    content = new WorkspaceContent(ctx),
    support = new WorkspaceSupport(ctx),
    applications = new WorkspaceApplications(ctx),
    products = new WorkspaceProducts(ctx),
    shops = new WorkspaceShops(ctx),
    files = new WorkspaceFiles(ctx);
  const send = (
    res: Response,
    file: { body: Buffer; mime?: string; mime_type?: string },
    publicImage = false,
  ) => {
    res.setHeader(
      "Content-Type",
      file.mime ?? file.mime_type ?? "application/octet-stream",
    );
    res.setHeader(
      "Cache-Control",
      publicImage ? "public, max-age=3600" : "no-store",
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (!publicImage)
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="attachment.' +
          ((file.mime ?? file.mime_type) === "application/pdf"
            ? "pdf"
            : "webp") +
          '"',
      );
    res.send(file.body);
  };
  @Controller("workspace")
  class PublicWorkspaceController {
    @Get("policies") policies(@Query("id") id?: string) {
      return content.publicPolicies(id);
    }
    @Get("help/articles") help() {
      return content.publicHelp();
    }
    @Get("categories") async categories() {
      return (
        await pool.query(
          "SELECT name,(rules->>'revision')::int AS revision,(rules->>'origin_evidence_required')::boolean AS origin_evidence_required,rules->'attributes' AS attributes FROM enab.category WHERE active=true ORDER BY name,id",
        )
      ).rows;
    }
    @Get("media/:id") async media(
      @Param("id") id: string,
      @Res() res: Response,
    ) {
      send(res, await files.media(id), true);
    }
    @Get("shops/:id/public") async shop(@Param("id") id: string) {
      const s = (
        await pool.query(
          `SELECT s.name,s.description AS introduction,
            CASE WHEN s.profile->>'publishStory'='true' THEN s.profile->>'story' END AS story,
            CASE WHEN s.profile->>'publishContact'='true' THEN s.profile->>'phone' END AS phone,
            CASE WHEN s.profile->>'publishContact'='true' THEN s.profile->>'email' END AS email,
            s.profile->>'policy' AS policy,s.logo_key AS logo,s.cover_key AS banner,s.profile->>'contact' AS contact,s.profile->>'shippingPolicy' AS "shippingPolicy",s.profile->>'returnPolicy' AS "returnPolicy" FROM enab.shop s JOIN enab.application a ON a.id=s.application_id JOIN enab.account u ON u.id=s.owner_id WHERE s.id=$1 AND s.status='active' AND s.published_at<=clock_timestamp() AND a.status='approved' AND u.status='active' AND u.closed_at IS NULL AND (a.subject_type='individual' OR (a.authority_until>=current_date AND a.details->>'scope'='sell'))`,
          [ctx.id(id)],
        )
      ).rows[0];
      if (!s) throw new NotFoundException("Gian hàng không còn công khai.");
      return s;
    }
  }
  @Controller("workspace")
  @UseGuards(createAuthGuard(pool))
  class PrivateWorkspaceController {
    @Get("capabilities") capabilities(@Req() r: AuthRequest) {
      return ctx.tx(r.auth.id, async (c) => {
        const actor = r.auth.id;
        const applicationReview = await ctx.permission(
            c,
            actor,
            "application.review",
          ),
          listingReview = await ctx.permission(c, actor, "listing.review");
        return {
          applicationReview,
          listingReview,
          contentManage: await ctx.permission(c, actor, "content.moderate"),
          supportManage: await ctx.permission(c, actor, "support.manage"),
          payoutConfigured: !!process.env.PAYOUT_DATA_KEY,
          shops: (
            await c.query(
              `SELECT s.id,s.name,s.status,s.description AS introduction,s.cover_key AS banner,
               coalesce(s.profile->>'sellerPaused'='true',false) AS paused,a.subject_type AS "subjectType",a.id AS "applicationId"
               FROM enab.shop s JOIN enab.application a ON a.id=s.application_id
               JOIN enab.account u ON u.id=s.owner_id
               WHERE s.owner_id=$1 AND s.status='active' AND a.status='approved'
                 AND u.status='active' AND u.closed_at IS NULL
                 AND (a.subject_type='individual' OR (a.authority_until>=current_date AND a.details->>'scope'='sell'))
               ORDER BY s.published_at NULLS LAST,s.id`,
              [actor],
            )
          ).rows,
          reviewShops: applicationReview
            ? (
                await c.query(
                  `SELECT id,name,status FROM enab.shop s
                   WHERE s.owner_deleted_at IS NULL AND s.owner_id<>$1 AND NOT EXISTS(SELECT FROM enab.application x WHERE x.id=s.application_id AND x.retired_at IS NOT NULL)
                     AND NOT EXISTS(SELECT 1 FROM enab.shop_role sr WHERE sr.shop_id=s.id AND sr.user_id=$1 AND sr.revoked_at IS NULL AND (sr.expires_at IS NULL OR sr.expires_at>clock_timestamp()))
                   ORDER BY name,id LIMIT 100`,
                  [actor],
                )
              ).rows
            : [],
        };
      });
    }
    @Get("bootstrap") async bootstrap(
      @Req() r: AuthRequest,
      @Query("shopId") shopId?: string,
      @Query("mode") mode?: string,
    ) {
      const actor = r.auth.id,
        review = mode === "review";
      if (mode === "onboarding") {
        const [apps, categories] = await Promise.all([
          applications.list(actor, true),
          pool
            .query(
              "SELECT name,(rules->>'revision')::int AS revision,(rules->>'origin_evidence_required')::boolean AS origin_evidence_required,rules->'attributes' AS attributes FROM enab.category WHERE active=true ORDER BY name,id",
            )
            .then((r) => r.rows),
        ]);
        return {
          applications: apps,
          submissions: [],
          categories,
          drafts: [],
          published: [],
          profile: null,
          status: { status: "pending" },
          payout: null,
          ops: null,
        };
      }
      // Seller requests are authorized by the scoped services below. Review
      // permissions are only needed for the separate review workspace.
      const [canReview, canListing] = review
        ? await ctx.tx(actor, (c) =>
            Promise.all([
              ctx.permission(c, actor, "application.review"),
              ctx.permission(c, actor, "listing.review"),
            ]),
          )
        : [false, false];
      if (review && !canReview && !canListing)
        throw new NotFoundException("Bạn không có quyền xét duyệt.");
      const own =
        !shopId && !review
          ? await ctx.tx(
              actor,
              async (c) =>
                (
                  await c.query(
                    "SELECT id FROM enab.shop WHERE owner_id=$1 AND status='active' ORDER BY published_at NULLS LAST,id LIMIT 1",
                    [actor],
                  )
                ).rows[0]?.id,
            )
          : undefined;
      const selected = shopId ? ctx.id(shopId) : review ? undefined : own;
      const activeSeller = !review && !!selected;
      const [
        apps,
        submissions,
        categories,
        drafts,
        published,
        profile,
        status,
        payout,
        ops,
      ] = await Promise.all([
        review && !canReview ? [] : applications.list(actor,false,review ? {shopId:selected} : undefined),
        review && !canListing ? [] : products.submissions(actor, shopId, review),
        pool
          .query(
            "SELECT name,(rules->>'revision')::int AS revision,(rules->>'origin_evidence_required')::boolean AS origin_evidence_required,rules->'attributes' AS attributes FROM enab.category WHERE active=true ORDER BY name,id",
          )
          .then((r) => r.rows),
        activeSeller ? products.list(actor, selected) : [],
        activeSeller ? products.published(actor, selected) : [],
        selected && (activeSeller || canReview)
          ? shops.profile(actor, selected)
          : null,
        selected && (activeSeller || canReview)
          ? shops.status(actor, selected)
          : { status: "pending" },
        activeSeller && process.env.PAYOUT_DATA_KEY
          ? shops.payout(actor, selected)
          : null,
        activeSeller ? shops.operations(actor, selected, 7) : null,
      ]);
      return {
        applications: review ? apps.filter((a) => a.seller_id !== actor) : apps,
        submissions: review
          ? submissions.filter(
              (s) =>
                s.owner_id !== actor &&
                s.created_by !== actor &&
                s.updated_by !== actor,
            )
          : submissions,
        categories,
        drafts,
        published,
        profile,
        status,
        payout,
        ops,
      };
    }
    @Get("seller-applications") applications(@Req() r: AuthRequest) {
      return applications.list(r.auth.id);
    }
    @Post("seller-applications") createApplication(
      @Req() r: AuthRequest,
      @Body() b: unknown,
    ) {
      return applications.create(r.auth.id, b);
    }
    @Patch("seller-applications/:id") editApplication(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return applications.update(r.auth.id, id, b);
    }
    @Post("seller-applications/:id/submit") submitApplication(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return applications.submit(r.auth.id, id, b);
    }
    @Post("seller-applications/:id/appeal") appealApplication(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return applications.appeal(r.auth.id, id, b);
    }
    @Post("seller-applications/:id/decision") decideApplication(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return applications.decide(r.auth.id, id, b);
    }
    @Post("seller-applications/:id/priority") priority(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return applications.decide(r.auth.id, id, b, true);
    }
    @Get("seller-applications/:id/events") appEvents(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return applications.history(r.auth.id, id);
    }
    @Get("seller-applications/:id/evidence") appEvidence(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return applications.evidence(r.auth.id, id);
    }
    @Post("seller-applications/:id/evidence") appUpload(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return applications.upload(r.auth.id, id, b);
    }
    @Get("seller-applications/:id/evidence/:file") async appDownload(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Param("file") file: string,
      @Res() res: Response,
    ) {
      await ctx.tx(r.auth.id, async (c) => {
        if (
          !(
            await c.query(
              "SELECT id FROM enab.workspace_file WHERE id=$1 AND target_id=$2 AND purpose='application'",
              [ctx.id(file), ctx.id(id)],
            )
          ).rowCount
        )
          throw new NotFoundException();
      });
      send(res, await files.read(r.auth.id, file));
    }
    @Get("drafts") drafts(
      @Req() r: AuthRequest,
      @Query("shopId") shop?: string,
    ) {
      return products.list(r.auth.id, shop);
    }
    @Post("drafts") newDraft(
      @Req() r: AuthRequest,
      @Query("shopId") shop: string | undefined,
      @Body() b: unknown,
    ) {
      return products.create(r.auth.id, shop, b);
    }
    @Patch("drafts/:id") saveDraft(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return products.save(r.auth.id, id, b);
    }
    @Patch("drafts/:id/step") draftStep(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return products.save(r.auth.id, id, b, true);
    }
    @Post("drafts/:id/submit") submitDraft(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return products.submit(r.auth.id, id, b);
    }
    @Get("drafts/:id/origin-evidence") origin(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return ctx.tx(r.auth.id, async (c) => {
        const p = await products.locked(c, r.auth.id, id);
        return (
          await c.query(
            "SELECT id,file_name AS filename FROM enab.workspace_file WHERE purpose='origin' AND target_id=$1 ORDER BY created_at,id",
            [p.id],
          )
        ).rows;
      });
    }
    @Post("drafts/:id/origin-evidence") originUpload(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return ctx.tx(r.auth.id, async (c) => {
        const p = await products.locked(c, r.auth.id, id),
          l = await products.latest(c, p.id);
        if (l.status === "submitted")
          throw new BadRequestException("Bản nháp đang chờ duyệt.");
        return files.insert(c, r.auth.id, "origin", p.id, b);
      });
    }
    @Post("product-images") imageUpload(
      @Req() r: AuthRequest,
      @Body() b: unknown,
    ) {
      const v = validate(
        z
          .object({ draftId: z.uuid(), image: z.string().max(2800000) })
          .strict(),
        b,
      );
      return ctx.tx(r.auth.id, async (c) => {
        const p = await products.locked(c, r.auth.id, v.draftId),
          l = await products.latest(c, p.id);
        if (l.status === "submitted")
          throw new BadRequestException("Bản nháp đang chờ duyệt.");
        const f = await files.insert(c, r.auth.id, "product_image", p.id, {
          filename: "product.webp",
          content: v.image,
        });
        return { image: "image:" + f.id };
      });
    }
    @Get("product-images/:id/:mode") async imageRead(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Param("mode") mode: string,
      @Res() res: Response,
    ) {
      if (!["draft", "review"].includes(mode)) throw new NotFoundException();
      send(res, await files.read(r.auth.id, id, "product_image"));
    }
    @Get("origin-evidence/:id") async originRead(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Res() res: Response,
    ) {
      send(res, await files.read(r.auth.id, id, "origin"));
    }
    @Get("files/:id") async fileRead(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Res() res: Response,
    ) {
      send(res, await files.read(r.auth.id, id));
    }
    @Get("submissions") submissions(
      @Req() r: AuthRequest,
      @Query("shopId") shop?: string,
    ) {
      return products.submissions(r.auth.id, shop);
    }
    @Post("submissions/:id/decision") decideProduct(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return products.decide(r.auth.id, id, b);
    }
    @Get("submissions/:id/origin-evidence") submissionEvidence(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return ctx.tx(r.auth.id, async (c) => {
        const l = (
          await c.query("SELECT * FROM enab.listing WHERE id=$1", [ctx.id(id)])
        ).rows[0];
        if (!l) throw new NotFoundException();
        const p = await products.locked(c, r.auth.id, l.product_id, true);
        const canEdit = await ctx.permission(
          c,
          r.auth.id,
          "catalog.edit",
          p.shop_id,
        );
        if (!canEdit) {
          if (
            !["submitted", "approved"].includes(l.status) ||
            p.owner_id === r.auth.id ||
            l.created_by === r.auth.id ||
            l.updated_by === r.auth.id ||
            (
              await c.query(
                "SELECT 1 FROM enab.shop_role WHERE shop_id=$1 AND user_id=$2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp()) LIMIT 1",
                [p.shop_id, r.auth.id],
              )
            ).rowCount ||
            (
              await c.query(
                "SELECT dg.id FROM enab.draft_grant dg JOIN enab.listing dl ON dl.id=dg.listing_id WHERE dl.product_id=$1 AND dg.helper_id=$2 AND dg.accepted_at IS NOT NULL LIMIT 1",
                [p.id, r.auth.id],
              )
            ).rowCount
          )
            throw new NotFoundException(
              "Không tìm thấy chứng từ được phép xem.",
            );
        }
        return (
          await c.query(
            "SELECT id,file_name AS filename FROM enab.workspace_file WHERE purpose='origin' AND target_id=$1 AND id=ANY($2::uuid[]) ORDER BY created_at,id",
            [l.product_id, l.draft_data.originEvidenceIds ?? []],
          )
        ).rows;
      });
    }
    @Get("seller/products") publishedProducts(
      @Req() r: AuthRequest,
      @Query("shopId") shop?: string,
    ) {
      return products.published(r.auth.id, shop);
    }
    @Patch("products/:id/availability") availability(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return products.availability(r.auth.id, id, b);
    }
    @Patch("products/:id/stock") stock(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return products.stock(r.auth.id, id, b);
    }
    @Get("shops/profile") profile(
      @Req() r: AuthRequest,
      @Query("shopId") shop?: string,
    ) {
      return shops.profile(r.auth.id, shop);
    }
    @Patch("shops/profile") saveProfile(
      @Req() r: AuthRequest,
      @Query("shopId") shop: string | undefined,
      @Body() b: unknown,
    ) {
      return shops.save(r.auth.id, shop, b);
    }
    @Post("shops/profile/submit") submitProfile(
      @Req() r: AuthRequest,
      @Query("shopId") shop: string | undefined,
      @Body() b: unknown,
    ) {
      return shops.submit(r.auth.id, shop, b);
    }
    @Post("shops/profile/decision") decideProfile(
      @Req() r: AuthRequest,
      @Query("shopId") shop: string | undefined,
      @Body() b: unknown,
    ) {
      return shops.decide(r.auth.id, shop, b);
    }
    @Get("shops/closure") closure(
      @Req() r: AuthRequest,
      @Query("shopId") shop: string,
    ) {
      return shops.closure(r.auth.id, shop);
    }
    @Post("shops/closure") closeShop(
      @Req() r: AuthRequest,
      @Query("shopId") shop: string,
      @Body() raw: unknown,
    ) {
      return shops.closeShop(r.auth, shop, raw);
    }
    @Get("shops/status") shopStatus(
      @Req() r: AuthRequest,
      @Query("shopId") shop?: string,
    ) {
      return shops.status(r.auth.id, shop);
    }
    @Post("shops/status") changeShopStatus(
      @Req() r: AuthRequest,
      @Query("shopId") shop: string | undefined,
      @Body() b: unknown,
    ) {
      return shops.changeStatus(r.auth.id, shop, b);
    }
    @Post("shops/operations") pause(
      @Req() r: AuthRequest,
      @Query("shopId") shop: string,
      @Body() body: unknown,
    ) {
      return shops.setPause(r.auth.id, shop, body);
    }
    @Get("shops/operations") operations(
      @Req() r: AuthRequest,
      @Query("shopId") shop: string | undefined,
      @Query("days") days?: string,
      @Query("kind") kind?: string,
      @Query("offset") offset?: string,
    ) {
      return shops.operations(r.auth.id, shop, days, kind, offset);
    }
    @Get("payout-settings") payout(
      @Req() r: AuthRequest,
      @Query("shopId") shop?: string,
    ) {
      return shops.payout(r.auth.id, shop);
    }
    @Post("payout-settings") setPayout(
      @Req() r: AuthRequest,
      @Query("shopId") shop: string | undefined,
      @Body() b: unknown,
    ) {
      return shops.savePayout(r.auth, shop, b);
    }
    @Get("preferences/history") history(@Req() r: AuthRequest) {
      return library.list(r.auth.id, "viewed");
    }
    @Post("preferences/history/:id") view(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return library.mark(r.auth.id, id, "viewed", true);
    }
    @Delete("preferences/history") clearHistory(@Req() r: AuthRequest) {
      return library.clear(r.auth.id);
    }
    @Delete("preferences/history/:id") deleteView(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return library.mark(r.auth.id, id, "viewed", false);
    }
    @Get("preferences/favorites") favorites(@Req() r: AuthRequest) {
      return library.list(r.auth.id, "favorite");
    }
    @Post("preferences/favorites/:id") favorite(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return library.mark(r.auth.id, id, "favorite", true);
    }
    @Delete("preferences/favorites/:id") unfavorite(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return library.mark(r.auth.id, id, "favorite", false);
    }
    @Get("preferences/follows") follows(@Req() r: AuthRequest) {
      return library.follows(r.auth.id);
    }
    @Post("preferences/follows/:id") follow(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return library.follow(r.auth.id, id, true);
    }
    @Delete("preferences/follows/:id") unfollow(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return library.follow(r.auth.id, id, false);
    }
    @Post("preferences/vouchers/:id") saveVoucher(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return library.saveVoucher(r.auth.id, id);
    }
    @Get("preferences/vouchers") wallet(@Req() r: AuthRequest) {
      return library.wallet(r.auth.id);
    }
    @Get("tickets") tickets(
      @Req() r: AuthRequest,
      @Query("queue") queue?: string,
    ) {
      return support.list(r.auth.id, queue === "1");
    }
    @Post("tickets") createTicket(@Req() r: AuthRequest, @Body() b: unknown) {
      return support.create(r.auth.id, b);
    }
    @Get("support-orders") supportOrders(@Req() r: AuthRequest) {
      return support.orders(r.auth.id);
    }
    @Get("tickets/:id/messages") ticketMessages(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return support.messages(r.auth.id, id);
    }
    @Post("tickets/:id/messages") ticketReply(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return support.reply(r.auth.id, id, b);
    }
    @Get("tickets/:id/events") ticketEvents(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return support.events(r.auth.id, id);
    }
    @Get("tickets/:id/attachments") ticketAttachments(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return support.attachments(r.auth.id, id);
    }
    @Get("tickets/:id/attachments/:file") async ticketDownload(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Param("file") file: string,
      @Res() res: Response,
    ) {
      await ctx.tx(r.auth.id, async (c) => {
        const t = await support.ticket(c, r.auth.id, id);
        if (
          !(
            await c.query(
              "SELECT id FROM enab.workspace_file WHERE id=$1 AND target_id=$2 AND purpose='ticket'",
              [ctx.id(file), t.id],
            )
          ).rowCount
        )
          throw new NotFoundException();
      });
      send(res, await files.read(r.auth.id, file));
    }
    @Patch("tickets/:id") ticketStatus(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return support.status(r.auth.id, id, b);
    }
    @Get("policies/drafts") draftPolicies(@Req() r: AuthRequest) {
      return content.list(r.auth.id);
    }
    @Post("policies/drafts") newPolicy(
      @Req() r: AuthRequest,
      @Body() b: unknown,
    ) {
      return content.create(r.auth.id, b);
    }
    @Post("policies/:id/approve") approvePolicy(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return content.publish(r.auth.id, id);
    }
    @Get("policies/acceptances") acceptances(@Req() r: AuthRequest) {
      return content.receipts(r.auth.id);
    }
    @Post("policies/acceptances") accept(
      @Req() r: AuthRequest,
      @Body() b: unknown,
    ) {
      return content.accept(r.auth.id, b);
    }
    @Get("help/admin") adminHelp(@Req() r: AuthRequest) {
      return content.list(r.auth.id, true);
    }
    @Post("help/admin") newHelp(@Req() r: AuthRequest, @Body() b: unknown) {
      return content.create(r.auth.id, b, true);
    }
    @Post("help/admin/:id/publish") publishHelp(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return content.publish(r.auth.id, id);
    }
  }
  return [PublicWorkspaceController, PrivateWorkspaceController];
}
