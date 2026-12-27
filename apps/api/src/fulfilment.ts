import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpException,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import type { Response } from "express";
import {
  fulfilmentId,
  fulfilmentPage,
  manualProofDecision,
  manualProofInput,
  sellerCommand,
  type SellerOrder,
  type SellerOrderPage,
  type ManualProof,
  type ManualReviewPage,
} from "@enab/shared/fulfilment";
import { moneyNumber } from "@enab/shared/checkout";
import { createAuthGuard, type AuthRequest } from "./auth-context";
import { validate } from "./account";
import { validEvidenceContent } from "./verification";

export function fulfilmentFailure(e: unknown): never {
  if (e instanceof HttpException) throw e;
  const code = (e as { code?: string })?.code;
  if (code === "42501")
    throw new ForbiddenException(
      "Bạn không có quyền thực hiện hoặc không độc lập với gian hàng.",
    );
  if (code === "40001" || code === "40P01" || code === "P0001")
    throw new ConflictException(
      "Dữ liệu đã thay đổi. Tải lại và kiểm tra trước khi xác nhận.",
    );
  if (code === "23505")
    throw new ConflictException(
      "Yêu cầu đã tồn tại hoặc mã gửi đã được dùng. Tải lại để kiểm tra.",
    );
  if (["22023", "23514", "23502", "54000"].includes(code ?? ""))
    throw new BadRequestException(
      "Chứng từ, số tiền hoặc bước xử lý không hợp lệ. Kiểm tra trạng thái đơn và thông tin đã nhập.",
    );
  if (["42P01", "42883", "42703", "55P03", "57014"].includes(code ?? ""))
    throw new ServiceUnavailableException(
      "Nghiệp vụ giao hàng/đối soát chưa sẵn sàng. Vui lòng thử lại sau.",
    );
  throw e;
}
export function decodeManualProof(raw: unknown) {
  const v = validate(manualProofInput, raw),
    bytes = Buffer.from(v.base64, "base64");
  if (
    bytes.toString("base64") !== v.base64 ||
    !validEvidenceContent(v.mimeType, bytes)
  )
    throw new BadRequestException(
      "Chọn PDF, PNG hoặc JPEG hợp lệ, tối đa 2 MB.",
    );
  return { v, bytes };
}
const proofFields = `m.id,m.order_id AS "orderId",m.kind,m.amount::float8 AS amount,m.reference,m.occurred_at AS "occurredAt",m.note,m.file_name AS "fileName",m.mime_type AS "mimeType",m.status,m.decision_reason AS reason,m.submitted_at AS "submittedAt",m.reviewed_at AS "reviewedAt"`;
const orderSelect = `SELECT o.*,s.name AS shop_name,coalesce((SELECT p.status FROM enab.payment p WHERE p.order_id=o.id ORDER BY (p.status='succeeded') DESC,p.created_at DESC LIMIT 1),'unpaid') AS payment_status
 FROM enab.sales_order o JOIN enab.shop s ON s.id=o.shop_id`;
