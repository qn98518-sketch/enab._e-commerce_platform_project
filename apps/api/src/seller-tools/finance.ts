import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHash, createDecipheriv, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  financeProofInput,
  financeDecision,
  settlementInput,
  payoutRequest,
  sellerPeriod,
} from "@enab/shared/seller-tools";
import { validate } from "../account";
import { WorkspaceContext, type Client } from "../workspace/context";
import { WorkspaceFiles } from "../workspace/files";
const proofFields = `id,shop_id,kind,settlement_id,order_id,source_entry_id,refund_id,destination_id,payout_id,entry_kind,amount::text,reference,note,occurred_at,file_name,status,submitted_by,submitted_at,reviewed_by,reviewed_at,decision_reason`;
export class SellerFinance {
  constructor(private ctx: WorkspaceContext) {}
  async scope(
    c: Client,
    actor: string,
    id: unknown,
    review = false,
    lock = false,
  ) {
    if (!review) return this.ctx.shop(c, actor, id, "finance.read", lock);
    await this.ctx.require(c, actor, "finance.review");
    const s = (
      await c.query(
        `SELECT id,name,owner_id FROM enab.shop s
         WHERE s.id=$1 AND s.owner_id<>$2
           AND NOT EXISTS(SELECT 1 FROM enab.shop_role sr WHERE sr.shop_id=s.id AND sr.user_id=$2 AND sr.revoked_at IS NULL AND (sr.expires_at IS NULL OR sr.expires_at>clock_timestamp()))`,
        [this.ctx.id(id), actor],
      )
    ).rows[0];
    if (!s) throw new NotFoundException();
    return s;
  }
  shops(actor: string) {
    return this.ctx.tx(actor, async (c) => {
      const review = await this.ctx.permission(c, actor, "finance.review");
      return {
        review,
        shops: (
          await c.query(
            `SELECT s.id,s.name,(s.owner_id=$1 OR enab.has_permission($1,'finance.read',s.id)) AS own
             FROM enab.shop s
             WHERE (s.status='active' AND enab.has_permission($1,'finance.read',s.id))
                OR ($2 AND s.owner_id<>$1 AND NOT EXISTS(SELECT 1 FROM enab.shop_role sr WHERE sr.shop_id=s.id AND sr.user_id=$1 AND sr.revoked_at IS NULL AND (sr.expires_at IS NULL OR sr.expires_at>clock_timestamp())))
             ORDER BY s.name,s.id LIMIT 100`,
            [actor, review],
          )
        ).rows,
      };
    });
  }
  overview(actor: string, raw: unknown) {
    const q = validate(
      sellerPeriod.safeExtend({
        review: z.enum(["1"]).optional(),
        status: z
          .enum(["", "open", "disputed", "approved", "paid"])
          .default(""),
      }),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      const s = await this.scope(c, actor, q.shopId, q.review === "1");
      const args = [s.id, q.from ?? null, q.to ?? null];
      const sums = (
        await c.query(
          `SELECT count(*)::int AS orders,coalesce(sum(subtotal),0)::text AS gross,coalesce(sum(subtotal-discount),0)::text AS merchandise,coalesce(sum(shipping),0)::text AS shipping,coalesce(sum(total),0)::text AS collected FROM enab.sales_order o WHERE shop_id=$1 AND completed_at>=coalesce($2::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh','-infinity') AND completed_at<coalesce($3::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh','infinity') AND status='completed' AND EXISTS(SELECT FROM enab.payment p WHERE p.order_id=o.id AND p.status='succeeded' AND p.amount=o.total)`,
          args,
        )
      ).rows[0];
      const paid = (
        await c.query(
          `SELECT coalesce(sum(amount),0)::text AS paid FROM enab.payout WHERE shop_id=$1 AND status='succeeded' AND paid_at>=coalesce($2::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh','-infinity') AND paid_at<coalesce($3::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh','infinity')`,
          args,
        )
      ).rows[0];
      const settlements = (
        await c.query(
          `SELECT t.*,t.net_vnd::text AS net_vnd FROM enab.settlement_total t WHERE shop_id=$1 AND ($2::date IS NULL OR starts_on>=$2) AND ($3::date IS NULL OR starts_on<$3) AND ($5='' OR status=$5) ORDER BY starts_on DESC,id LIMIT 26 OFFSET $4`,
          [...args, q.offset, q.status],
        )
      ).rows;
      const payouts = (
        await c.query(
          `SELECT p.id,p.settlement_id,p.destination_id,p.amount::text,p.status,p.external_ref,p.provider,p.paid_at,p.failure_code,p.updated_at,d.masked_label FROM enab.payout p JOIN enab.payout_account d ON d.id=p.destination_id WHERE p.shop_id=$1 AND p.settlement_id=ANY($2::uuid[]) ORDER BY p.updated_at DESC,p.id`,
          [s.id, settlements.slice(0, 25).map((r) => r.id)],
        )
      ).rows;
      const proofs = (
        await c.query(
          `SELECT ${proofFields} FROM enab.manual_finance_proof WHERE shop_id=$1 ORDER BY submitted_at DESC,id LIMIT 26 OFFSET $2`,
          [s.id, q.offset],
        )
      ).rows;
      const destinations = (
        await c.query(
          "SELECT id,masked_label,verified_at,created_at FROM enab.payout_account WHERE shop_id=$1 ORDER BY created_at DESC,id LIMIT 25",
          [s.id],
        )
      ).rows;
      const expected = (
        await c.query(
          "SELECT coalesce(sum(net_vnd),0)::text AS total FROM enab.settlement_total WHERE shop_id=$1 AND status='approved' AND ($2::date IS NULL OR starts_on>=$2) AND ($3::date IS NULL OR starts_on<$3)",
          args,
        )
      ).rows[0].total;
      return {
        expected,
        shop: {id:s.id,name:s.name},
        currency: "VND",
        serverNow: new Date().toISOString(),
        ...sums,
        ...paid,
        settlements: settlements.slice(0, 25),
        payouts,
        proofs: proofs.slice(0, 25),
        destinations,
        hasMore: settlements.length > 25 || proofs.length > 25,
        method:
          "Doanh thu hàng hóa từ đơn hoàn tất đã đối soát đủ tiền; phí vận chuyển tách riêng. Dự kiến chi theo sổ đã duyệt; không tự áp phí hay tự chuyển tiền.",
      };
    });
  }
  options(actor: string, raw: unknown) {
    const q = validate(
      sellerPeriod.safeExtend({
        q: z
          .string()
          .trim()
          .max(40)
          .regex(/^(EN-)?[0-9]*$/i)
          .default(""),
      }),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      const s = await this.scope(c, actor, q.shopId),
        args = [s.id, q.q.replace(/^EN-/i, ""), q.offset];
      const orders = (
        await c.query(
          "SELECT id,order_no::text,status,(subtotal-discount)::text AS merchandise FROM enab.sales_order WHERE shop_id=$1 AND ($2='' OR order_no::text LIKE '%'||$2||'%') ORDER BY created_at DESC,id LIMIT 51 OFFSET $3",
          args,
        )
      ).rows;
      const entries = (
        await c.query(
          "SELECT l.id,l.order_id,o.order_no::text,l.kind,l.amount::text FROM enab.ledger_entry l JOIN enab.sales_order o ON o.id=l.order_id WHERE l.shop_id=$1 AND ($2='' OR o.order_no::text LIKE '%'||$2||'%') ORDER BY l.occurred_at DESC,l.id LIMIT 51 OFFSET $3",
          args,
        )
      ).rows;
      const refunds = (
        await c.query(
          "SELECT r.id,r.order_id,o.order_no::text,r.amount::text,r.external_ref FROM enab.refund r JOIN enab.sales_order o ON o.id=r.order_id WHERE o.shop_id=$1 AND r.status='succeeded' AND ($2='' OR o.order_no::text LIKE '%'||$2||'%') ORDER BY r.settled_at DESC,r.id LIMIT 51 OFFSET $3",
          args,
        )
      ).rows;
      return {
        orders: orders.slice(0, 50),
        entries: entries.slice(0, 50),
        refunds: refunds.slice(0, 50),
        hasMore:
          orders.length > 50 || entries.length > 50 || refunds.length > 50,
      };
    });
  }
  detail(actor: string, id: unknown, raw: unknown) {
    const q = validate(
      sellerPeriod.safeExtend({ review: z.enum(["1"]).optional() }),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      const s = await this.scope(c, actor, q.shopId, q.review === "1"),
        period = (
          await c.query(
            "SELECT *,net_vnd::text FROM enab.settlement_total WHERE id=$1 AND shop_id=$2",
            [this.ctx.id(id), s.id],
          )
        ).rows[0];
      if (!period) throw new NotFoundException();
      const entries = (
        await c.query(
          `SELECT l.id,l.order_id,o.order_no::text,l.kind,l.amount::text,l.source_key,l.reason,l.occurred_at FROM enab.ledger_entry l JOIN enab.sales_order o ON o.id=l.order_id WHERE l.settlement_id=$1 ORDER BY l.occurred_at,l.id LIMIT 51 OFFSET $2`,
          [period.id, q.offset],
        )
      ).rows;
      const orders = (
        await c.query(
          `SELECT o.id,o.order_no::text,o.status,o.subtotal::text,o.discount::text,o.shipping::text,o.total::text,o.completed_at,(o.subtotal-o.discount)::text AS merchandise,coalesce((SELECT jsonb_agg(jsonb_build_object('sku',sku_code_snapshot,'name',item_name,'quantity',quantity,'price',unit_price::text)) FROM enab.order_item WHERE order_id=o.id),'[]') AS items FROM enab.sales_order o WHERE shop_id=$1 AND status='completed' AND (completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date>=$2 AND (completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date<$3 ORDER BY completed_at,id LIMIT 51 OFFSET $4`,
          [s.id, period.starts_on, period.ends_on, q.offset],
        )
      ).rows;
      return {
        period,
        entries: entries.slice(0, 50),
        orders: orders.slice(0, 50),
        hasMore: entries.length > 50 || orders.length > 50,
      };
    });
  }
  open(actor: string, shop: unknown, raw: unknown) {
    const d = validate(settlementInput, raw);
    return this.ctx.tx(actor, async (c) => {
      const s = await this.scope(c, actor, shop, false, true);
      const r = (
        await c.query("SELECT enab.seller_open_settlement($1,$2,$3,$4) AS id", [
          d.requestKey,
          s.id,
          d.from,
          d.to,
        ])
      ).rows[0];
      await this.ctx.audit(
        c,
        actor,
        "settlement",
        r.id,
        "workspace.finance.open",
        { from: d.from, to: d.to },
        s.id,
      );
      return r;
    });
  }
  payout(actor: string, shop: unknown, raw: unknown) {
    const d = validate(payoutRequest, raw);
    return this.ctx.tx(actor, async (c) => {
      const s = await this.scope(c, actor, shop, false, true);
      if (
        !(
          await c.query(
            "SELECT id FROM enab.settlement WHERE id=$1 AND shop_id=$2",
            [d.settlementId, s.id],
          )
        ).rowCount
      )
        throw new NotFoundException();
      const r = (
        await c.query("SELECT enab.seller_request_payout($1,$2,$3) AS id", [
          d.requestKey,
          d.settlementId,
          d.destinationId,
        ])
      ).rows[0];
      await this.ctx.audit(
        c,
        actor,
        "payout",
        r.id,
        "workspace.finance.payout-requested",
        { settlementId: d.settlementId },
        s.id,
      );
      return {
        ...r,
        message: "Chỉ tạo bản ghi chờ đối soát, không chuyển tiền.",
      };
    });
  }
  submit(actor: string, shop: unknown, raw: unknown) {
    const d = validate(financeProofInput, raw);
    return this.ctx.tx(actor, async (c) => {
      const s = await this.scope(c, actor, shop, false, true);
      if (s.owner_id !== actor) throw new ForbiddenException();
      const normalized = await new WorkspaceFiles(this.ctx).normalize(
        d.attachment,
      );
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        "workspace-file:" + actor,
      ]);
      const hash = createHash("sha256")
        .update(
          JSON.stringify({
            ...d,
            attachment: {
              name: normalized.name,
              sha: createHash("sha256").update(normalized.bytes).digest("hex"),
            },
          }),
        )
        .digest("hex");
      const old = (
        await c.query(
          "SELECT id,shop_id,request_hash FROM enab.manual_finance_proof WHERE submitted_by=$1 AND request_key=$2",
          [actor, d.requestKey],
        )
      ).rows[0];
      if (old) {
        if (old.shop_id !== s.id || old.request_hash !== hash)
          throw new ConflictException("Mã gửi đã được dùng cho chứng từ khác.");
        return { id: old.id };
      }
      const usage = (
        await c.query(
          "SELECT coalesce(sum(bytes),0)::text AS total FROM (SELECT octet_length(body) AS bytes FROM enab.workspace_file WHERE owner_id=$1 UNION ALL SELECT octet_length(body) FROM enab.manual_finance_proof WHERE submitted_by=$1 UNION ALL SELECT octet_length(body) FROM enab.manual_shipment_proof WHERE submitted_by=$1)q",
          [actor],
        )
      ).rows[0];
      if (Number(usage.total) + normalized.bytes.length > 52428800)
        throw new BadRequestException(
          "Đã đạt giới hạn lưu chứng từ 50 MB. Liên hệ hỗ trợ.",
        );
      for (const [id, table] of [
        [d.settlementId, "settlement"],
        [d.orderId, "sales_order"],
        [d.sourceEntryId, "ledger_entry"],
        [d.destinationId, "payout_account"],
        [d.payoutId, "payout"],
      ] as const) {
        if (
          id &&
          !(
            await c.query(
              `SELECT id FROM enab.${table} WHERE id=$1 AND shop_id=$2`,
              [id, s.id],
            )
          ).rowCount
        )
          throw new NotFoundException("Liên kết không thuộc gian hàng.");
      }
      if (
        d.refundId &&
        !(
          await c.query(
            "SELECT r.id FROM enab.refund r JOIN enab.sales_order o ON o.id=r.order_id WHERE r.id=$1 AND o.shop_id=$2 AND o.id=$3",
            [d.refundId, s.id, d.orderId],
          )
        ).rowCount
      )
        throw new NotFoundException();
      if (
        (
          await c.query(
            "SELECT count(*)::int AS n FROM enab.manual_finance_proof WHERE submitted_by=$1 AND submitted_at>clock_timestamp()-interval '24 hours'",
            [actor],
          )
        ).rows[0].n >= 30
      )
        throw new BadRequestException("Tối đa 30 chứng từ mỗi ngày.");
      const r = (
        await c.query(
          `INSERT INTO enab.manual_finance_proof(shop_id,submitted_by,request_key,request_hash,kind,settlement_id,order_id,source_entry_id,refund_id,destination_id,payout_id,entry_kind,amount,reference,note,occurred_at,file_name,mime_type,body) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING id`,
          [
            s.id,
            actor,
            d.requestKey,
            hash,
            d.kind,
            d.settlementId ?? null,
            d.orderId ?? null,
            d.sourceEntryId ?? null,
            d.refundId ?? null,
            d.destinationId ?? null,
            d.payoutId ?? null,
            d.entryKind ?? null,
            d.amount,
            d.reference,
            d.note,
            d.occurredAt,
            normalized.name,
            normalized.mime,
            normalized.bytes,
          ],
        )
      ).rows[0];
      await this.ctx.audit(
        c,
        actor,
        "manual_finance_proof",
        r.id,
        "workspace.finance.submitted",
        { kind: d.kind, reference: d.reference },
        s.id,
      );
      return r;
    });
  }
  decide(actor: string, id: unknown, raw: unknown) {
    const d = validate(financeDecision, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, "finance.review");
      const f = (
        await c.query(
          "SELECT * FROM enab.manual_finance_proof WHERE id=$1 FOR UPDATE",
          [this.ctx.id(id)],
        )
      ).rows[0];
      if (!f) throw new NotFoundException();
      const shop = (
        await c.query<{ owner_id: string }>(
          "SELECT owner_id FROM enab.shop WHERE id=$1",
          [f.shop_id],
        )
      ).rows[0];
      const activeRole = (
        await c.query(
          "SELECT 1 FROM enab.shop_role WHERE shop_id=$1 AND user_id=$2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp()) LIMIT 1",
          [f.shop_id, actor],
        )
      ).rowCount;
      if (f.submitted_by === actor || shop?.owner_id === actor || activeRole)
        throw new ForbiddenException(
          "Cần người đối soát tài chính độc lập với gian hàng.",
        );
      if (f.status !== "submitted") {
        if (
          f.status === d.decision &&
          f.reviewed_by === actor &&
          f.decision_reason === d.reason
        )
          return { id: f.id };
        throw new ConflictException("Chứng từ đã được quyết định.");
      }
      let expected: string | null = null;
      if (d.decision === "approved" && f.kind === "destination") {
        const row = (
            await c.query(
              "SELECT recipient_ref FROM enab.payout_account WHERE id=$1 AND shop_id=$2",
              [f.destination_id, f.shop_id],
            )
          ).rows[0],
          key = Buffer.from(process.env.PAYOUT_DATA_KEY ?? "", "base64");
        if (key.length !== 32)
          throw new ServiceUnavailableException(
            "Chưa cấu hình đối chiếu tài khoản.",
          );
        if (!d.observedAccount || !row?.recipient_ref?.startsWith("enc:v1:"))
          throw new BadRequestException(
            "Nhập số tài khoản đã đối chiếu từ chứng từ.",
          );
        try {
          const b = Buffer.from(row.recipient_ref.slice(7), "base64"),
            decipher = createDecipheriv("aes-256-gcm", key, b.subarray(0, 12));
          decipher.setAuthTag(b.subarray(12, 28));
          const plain = Buffer.concat([
              decipher.update(b.subarray(28)),
              decipher.final(),
            ]),
            observed = Buffer.from(d.observedAccount);
          if (
            plain.length !== observed.length ||
            !timingSafeEqual(plain, observed)
          )
            throw Error();
          expected = row.recipient_ref;
        } catch {
          throw new BadRequestException("Thông tin đối chiếu không khớp.");
        }
      }
      const r = (
        await c.query("SELECT enab.seller_decide_finance($1,$2,$3,$4) AS id", [
          f.id,
          d.decision,
          d.reason,
          expected,
        ])
      ).rows[0];
      const owner = (
        await c.query("SELECT owner_id FROM enab.shop WHERE id=$1", [f.shop_id])
      ).rows[0];
      await this.ctx.notify(c, owner.owner_id, "finance-decision:" + f.id, {
        kind: "seller_tools",
        target: "finance",
        targetId: f.shop_id,
        title: "Kết quả đối soát tài chính",
        body: d.reason,
      });
      return r;
    });
  }
  file(actor: string, id: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const f = (
        await c.query(
          "SELECT shop_id,submitted_by,body,mime_type AS mime FROM enab.manual_finance_proof WHERE id=$1",
          [this.ctx.id(id)],
        )
      ).rows[0];
      if (!f) throw new NotFoundException();
      const canReadShop = await this.ctx.permission(
        c,
        actor,
        "finance.read",
        f.shop_id,
      );
      if (!canReadShop) {
        const canReview = await this.ctx.permission(c, actor, "finance.review");
        const conflict =
          f.submitted_by === actor ||
          Boolean(
            (
              await c.query(
                `SELECT 1 FROM enab.shop WHERE id=$1 AND owner_id=$2
                 UNION ALL
                 SELECT 1 FROM enab.shop_role WHERE shop_id=$1 AND user_id=$2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp())
                 LIMIT 1`,
                [f.shop_id, actor],
              )
            ).rowCount,
          );
        if (!canReview || conflict) throw new NotFoundException();
      }
      return { body: f.body as Buffer, mime: f.mime as string };
    });
  }
}
