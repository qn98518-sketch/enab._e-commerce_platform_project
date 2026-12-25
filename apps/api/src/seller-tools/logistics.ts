import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  parcelInput,
  parcelProofInput,
  sellerPage,
} from "@enab/shared/seller-tools";
import { validate } from "../account";
import { WorkspaceContext, type Client } from "../workspace/context";
import { WorkspaceFiles } from "../workspace/files";
const proofFields =
  "f.id,f.order_id,f.shipment_id,f.event,f.restock,f.reference,f.note,f.occurred_at,f.status,f.applied,f.submitted_at,f.decided_at,f.decision_reason,f.file_name";
export class SellerLogistics {
  constructor(private ctx: WorkspaceContext) {}
  async owner(c: Client, actor: string, id: unknown) {
    const o = (
      await c.query(
        "SELECT id,shop_id,status FROM enab.sales_order WHERE id=$1",
        [this.ctx.id(id)],
      )
    ).rows[0];
    if (
      !o ||
      !(await this.ctx.permission(c, actor, "order.fulfill", o.shop_id))
    )
      throw new NotFoundException();
    return o;
  }
  list(actor: string, id: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const o = await this.owner(c, actor, id);
      const lines = (
        await c.query(
          "SELECT i.id,i.item_name AS name,i.sku_code_snapshot AS sku,i.quantity,coalesce((SELECT sum(quantity) FROM enab.shipment_item WHERE item_id=i.id),0)::int AS packed FROM enab.order_item i WHERE i.order_id=$1 ORDER BY i.id",
          [o.id],
        )
      ).rows;
      const parcels = (
        await c.query(
          `SELECT p.id,p.carrier,p.tracking_no AS tracking,p.status,p.handover_ref,p.handed_over_at,p.estimated_at,p.failure_reason,coalesce((SELECT jsonb_agg(jsonb_build_object('itemId',si.item_id,'quantity',si.quantity)) FROM enab.shipment_item si WHERE shipment_id=p.id),'[]') AS items FROM enab.shipment p WHERE p.order_id=$1 ORDER BY p.id`,
          [o.id],
        )
      ).rows;
      const events = (
        await c.query(
          "SELECT e.* FROM enab.shipment_event e JOIN enab.shipment p ON p.id=e.shipment_id WHERE p.order_id=$1 ORDER BY occurred_at DESC,e.id DESC LIMIT 200",
          [o.id],
        )
      ).rows;
      const proofs = (
        await c.query(
          `SELECT ${proofFields} FROM enab.manual_shipment_proof f WHERE f.order_id=$1 ORDER BY submitted_at DESC,id LIMIT 100`,
          [o.id],
        )
      ).rows;
      return {
        order: o,
        lines,
        parcels,
        events,
        proofs,
        canPack:
          o.status === "processing" && lines.some((l) => l.packed < l.quantity),
        canHandover:
          o.status === "processing" &&
          parcels.length > 0 &&
          parcels.every((p) => p.status === "packed") &&
          lines.every((l) => l.quantity === l.packed),
        pickup: {
          available: false,
          reason: "Chưa cấu hình đối tác, địa bàn và lịch lấy hàng thật.",
        },
      };
    });
  }
  pack(actor: string, id: unknown, raw: unknown) {
    const orderId = this.ctx.id(id),
      d = validate(parcelInput, raw),
      hash = createHash("sha256")
        .update(
          JSON.stringify({
            ...d,
            orderId,
            items: [...d.items].sort((a, b) =>
              a.itemId.localeCompare(b.itemId),
            ),
          }),
        )
        .digest("hex");
    return this.ctx.tx(actor, async (c) => {
      const o = await this.owner(c, actor, orderId);
      const r = (
        await c.query(
          "SELECT enab.seller_pack_parcel($1,$2,$3,$4,$5,$6) AS id",
          [
            d.requestKey,
            o.id,
            d.carrier,
            d.tracking,
            JSON.stringify(d.items),
            hash,
          ],
        )
      ).rows[0];
      await this.ctx.audit(
        c,
        actor,
        "shipment",
        r.id,
        "workspace.shipment.packed",
        { orderId: o.id, items: d.items },
        o.shop_id,
      );
      return r;
    });
  }
  submit(actor: string, id: unknown, raw: unknown) {
    const d = validate(parcelProofInput, raw);
    return this.ctx.tx(actor, async (c) => {
      const o = await this.owner(c, actor, id);
      await c.query("SELECT id FROM enab.sales_order WHERE id=$1 FOR UPDATE", [
        o.id,
      ]);
      const file = await new WorkspaceFiles(this.ctx).normalize(d.attachment);
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        "workspace-file:" + actor,
      ]);
      const hash = createHash("sha256")
        .update(
          JSON.stringify({
            ...d,
            orderId: o.id,
            attachment: {
              name: file.name,
              sha: createHash("sha256").update(file.bytes).digest("hex"),
            },
          }),
        )
        .digest("hex");
      const old = (
        await c.query(
          "SELECT id,request_hash FROM enab.manual_shipment_proof WHERE submitted_by=$1 AND request_key=$2",
          [actor, d.requestKey],
        )
      ).rows[0];
      if (old) {
        if (old.request_hash !== hash)
          throw new ConflictException("Mã gửi đã dùng cho sự kiện khác.");
        return { id: old.id };
      }
      const usage = (
        await c.query(
          "SELECT coalesce(sum(bytes),0)::text AS total FROM (SELECT octet_length(body) AS bytes FROM enab.workspace_file WHERE owner_id=$1 UNION ALL SELECT octet_length(body) FROM enab.manual_finance_proof WHERE submitted_by=$1 UNION ALL SELECT octet_length(body) FROM enab.manual_shipment_proof WHERE submitted_by=$1)q",
          [actor],
        )
      ).rows[0];
      if (Number(usage.total) + file.bytes.length > 52428800)
        throw new BadRequestException(
          "Đã đạt giới hạn lưu chứng từ 50 MB. Liên hệ hỗ trợ.",
        );
      if (
        d.shipmentId &&
        !(
          await c.query(
            "SELECT id FROM enab.shipment WHERE id=$1 AND order_id=$2",
            [d.shipmentId, o.id],
          )
        ).rowCount
      )
        throw new NotFoundException();
      if (
        (
          await c.query(
            "SELECT count(*)::int AS n FROM enab.manual_shipment_proof WHERE submitted_by=$1 AND submitted_at>clock_timestamp()-interval '24 hours'",
            [actor],
          )
        ).rows[0].n >= 30
      )
        throw new BadRequestException("Tối đa 30 chứng từ mỗi ngày.");
      const r = (
        await c.query(
          "INSERT INTO enab.manual_shipment_proof(order_id,shipment_id,submitted_by,request_key,request_hash,event,restock,reference,note,occurred_at,file_name,mime_type,body) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id",
          [
            o.id,
            d.shipmentId ?? null,
            actor,
            d.requestKey,
            hash,
            d.event,
            d.restock,
            d.reference,
            d.note,
            d.occurredAt,
            file.name,
            file.mime,
            file.bytes,
          ],
        )
      ).rows[0];
      if (d.event === "handover")
        await c.query(
          "SELECT enab.seller_apply_shipment_proof($1,'recorded',$2)",
          [r.id, d.note],
        );
      await this.ctx.audit(
        c,
        actor,
        "manual_shipment_proof",
        r.id,
        "workspace.shipment.submitted",
        { event: d.event, orderId: o.id },
        o.shop_id,
      );
      return r;
    });
  }
  review(actor: string, raw: unknown) {
    const q = validate(sellerPage, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, "fulfilment.review");
      const rows = (
        await c.query(
          `SELECT ${proofFields},o.order_no::text,s.name AS shop_name,p.tracking_no AS tracking FROM enab.manual_shipment_proof f JOIN enab.sales_order o ON o.id=f.order_id JOIN enab.shop s ON s.id=o.shop_id LEFT JOIN enab.shipment p ON p.id=f.shipment_id WHERE f.status='submitted' AND f.event<>'handover' AND f.submitted_by<>$1 AND enab.can_review_manual_order($1,o.id) ORDER BY f.submitted_at,f.id LIMIT 26 OFFSET $2`,
          [actor, q.offset],
        )
      ).rows;
      return { items: rows.slice(0, 25), hasMore: rows.length > 25 };
    });
  }
  decide(actor: string, id: unknown, raw: unknown) {
    const d = validate(
      z
        .object({
          decision: z.enum(["approved", "rejected"]),
          reason: z.string().trim().min(3).max(2000),
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      const r = (
        await c.query(
          "SELECT enab.seller_apply_shipment_proof($1,$2,$3) AS id",
          [this.ctx.id(id), d.decision, d.reason],
        )
      ).rows[0];
      const f = (
        await c.query(
          "SELECT o.shop_id,s.owner_id FROM enab.manual_shipment_proof f JOIN enab.sales_order o ON o.id=f.order_id JOIN enab.shop s ON s.id=o.shop_id WHERE f.id=$1",
          [r.id],
        )
      ).rows[0];
      await this.ctx.notify(c, f.owner_id, "parcel-decision:" + r.id, {
        kind: "seller_tools",
        target: "order",
        targetId: (
          await c.query(
            "SELECT order_id FROM enab.manual_shipment_proof WHERE id=$1",
            [r.id],
          )
        ).rows[0].order_id,
        title: "Cập nhật chứng từ giao hàng",
        body: d.reason,
      });
      return r;
    });
  }
  file(actor: string, id: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const f = (
        await c.query(
          `SELECT f.body,f.mime_type AS mime FROM enab.manual_shipment_proof f JOIN enab.sales_order o ON o.id=f.order_id WHERE f.id=$1 AND (enab.has_permission($2,'order.fulfill',o.shop_id) OR (f.submitted_by<>$2 AND enab.can_review_manual_order($2,o.id)))`,
          [this.ctx.id(id), actor],
        )
      ).rows[0];
      if (!f) throw new NotFoundException();
      return { body: f.body as Buffer, mime: f.mime as string };
    });
  }
}
