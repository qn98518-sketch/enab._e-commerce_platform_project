import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  ServiceUnavailableException,
  HttpException,
} from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import type { Response } from "express";
import { createHash } from "node:crypto";
import sharp from "sharp";
import {
  buyerId,
  buyerPage,
  buyerCasePage,
  buyerReturn,
  buyerCaseAction,
  buyerReview,
  sellerCaseAction,
  type BuyerCase,
  type BuyerDetail,
  type BuyerOrderPage,
  type BuyerReview,
} from "@enab/shared/buyer";
import { createAuthGuard, type AuthRequest } from "./auth-context";
import { validate } from "./account";
import { CommerceService } from "./commerce";
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const deadline = (v: unknown, days: unknown) =>
  v
    ? new Date(
        new Date(v as string).getTime() + Number(days) * 86400000,
      ).toISOString()
    : null;
type Row = Record<string, any>;
export class BuyerService {
  constructor(private pool: Pool) {}
  async tx<T>(actor: string, work: (c: PoolClient) => Promise<T>) {
    const c = await this.pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("SET LOCAL lock_timeout='5s'");
      await c.query("SET LOCAL statement_timeout='15s'");
      await c.query("SELECT set_config('enab.actor_id',$1,true)", [actor]);
      if (
        !(
          await c.query(
            "SELECT 1 FROM enab.account WHERE id=$1 AND status='active'",
            [actor],
          )
        ).rowCount
      )
        throw new ForbiddenException("Tài khoản không còn hoạt động.");
      const out = await work(c);
      await c.query("COMMIT");
      return out;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => undefined);
      if (e instanceof HttpException) throw e;
      const code = (e as { code?: string }).code;
      if (code === "P0002")
        throw new NotFoundException("Không tìm thấy dữ liệu của bạn.");
      if (code === "42501")
        throw new ForbiddenException(
          "Bạn không có quyền thực hiện thao tác này.",
        );
      if (["40001", "40P01", "23505", "P0001", "22023"].includes(code ?? ""))
        throw new ConflictException({
          code: "STATE_CHANGED",
          message:
            "Trạng thái, thời hạn, số lượng hoặc phiên bản không còn phù hợp. Tải lại dữ liệu để kiểm tra trước khi gửi lại.",
        });
      throw new ServiceUnavailableException(
        "Chưa thể xử lý dữ liệu đơn hàng. Vui lòng thử lại.",
      );
    } finally {
      c.release();
    }
  }
  async page(actor: string, raw: unknown): Promise<BuyerOrderPage> {
    const v = validate(buyerPage, raw);
    return this.tx(actor, async (c) => {
      const filter =
          "buyer_id=$1 AND ($2='all' OR status=$2) AND ($3='' OR order_no::text ILIKE '%'||$3||'%' ESCAPE '\\')",
        args = [
          actor,
          v.status,
          v.q.replace(/^EN-/i, "").replace(/[\\%_]/g, "\\$&"),
        ];
      const rows = (
        await c.query(
          `SELECT id FROM enab.sales_order WHERE ${filter} ORDER BY created_at DESC,id DESC LIMIT 26 OFFSET $4`,
          [...args, v.offset],
        )
      ).rows;
      const total = Number(
        (
          await c.query(
            `SELECT count(*)::int AS n FROM enab.sales_order WHERE ${filter}`,
            args,
          )
        ).rows[0].n,
      );
      const summary = (
        await c.query(
          `SELECT count(*)::int AS total,count(*) FILTER(WHERE status='pending')::int AS pending,count(*) FILTER(WHERE status='shipping')::int AS shipping,
   (SELECT count(*)::int FROM enab.review WHERE buyer_id=$1) AS "reviewCount",
   (SELECT count(*)::int FROM enab.return_case WHERE buyer_id=$1 AND status='needs_info') AS "needsInfo",(SELECT count(*)::int FROM enab.return_case WHERE buyer_id=$1) AS cases
   FROM enab.sales_order WHERE buyer_id=$1`,
          [actor],
        )
      ).rows[0];
      return {
        items: rows.length
          ? await new CommerceService(this.pool).ordersIn(
              c,
              actor,
              undefined,
              rows.slice(0, 25).map((r) => r.id),
            )
          : [],
        total,
        hasMore: rows.length > 25,
        summary,
      };
    });
  }
  async casesIn(
    c: PoolClient,
    actor: string,
    order?: string,
    seller = false,
    caseIds?: string[],
  ): Promise<BuyerCase[]> {
    const rows = (
      await c.query(
        `SELECT r.*,clock_timestamp() AS server_now,o.order_no::text AS number,o.after_sales_policy,i.item_name FROM enab.return_case r JOIN enab.sales_order o ON o.id=r.order_id JOIN enab.order_item i ON i.id=r.item_id WHERE ${seller ? "enab.has_permission($1,'return.respond',o.shop_id) AND o.buyer_id<>$1" : "r.buyer_id=$1"} AND ($2::uuid IS NULL OR r.order_id=$2) AND ($3::uuid[] IS NULL OR r.id=ANY($3::uuid[])) ORDER BY r.created_at DESC,r.id LIMIT 200`,
        [actor, order ?? null, caseIds ?? null],
      )
    ).rows;
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id),
      events = (
        await c.query(
          "SELECT id,case_id,actor_kind,kind,message,created_at,file_name FROM enab.after_sale_event WHERE case_id=ANY($1::uuid[]) ORDER BY created_at,id",
          [ids],
        )
      ).rows;
    const refunds = (
      await c.query(
        "SELECT id,case_id,amount,status,created_at,settled_at,failure_code FROM enab.refund WHERE case_id=ANY($1::uuid[]) ORDER BY created_at,id",
        [ids],
      )
    ).rows;
    return rows.map((r) => ({
      id: r.id,
      serverNow: iso(r.server_now)!,
      orderId: r.order_id,
      orderNumber: r.number,
      itemId: r.item_id,
      name: r.item_name,
      quantity: r.quantity,
      resolution: r.requested_resolution ?? "return",
      reason: r.reason,
      detail: r.detail ?? "",
      status: r.status,
      reply: r.reply,
      createdAt: iso(r.created_at)!,
      decisionAt: iso(r.decision_at),
      decisionReason: r.decision_reason,
      appealStatus: r.appeal_status,
      appealUntil:
        r.status === "rejected"
          ? deadline(r.decision_at, r.after_sales_policy.appealDays)
          : null,
      events: events
        .filter((e) => e.case_id === r.id)
        .map((e) => ({
          id: e.id,
          kind: e.kind,
          message: e.message,
          actor: e.actor_kind,
          at: iso(e.created_at)!,
          fileName: e.file_name,
        })),
      refunds: refunds
        .filter((f) => f.case_id === r.id)
        .map((f) => ({
          id: f.id,
          amount: Number(f.amount),
          status: f.status,
          createdAt: iso(f.created_at)!,
          settledAt: iso(f.settled_at),
          failure: f.failure_code,
        })),
    }));
  }
  cases(actor: string, seller = false, raw: unknown = {}) {
    const v = validate(buyerCasePage, raw);
    return this.tx(actor, async (c) => {
      const where = `${seller ? "enab.has_permission($1,'return.respond',o.shop_id) AND o.buyer_id<>$1" : "r.buyer_id=$1"} AND ($2='all' OR r.status=$2) AND ($3::uuid IS NULL OR o.shop_id=$3)`,
        args = [actor, v.status, v.shopId ?? null];
      const ids = (
        await c.query(
          `SELECT r.id FROM enab.return_case r JOIN enab.sales_order o ON o.id=r.order_id WHERE ${where} ORDER BY r.created_at DESC,r.id LIMIT 26 OFFSET $4`,
          [...args, v.offset],
        )
      ).rows;
      const total = Number(
        (
          await c.query(
            `SELECT count(*)::int AS n FROM enab.return_case r JOIN enab.sales_order o ON o.id=r.order_id WHERE ${where}`,
            args,
          )
        ).rows[0].n,
      );
      return {
        items: ids.length
          ? await this.casesIn(
              c,
              actor,
              undefined,
              seller,
              ids.slice(0, 25).map((r) => r.id),
            )
          : [],
        total,
        hasMore: ids.length > 25,
      };
    });
  }
  async case(actor: string, raw: unknown) {
    const id = validate(buyerId, raw);
    return this.tx(actor, async (c) => {
      const own = (
        await c.query(
          "SELECT order_id FROM enab.return_case WHERE id=$1 AND buyer_id=$2",
          [id, actor],
        )
      ).rows[0];
      if (!own) throw new NotFoundException("Không tìm thấy hồ sơ của bạn.");
      return (await this.casesIn(c, actor, own.order_id, false, [id])).find(
        (x) => x.id === id,
      )!;
    });
  }
  async reviewsIn(c: PoolClient, actor: string, order?: string, offset = 0) {
    return (
      await c.query(
        'SELECT r.item_id AS "itemId",r.stars,coalesce(r.body,\'\') AS body,r.version,r.updated_at,r.seller_reply AS reply,r.visibility,i.item_name AS name,o.order_no::text AS number,o.id AS "orderId" FROM enab.review r JOIN enab.order_item i ON i.id=r.item_id JOIN enab.sales_order o ON o.id=r.order_id WHERE r.buyer_id=$1 AND ($2::uuid IS NULL OR r.order_id=$2) ORDER BY r.updated_at DESC,r.item_id LIMIT CASE WHEN $2::uuid IS NULL THEN 26 ELSE 1000 END OFFSET $3',
        [actor, order ?? null, offset],
      )
    ).rows.map((r) => ({ ...r, updatedAt: iso(r.updated_at)! }));
  }
  reviews(actor: string, raw: unknown = {}) {
    const v = validate(buyerCasePage, raw);
    return this.tx(actor, async (c) => {
      const rows = await this.reviewsIn(c, actor, undefined, v.offset),
        total = Number(
          (
            await c.query(
              "SELECT count(*)::int AS n FROM enab.review WHERE buyer_id=$1",
              [actor],
            )
          ).rows[0].n,
        );
      return { items: rows.slice(0, 25), total, hasMore: rows.length > 25 };
    });
  }
  detail(actor: string, raw: unknown): Promise<BuyerDetail> {
    const id = validate(buyerId, raw);
    return this.tx(actor, async (c) => {
      const r = (
        await c.query(
          "SELECT *,enab.buyer_delivered(id) AS delivered_at,EXISTS(SELECT FROM enab.shipment s WHERE s.order_id=enab.sales_order.id AND handed_over_at IS NOT NULL) AS handed_over,clock_timestamp() AS now FROM enab.sales_order WHERE id=$1 AND buyer_id=$2",
          [id, actor],
        )
      ).rows[0];
      if (!r) throw new NotFoundException("Không tìm thấy đơn hàng của bạn.");
      const order = (
        await new CommerceService(this.pool).ordersIn(c, actor, undefined, [id])
      )[0];
      const cases = await this.casesIn(c, actor, id),
        reviews = await this.reviewsIn(c, actor, id),
        until = deadline(r.delivered_at, r.after_sales_policy.returnDays),
        reviewUntil = deadline(r.delivered_at, r.after_sales_policy.reviewDays);
      const lines = (
        await c.query(
          "SELECT id,sku_id,item_name,coalesce(sku_code_snapshot,sku_id::text) AS code,quantity FROM enab.order_item WHERE order_id=$1 ORDER BY id",
          [id],
        )
      ).rows;
      const events = (
        await c.query(
          "SELECT id,status,reason,occurred_at FROM enab.order_event WHERE order_id=$1 ORDER BY occurred_at,id",
          [id],
        )
      ).rows;
      const parcels = (
        await c.query(
          "SELECT id,carrier,tracking_no,status,updated_at,estimated_at,delivered_at,failure_reason FROM enab.shipment WHERE order_id=$1 ORDER BY id",
          [id],
        )
      ).rows;
      const se = parcels.length
        ? (
            await c.query(
              "SELECT shipment_id,status,reason,occurred_at FROM enab.shipment_event WHERE shipment_id=ANY($1::uuid[]) ORDER BY occurred_at,id",
              [parcels.map((p) => p.id)],
            )
          ).rows
        : [];
      return {
        order,
        canCancel:
          ["pending", "confirmed", "processing"].includes(r.status) &&
          !r.handed_over,
        serverNow: iso(r.now)!,
        deliveredAt: iso(r.delivered_at),
        returnUntil: until,
        reviewUntil,
        lines: lines.map((l) => ({
          id: l.id,
          skuId: l.sku_id,
          code: l.code,
          name: l.item_name,
          quantity: l.quantity,
          remaining: Math.max(
            0,
            l.quantity -
              cases
                .filter((x) => x.itemId === l.id && x.status !== "rejected")
                .reduce((n, x) => n + x.quantity, 0),
          ),
          canReview:
            !!reviewUntil &&
            new Date(r.now).getTime() < Date.parse(reviewUntil) &&
            l.quantity >
              cases
                .filter(
                  (x) =>
                    x.itemId === l.id &&
                    ["return", "exchange"].includes(x.resolution) &&
                    ["approved", "received", "closed"].includes(x.status),
                )
                .reduce((n, x) => n + x.quantity, 0),
        })),
        events: events.map((e) => ({
          id: e.id,
          status: e.status,
          reason: e.reason,
          at: iso(e.occurred_at)!,
        })),
        shipments: parcels.map((p) => ({
          id: p.id,
          carrier: p.carrier,
          tracking: p.tracking_no,
          status: p.status,
          updatedAt: iso(p.updated_at)!,
          eta: iso(p.estimated_at),
          deliveredAt: iso(p.delivered_at),
          failure: p.failure_reason,
          events: se
            .filter((e) => e.shipment_id === p.id)
            .map((e) => ({
              status: e.status,
              reason: e.reason,
              at: iso(e.occurred_at)!,
            })),
        })),
        cases,
        reviews,
      };
    });
  }
  async command(
    actor: string,
    action: string,
    target: string,
    key: string,
    payload: Row,
    file?: { name: string; mime: string; data: string },
  ) {
    let bytes: Buffer | null = null,
      name: string | null = null;
    if (file) {
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(file.data))
        throw new BadRequestException("Ảnh không hợp lệ.");
      try {
        const input = Buffer.from(file.data, "base64");
        if (!input.length || input.length > 1048576) throw Error();
        const image = sharp(input, { limitInputPixels: 16000000 });
        const meta = await image.metadata();
        if (!["jpeg", "png", "webp"].includes(meta.format ?? "")) throw Error();
        bytes = await image
          .rotate()
          .resize({
            width: 1600,
            height: 1600,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 80 })
          .toBuffer();
        if (bytes.length > 524288) throw Error();
        name =
          file.name.replace(/[\u0000-\u001f\u007f\\/]/g, "_").slice(0, 100) +
          ".webp";
      } catch {
        throw new BadRequestException(
          "Dùng ảnh JPG, PNG hoặc WebP tối đa 1 MB, tối đa 16 megapixel.",
        );
      }
    }
    const safe = {
      ...payload,
      fileFingerprint: file
        ? createHash("sha256")
            .update(Buffer.from(file.data, "base64"))
            .digest("hex")
        : null,
    };
    return this.tx(actor, async (c) => {
      if (action === "appeal" || action === "seller") {
        const priorEvent = await c.query(
          "SELECT 1 FROM enab.after_sale_event WHERE case_id=$1 AND request_key=$2 LIMIT 1",
          [target, key],
        );
        if (!priorEvent.rowCount) {
          if (action === "appeal") {
            const existing = (
              await c.query<{ status: string }>(
                "SELECT status FROM enab.return_case WHERE id=$1 AND buyer_id=$2 FOR UPDATE",
                [target, actor],
              )
            ).rows[0];
            if (existing && existing.status !== "rejected")
              throw new ConflictException({
                code: "STATE_CHANGED",
                message: "Chỉ có thể khiếu nại hồ sơ đã bị từ chối.",
              });
          } else {
            const existing = (
              await c.query<{
                status: string;
                item_id: string;
                quantity: number;
                appeal_status: string | null;
                item_qty: number;
              }>(
                `SELECT r.status,r.item_id,r.quantity,r.appeal_status,i.quantity AS item_qty
                 FROM enab.return_case r JOIN enab.sales_order o ON o.id=r.order_id JOIN enab.order_item i ON i.id=r.item_id
                 WHERE r.id=$1 AND o.buyer_id<>$2 AND enab.has_permission($2,'return.respond',o.shop_id) FOR UPDATE OF r`,
                [target, actor],
              )
            ).rows[0];
            if (existing) {
              if (existing.status === "closed")
                throw new ConflictException({
                  code: "STATE_CHANGED",
                  message: "Hồ sơ đã đóng, không thể mở lại.",
                });
              if (
                existing.appeal_status === "open" &&
                existing.status !== "rejected" &&
                ["approved", "rejected"].includes(String(payload.action))
              )
                throw new ConflictException({
                  code: "STATE_CHANGED",
                  message: "Chỉ xử lý khiếu nại cho hồ sơ đã bị từ chối.",
                });
              if (
                existing.status === "rejected" &&
                String(payload.action) === "approved"
              ) {
                const activeOther = await c.query(
                  "SELECT 1 FROM enab.return_case WHERE item_id=$1 AND id<>$2 AND status NOT IN('closed','rejected') LIMIT 1",
                  [existing.item_id, target],
                );
                if (activeOther.rowCount)
                  throw new ConflictException({
                    code: "STATE_CHANGED",
                    message: "Dòng hàng đã có hồ sơ hậu mãi khác đang xử lý.",
                  });
                const used = Number(
                  (
                    await c.query<{ used: string }>(
                      "SELECT coalesce(sum(quantity),0) AS used FROM enab.return_case WHERE item_id=$1 AND id<>$2 AND status<>'rejected'",
                      [existing.item_id, target],
                    )
                  ).rows[0].used,
                );
                if (used + Number(existing.quantity) > Number(existing.item_qty))
                  throw new ConflictException({
                    code: "STATE_CHANGED",
                    message: "Số lượng yêu cầu vượt quá số lượng đã mua.",
                  });
              }
            }
          }
        }
      }
      return {
        id: (
          await c.query(
            "SELECT enab.buyer_case_command($1,$2,$3,$4,$5,$6) AS id",
            [action, target, key, safe, name, bytes],
          )
        ).rows[0].id,
      };
    });
  }
  open(actor: string, raw: unknown) {
    const v = validate(buyerReturn, raw),
      { file, requestKey, ...payload } = v;
    return this.command(actor, "open", v.itemId, requestKey, payload, file);
  }
  action(actor: string, id: unknown, raw: unknown) {
    const v = validate(buyerCaseAction, raw),
      { file, requestKey, ...payload } = v;
    return this.command(
      actor,
      v.action,
      validate(buyerId, id),
      requestKey,
      payload,
      file,
    );
  }
  manage(actor: string, id: unknown, raw: unknown) {
    const v = validate(sellerCaseAction, raw),
      { requestKey, ...payload } = v;
    return this.command(
      actor,
      "seller",
      validate(buyerId, id),
      requestKey,
      payload,
    );
  }
  review(actor: string, id: unknown, raw: unknown) {
    const v = validate(buyerReview, raw),
      item = validate(buyerId, id);
    return this.tx(actor, async (c) => ({
      id: (
        await c.query("SELECT enab.buyer_submit_review($1,$2,$3,$4) AS id", [
          item,
          v.version,
          v.stars,
          v.body,
        ])
      ).rows[0].id,
    }));
  }
  evidence(actor: string, id: unknown) {
    return this.tx(actor, async (c) => {
      const r = (
        await c.query(
          "SELECT e.body FROM enab.after_sale_event e JOIN enab.return_case r ON r.id=e.case_id JOIN enab.sales_order o ON o.id=r.order_id WHERE e.id=$1 AND (r.buyer_id=$2 OR (o.buyer_id<>$2 AND enab.has_permission($2,'return.respond',o.shop_id))) AND e.body IS NOT NULL",
          [validate(buyerId, id), actor],
        )
      ).rows[0];
      if (!r) throw new NotFoundException("Không tìm thấy chứng cứ.");
      return r.body as Buffer;
    });
  }
}
export function buyerController(pool: Pool) {
  const service = new BuyerService(pool);
  @Controller("commerce/buyer")
  @UseGuards(createAuthGuard(pool))
  class BuyerController {
    @Get("orders") page(@Req() r: AuthRequest, @Query() q: unknown) {
      return service.page(r.auth.id, q);
    }
    @Get("orders/:id") detail(@Req() r: AuthRequest, @Param("id") id: string) {
      return service.detail(r.auth.id, id);
    }
    @Get("cases") cases(@Req() r: AuthRequest, @Query() q: unknown) {
      return service.cases(r.auth.id, false, q);
    }
    @Get("cases/:id") one(@Req() r: AuthRequest, @Param("id") id: string) {
      return service.case(r.auth.id, id);
    }
    @Post("cases") open(@Req() r: AuthRequest, @Body() b: unknown) {
      return service.open(r.auth.id, b);
    }
    @Post("cases/:id/action") action(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.action(r.auth.id, id, b);
    }
    @Get("reviews") reviews(@Req() r: AuthRequest, @Query() q: unknown) {
      return service.reviews(r.auth.id, q);
    }
    @Post("reviews/:id") review(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.review(r.auth.id, id, b);
    }
    @Get("manage") manage(@Req() r: AuthRequest, @Query() q: unknown) {
      return service.cases(r.auth.id, true, q);
    }
    @Post("manage/:id") decision(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.manage(r.auth.id, id, b);
    }
    @Get("evidence/:id") async evidence(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Res() res: Response,
    ) {
      const body = await service.evidence(r.auth.id, id);
      res.setHeader("Content-Type", "image/webp");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="evidence.webp"',
      );
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.send(body);
    }
  }
  return BuyerController;
}