type OrderRow = {
  id: string;
  order_no: string;
  checkout_quote_id: string | null;
  shop_id: string;
  shop_name: string;
  status: string;
  payment_status: SellerOrder["paymentStatus"];
  method: SellerOrder["method"];
  created_at: Date;
  updated_at: Date;
  recipient: SellerOrder["recipient"];
  invoice: SellerOrder["invoice"];
  delivery: string;
  subtotal: string;
  shipping: string;
  discount: string;
  extra_fees: string;
  total: string;
  confirm_by?: Date;
  handover_by?: Date;
  cancel_reason?: string;
};
type LineRow = {
  order_id: string;
  sku_id: string;
  item_name: string;
  variant: string | null;
  quantity: number;
  unit_price: string;
  allocated_discount: string | null;
};
export class FulfilmentService {
  constructor(private readonly pool: Pool) {}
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
            "SELECT id FROM enab.account WHERE id=$1 AND status='active'",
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
      return fulfilmentFailure(e);
    } finally {
      c.release();
    }
  }
  private async mapOrders(
    c: PoolClient,
    rows: OrderRow[],
  ): Promise<SellerOrder[]> {
    if (!rows.length) return [];
    const ids = rows.map((o) => o.id);
    const lines = (
      await c.query<LineRow>(
        "SELECT * FROM enab.order_item WHERE order_id=ANY($1::uuid[]) ORDER BY order_id,sku_id",
        [ids],
      )
    ).rows;
    const proofs = (
      await c.query<ManualProof>(
        `SELECT ${proofFields} FROM enab.manual_order_proof m WHERE m.order_id=ANY($1::uuid[]) ORDER BY m.submitted_at DESC,m.id`,
        [ids],
      )
    ).rows;
    const parcels = (
      await c.query<{
        orderId: string;
        id: string;
        carrier: string;
        tracking: string;
        status: string;
      }>(
        `SELECT order_id AS "orderId",id,carrier,tracking_no AS tracking,status FROM enab.shipment WHERE order_id=ANY($1::uuid[]) ORDER BY id`,
        [ids],
      )
    ).rows;
    return rows.map((o) => ({
      id: o.id,
      number: String(o.order_no),
      checkoutId: o.checkout_quote_id,
      shopId: o.shop_id,
      shopName: o.shop_name,
      status: o.status,
      paymentStatus: o.payment_status,
      method: o.method,
      createdAt: new Date(o.created_at).toISOString(),
      updatedAt: new Date(o.updated_at).toISOString(),
      confirmBy: o.confirm_by ? new Date(o.confirm_by).toISOString() : null,
      handoverBy: o.handover_by ? new Date(o.handover_by).toISOString() : null,
      cancelReason: o.cancel_reason ?? null,
      recipient: o.recipient,
      invoice: o.invoice,
      delivery: o.delivery,
      subtotal: moneyNumber(o.subtotal),
      shipping: moneyNumber(o.shipping),
      discount: moneyNumber(o.discount),
      extraFees: moneyNumber(o.extra_fees),
      total: moneyNumber(o.total),
      lines: lines
        .filter((l) => l.order_id === o.id)
        .map((l) => ({
          skuId: l.sku_id,
          name: l.item_name,
          variant: l.variant,
          quantity: l.quantity,
          unitPrice: moneyNumber(l.unit_price),
          discount: moneyNumber(l.allocated_discount ?? 0),
          image: null,
        })),
      proofs: proofs.filter((p) => p.orderId === o.id),
      shipments: parcels
        .filter((p) => p.orderId === o.id)
        .map(({ id, carrier, tracking, status }) => ({
          id,
          carrier,
          tracking,
          status,
        })),
    }));
  }
  list(actor: string, raw: unknown): Promise<SellerOrderPage> {
    const p = validate(fulfilmentPage, raw);
    return this.tx(actor, async (c) => {
      if (
        p.shopId &&
        !(
          await c.query(
            "SELECT enab.has_permission($1,'order.fulfill',$2) AS ok",
            [actor, p.shopId],
          )
        ).rows[0].ok
      )
        throw new ForbiddenException(
          "Bạn không có quyền xử lý đơn gian hàng này.",
        );
      await c.query(
        `INSERT INTO enab.notification(recipient_id,event_key,body) SELECT $1,'seller-deadline:'||o.id||':'||coalesce(o.handover_by,o.confirm_by)::text,jsonb_build_object('kind','seller_tools','target','order','targetId',o.id,'title','Đơn hàng cần xử lý','body','Đơn EN-'||o.order_no||' sắp đến hoặc đã quá hạn xử lý.')::text FROM enab.sales_order o WHERE enab.has_permission($1,'order.fulfill',o.shop_id) AND ($2::uuid IS NULL OR o.shop_id=$2) AND o.status IN('pending','confirmed','processing') AND coalesce(o.handover_by,o.confirm_by)<=clock_timestamp()+interval '24 hours' ON CONFLICT(recipient_id,event_key) DO NOTHING`,
        [actor, p.shopId ?? null],
      );
      const where = `enab.has_permission($1,'order.fulfill',o.shop_id) AND ($2::uuid IS NULL OR o.shop_id=$2) AND ($3='' OR o.order_no::text LIKE '%'||$3||'%') AND ($4='' OR ($4='awaiting' AND o.status IN('pending','confirmed','processing')) OR ($4='packing' AND o.status IN('confirmed','processing')) OR ($4='delivery' AND o.status IN('shipping','delivered','failed_delivery')) OR ($4='overdue' AND o.status IN('pending','confirmed','processing') AND coalesce(o.handover_by,o.confirm_by)<now()) OR o.status::text=$4) AND ($5::date IS NULL OR o.created_at>=($5::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')) AND ($6::date IS NULL OR o.created_at<($6::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')) AND ($7::int=0 OR o.created_at>=clock_timestamp()-make_interval(days=>$7))`;
      if (p.from && p.to && p.from >= p.to)
        throw new BadRequestException("Kiểm tra khoảng ngày.");
      const args = [
        actor,
        p.shopId ?? null,
        p.q.replace(/^EN-/i, ""),
        p.status,
        p.from ?? null,
        p.to ?? null,
        p.days,
      ];
      const rows = (
        await c.query<OrderRow>(
          `${orderSelect} WHERE ${where} ORDER BY o.created_at DESC,o.id DESC LIMIT 26 OFFSET $8`,
          [...args, p.offset],
        )
      ).rows;
      const summary = (
        await c.query<SellerOrderPage["summary"]>(
          `SELECT count(*) FILTER(WHERE o.status='pending')::int AS pending,count(*) FILTER(WHERE o.status IN ('confirmed','processing'))::int AS processing,count(*) FILTER(WHERE o.status='shipping')::int AS shipping,count(*) FILTER(WHERE o.status='delivered' AND NOT EXISTS(SELECT FROM enab.payment p WHERE p.order_id=o.id AND p.status='succeeded'))::int AS "unpaidDelivered" FROM enab.sales_order o WHERE ${where}`,
          args,
        )
      ).rows[0];
      return {
        items: await this.mapOrders(c, rows.slice(0, 25)),
        hasMore: rows.length > 25,
        summary,
      };
    });
  }
  detail(actor: string, rawId: unknown) {
    const id = validate(fulfilmentId, rawId);
    return this.tx(actor, async (c) => {
      const rows = (
        await c.query<OrderRow>(
          orderSelect +
            " WHERE o.id=$1 AND enab.has_permission($2,'order.fulfill',o.shop_id)",
          [id, actor],
        )
      ).rows;
      if (!rows.length) throw new NotFoundException();
      return (await this.mapOrders(c, rows))[0];
    });
  }
  command(actor: string, rawId: unknown, raw: unknown) {
    const id = validate(fulfilmentId, rawId),
      v = validate(sellerCommand, raw);
    return this.tx(actor, async (c) => {
      await c.query("SELECT enab.command_seller_order($1,$2,$3,$4,$5,$6,$7)", [
        id,
        v.expectedStatus,
        v.target,
        v.reason,
        v.carrier,
        v.tracking,
        v.requestKey,
      ]);
      return { ok: true };
    });
  }
  submit(actor: string, rawId: unknown, raw: unknown) {
    const id = validate(fulfilmentId, rawId),
      { v, bytes } = decodeManualProof(raw);
    return this.tx(actor, async (c) => {
      const prior = await c.query(
        "SELECT 1 FROM enab.manual_order_proof WHERE order_id=$1 AND request_key=$2 LIMIT 1",
        [id, v.requestKey],
      );
      if (!prior.rowCount) {
        const bounds = (
          await c.query<{ handed_over_at: Date | null; delivered_at: Date | null }>(
            `SELECT (SELECT max(s.handed_over_at) FROM enab.shipment s WHERE s.order_id=o.id) AS handed_over_at,
                    enab.buyer_delivered(o.id) AS delivered_at
             FROM enab.sales_order o
             WHERE o.id=$1 AND enab.has_permission($2,'order.fulfill',o.shop_id)`,
            [id, actor],
          )
        ).rows[0];
        if (bounds) {
          const occurred = Date.parse(v.occurredAt);
          if (
            v.kind === "delivery" &&
            bounds.handed_over_at &&
            occurred < new Date(bounds.handed_over_at).getTime()
          )
            throw new BadRequestException(
              "Thời điểm giao hàng không được trước thời điểm bàn giao vận chuyển.",
            );
          if (
            v.kind === "cod_receipt" &&
            bounds.delivered_at &&
            occurred < new Date(bounds.delivered_at).getTime()
          )
            throw new BadRequestException(
              "Thời điểm thu COD không được trước thời điểm giao hàng.",
            );
        }
      }
      const result = await c.query<{ id: string }>(
        "SELECT enab.submit_manual_order_proof($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) AS id",
        [
          id,
          v.requestKey,
          v.kind,
          v.amount,
          v.reference,
          v.occurredAt,
          v.note,
          v.fileName,
          v.mimeType,
          bytes,
        ],
      );
      return { id: result.rows[0].id };
    });
  }
  reviewQueue(actor: string, raw: unknown): Promise<ManualReviewPage> {
    const p = validate(fulfilmentPage, raw);
    return this.tx(actor, async (c) => {
      if (
        !(
          await c.query(
            "SELECT enab.has_permission($1,'fulfilment.review',NULL) AS ok",
            [actor],
          )
        ).rows[0].ok
      )
        throw new ForbiddenException(
          "Tài khoản chưa được cấp quyền đối soát độc lập.",
        );
      const rows = (
        await c.query<ManualReviewPage["items"][number]>(
          `SELECT ${proofFields},o.order_no::text AS "orderNumber",s.name AS "shopName",o.status AS "orderStatus",o.total::float8 AS total FROM enab.manual_order_proof m JOIN enab.sales_order o ON o.id=m.order_id JOIN enab.shop s ON s.id=o.shop_id WHERE m.status='submitted' AND m.submitted_by<>$1 AND enab.can_review_manual_order($1,o.id) AND ($2::uuid IS NULL OR o.shop_id=$2) ORDER BY m.submitted_at,m.id LIMIT 26 OFFSET $3`,
          [actor, p.shopId ?? null, p.offset],
        )
      ).rows;
      return { items: rows.slice(0, 25), hasMore: rows.length > 25 };
    });
  }
  decide(actor: string, rawId: unknown, raw: unknown) {
    const id = validate(fulfilmentId, rawId),
      v = validate(manualProofDecision, raw);
    return this.tx(actor, async (c) => {
      if (v.decision === "approved") {
        const proof = (
          await c.query<{
            status: string;
            kind: string;
            occurred_at: Date;
            handed_over_at: Date | null;
            delivered_at: Date | null;
          }>(
            `SELECT m.status,m.kind,m.occurred_at,
                    (SELECT max(s.handed_over_at) FROM enab.shipment s WHERE s.order_id=m.order_id) AS handed_over_at,
                    enab.buyer_delivered(m.order_id) AS delivered_at
             FROM enab.manual_order_proof m
             WHERE m.id=$1 AND m.submitted_by<>$2 AND enab.can_review_manual_order($2,m.order_id)`,
            [id, actor],
          )
        ).rows[0];
        if (proof && proof.status === "submitted") {
          const occurred = new Date(proof.occurred_at).getTime();
          if (
            proof.kind === "delivery" &&
            proof.handed_over_at &&
            occurred < new Date(proof.handed_over_at).getTime()
          )
            throw new BadRequestException(
              "Thời điểm giao hàng không được trước thời điểm bàn giao vận chuyển.",
            );
          if (
            proof.kind === "cod_receipt" &&
            proof.delivered_at &&
            occurred < new Date(proof.delivered_at).getTime()
          )
            throw new BadRequestException(
              "Thời điểm thu COD không được trước thời điểm giao hàng.",
            );
        }
      }
      await c.query("SELECT enab.decide_manual_order_proof($1,$2,$3)", [
        id,
        v.decision,
        v.reason,
      ]);
      return { ok: true };
    });
  }
  file(actor: string, rawId: unknown) {
    const id = validate(fulfilmentId, rawId);
    return this.tx(actor, async (c) => {
      const r = (
        await c.query<{ body: Buffer; mime: string; name: string }>(
          `SELECT m.body,m.mime_type AS mime,m.file_name AS name FROM enab.manual_order_proof m JOIN enab.sales_order o ON o.id=m.order_id WHERE m.id=$1 AND (enab.has_permission($2,'order.fulfill',o.shop_id) OR (m.submitted_by<>$2 AND enab.can_review_manual_order($2,o.id)))`,
          [id, actor],
        )
      ).rows[0];
      if (!r)
        throw new NotFoundException("Không tìm thấy chứng từ được phép xem.");
      if (!validEvidenceContent(r.mime, r.body))
        throw new ServiceUnavailableException("Tệp chứng từ không hợp lệ.");
      return r;
    });
  }
}
export function fulfilmentController(pool: Pool) {
  const service = new FulfilmentService(pool);
  @Controller("fulfilment")
  @UseGuards(createAuthGuard(pool))
  class FulfilmentController {
    @Get("orders") list(@Req() r: AuthRequest, @Query() q: unknown) {
      return service.list(r.auth.id, q);
    }
    @Get("orders/:id") detail(@Req() r: AuthRequest, @Param("id") id: string) {
      return service.detail(r.auth.id, id);
    }
    @Post("orders/:id/transition") command(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() v: unknown,
    ) {
      return service.command(r.auth.id, id, v);
    }
    @Post("orders/:id/proofs") submit(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() v: unknown,
    ) {
      return service.submit(r.auth.id, id, v);
    }
    @Get("review") queue(@Req() r: AuthRequest, @Query() q: unknown) {
      return service.reviewQueue(r.auth.id, q);
    }
    @Post("proofs/:id/decision") decide(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() v: unknown,
    ) {
      return service.decide(r.auth.id, id, v);
    }
    @Get("proofs/:id/file") async file(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Res() res: Response,
    ) {
      const f = await service.file(r.auth.id, id);
      res.setHeader("Content-Type", f.mime);
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      const safeName =
        f.name.replace(/[\\/\r\n\u0000-\u001f\u007f]/g, "").trim() ||
        `chung-tu-${id}`;
      res.setHeader(
        "Content-Disposition",
        `attachment; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      );
      res.send(f.body);
    }
  }
  return FulfilmentController;
}