export function publicBuyerReviewsController(pool: Pool) {
  @Controller("product-reviews")
  class ProductReviewsController {
    @Get() async list(@Query("skus") raw?: string) {
      const ids = raw?.split(",") ?? [];
      if (
        !ids.length ||
        ids.length > 100 ||
        ids.some((id) => !buyerId.safeParse(id).success)
      )
        throw new BadRequestException("Chọn SKU hợp lệ.");
      try {
        const r = await pool.query(
          `SELECT i.sku_id AS "skuId",v.stars,coalesce(v.body,'') AS body,v.seller_reply AS reply,v.updated_at AS "updatedAt" FROM enab.review v JOIN enab.order_item i ON i.id=v.item_id JOIN enab.catalog c ON c.id=i.sku_id JOIN enab.sales_order o ON o.id=i.order_id WHERE i.sku_id=ANY($1::uuid[]) AND v.visibility='public' AND o.status IN('delivered','completed') ORDER BY v.updated_at DESC,v.item_id LIMIT 100`,
          [ids],
        );
        return r.rows.map((v) => ({ ...v, updatedAt: iso(v.updatedAt) }));
      } catch {
        throw new ServiceUnavailableException("Chưa thể tải đánh giá.");
      }
    }
  }
  return ProductReviewsController;
}
