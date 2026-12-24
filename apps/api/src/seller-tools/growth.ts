// Cuog growth workflows on actual enab tables. No demo orders, reviews, vouchers or fees.
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";
import { createHash } from "node:crypto";
import {
  sellerPeriod,
  sellerExpense,
  sellerExpenseUpdate,
  sellerPromotion,
  sellerReviewReply,
  quickReplyInput,
} from "@enab/shared/seller-tools";
import { validate } from "../account";
import { WorkspaceContext, type Client } from "../workspace/context";
import { dateOnly } from "../workspace/files";
const periodSql = (alias: string, column: string) =>
  `($2::date IS NULL OR ${alias}.${column} >= ($2::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')) AND ($3::date IS NULL OR ${alias}.${column} < ($3::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'))`;
export class SellerGrowth {
  constructor(private ctx: WorkspaceContext) {}
  expenses(actor: string, raw: unknown) {
    const q = validate(sellerPeriod, raw);
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, q.shopId, "expense.manage");
      const rows = (
        await c.query(
          "SELECT id,incurred_on,amount::text,note,seller_revision AS revision FROM enab.expense WHERE shop_id=$1 AND ($2::date IS NULL OR incurred_on>=$2) AND ($3::date IS NULL OR incurred_on<$3) ORDER BY incurred_on DESC,id LIMIT 26 OFFSET $4",
          [s.id, q.from ?? null, q.to ?? null, q.offset],
        )
      ).rows;
      return {
        items: rows
          .slice(0, 25)
          .map((r) => ({ ...r, incurredOn: dateOnly(r.incurred_on) })),
        hasMore: rows.length > 25,
      };
    });
  }
  expense(actor: string, shopId: unknown, raw: unknown, id?: unknown) {
    const d = id
      ? validate(sellerExpenseUpdate, raw)
      : validate(sellerExpense, raw);
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, shopId, "expense.manage"),
        key = id ? this.ctx.id(id) : "requestKey" in d ? d.requestKey : "";
      let r;
      if (id) {
        const old = (
          await c.query(
            "SELECT * FROM enab.expense WHERE id=$1 AND shop_id=$2 FOR UPDATE",
            [key, s.id],
          )
        ).rows[0];
        if (!old) throw new NotFoundException();
        if (old.seller_revision !== ("revision" in d ? d.revision : 0))
          throw new ConflictException("Chi phí đã đổi phiên bản.");
        r = (
          await c.query(
            "UPDATE enab.expense SET incurred_on=$2,amount=$3,note=$4,seller_revision=seller_revision+1 WHERE id=$1 RETURNING id,seller_revision AS revision",
            [key, d.incurredOn, d.amount, d.note],
          )
        ).rows[0];
      } else {
        const old = (
          await c.query("SELECT * FROM enab.expense WHERE id=$1", [key])
        ).rows[0];
        if (old) {
          if (
            old.shop_id !== s.id ||
            Number(old.amount) !== d.amount ||
            old.note !== d.note ||
            dateOnly(old.incurred_on) !== d.incurredOn
          )
            throw new ConflictException("Mã gửi đã dùng cho khoản khác.");
          return { id: old.id, revision: old.seller_revision };
        }
        r = (
          await c.query(
            "INSERT INTO enab.expense(id,shop_id,incurred_on,amount,note) VALUES($1,$2,$3,$4,$5) RETURNING id,seller_revision AS revision",
            [key, s.id, d.incurredOn, d.amount, d.note],
          )
        ).rows[0];
      }
      await this.ctx.audit(
        c,
        actor,
        "expense",
        key,
        "workspace.seller.expense",
        {
          revision: r.revision,
          note: d.note,
          amount: d.amount,
          incurredOn: d.incurredOn,
        },
        s.id,
      );
      return r;
    });
  }
  analytics(actor: string, raw: unknown) {
    const q = validate(
      sellerPeriod.safeExtend({ productId: z.uuid().optional() }),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, q.shopId, "finance.read");
      if (
        q.productId &&
        !(
          await c.query(
            "SELECT id FROM enab.product WHERE id=$1 AND shop_id=$2",
            [q.productId, s.id],
          )
        ).rowCount
      )
        throw new NotFoundException("Không tìm thấy sản phẩm của gian hàng.");
      const sales = (
        await c.query(
          `SELECT count(DISTINCT o.id)::int AS orders,coalesce(sum(i.quantity),0)::text AS units,coalesce(sum(i.line_total-i.allocated_discount),0)::text AS revenue FROM enab.sales_order o JOIN enab.order_item i ON i.order_id=o.id JOIN enab.sku k ON k.id=i.sku_id WHERE o.shop_id=$1 AND ${periodSql("o", "completed_at")} AND ($4::uuid IS NULL OR k.product_id=$4) AND o.status='completed' AND EXISTS(SELECT FROM enab.payment p WHERE p.order_id=o.id AND p.status='succeeded' AND p.amount=o.total)`,
          [s.id, q.from ?? null, q.to ?? null, q.productId ?? null],
        )
      ).rows[0];
      const refunds = (
        await c.query(
          `WITH matched AS (
             SELECT r.id,r.amount,r.case_id,c.quantity AS case_qty
             FROM enab.refund r
             JOIN enab.sales_order o ON o.id=r.order_id
             LEFT JOIN enab.return_case c ON c.id=r.case_id
             LEFT JOIN enab.order_item i ON i.id=c.item_id
             LEFT JOIN enab.sku k ON k.id=i.sku_id
             WHERE o.shop_id=$1 AND ${periodSql("r", "settled_at")} AND ($4::uuid IS NULL OR k.product_id=$4) AND r.status='succeeded'
           )
           SELECT count(DISTINCT id)::int AS refunds,
                  coalesce(sum(amount),0)::text AS refunded,
                  coalesce((SELECT sum(case_qty) FROM (SELECT DISTINCT case_id,case_qty FROM matched WHERE case_id IS NOT NULL) u),0)::text AS "returnedUnits"
           FROM matched`,
          [s.id, q.from ?? null, q.to ?? null, q.productId ?? null],
        )
      ).rows[0];
      const expense = (
        await c.query(
          "SELECT coalesce(sum(amount),0)::text AS total FROM enab.expense WHERE shop_id=$1 AND ($2::date IS NULL OR incurred_on>=$2) AND ($3::date IS NULL OR incurred_on<$3)",
          [s.id, q.from ?? null, q.to ?? null],
        )
      ).rows[0].total;
      return {
        expense,
        estimatedProfit: (
          BigInt(sales.revenue) -
          BigInt(refunds.refunded) -
          BigInt(expense)
        ).toString(),
        currency: "VND",
        serverNow: new Date().toISOString(),
        from: q.from ?? null,
        to: q.to ?? null,
        ...sales,
        ...refunds,
        hasData: sales.orders > 0 || refunds.refunds > 0,
        method:
          "Đơn hoàn tất và đối soát đủ tiền trong kỳ; hoàn theo ngày hoàn thực tế. Doanh thu hàng hóa sau mã, không gồm phí vận chuyển.",
      };
    });
  }
  async voucher(c: Client, actor: string, id: unknown, shop: string) {
    const v = (
      await c.query(
        "SELECT *,seller_revision AS revision FROM enab.voucher WHERE id=$1 AND shop_id=$2 FOR UPDATE",
        [this.ctx.id(id), shop],
      )
    ).rows[0];
    if (!v) throw new NotFoundException("Không tìm thấy ưu đãi của gian hàng.");
    return v;
  }
  promotions(actor: string, raw: unknown) {
    const q = validate(sellerPeriod, raw);
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, q.shopId, "voucher.shop");
      const rows = (
        await c.query(
          `SELECT v.id,v.code,v.title,v.percent_off AS percent,v.min_spend::text AS minimum,v.max_discount::text AS cap,v.budget_vnd::text AS budget,v.max_uses AS "maxUses",v.per_user_limit AS "perUser",v.starts_at AS "startsAt",v.ends_at AS "endsAt",v.enabled,v.published_at AS "publishedAt",v.suspended_reason AS "suspendedReason",v.seller_revision AS revision,coalesce((SELECT jsonb_agg(sku_id) FROM enab.voucher_sku WHERE voucher_id=v.id),'[]') AS skus FROM enab.voucher v WHERE v.shop_id=$1 AND ${periodSql("v", "starts_at")} ORDER BY starts_at DESC,id LIMIT 26 OFFSET $4`,
          [s.id, q.from ?? null, q.to ?? null, q.offset],
        )
      ).rows;
      return { items: rows.slice(0, 25), hasMore: rows.length > 25 };
    });
  }
  promotion(actor: string, shopId: unknown, raw: unknown, id?: unknown) {
    const d = validate(
      sellerPromotion.safeExtend({
        revision: z.number().int().positive().optional(),
      }),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, shopId, "voucher.shop", true),
        key = id ? this.ctx.id(id) : d.requestKey,
        hash = createHash("sha256")
          .update(
            JSON.stringify({
              ...d,
              revision: undefined,
              skus: [...d.skus].sort(),
            }),
          )
          .digest("hex");
      if (Date.parse(d.endsAt) <= Date.now())
        throw new BadRequestException("Ngày kết thúc phải ở tương lai.");
      const skus = (
        await c.query(
          "SELECT id FROM enab.catalog WHERE shop_id=$1 AND id=ANY($2::uuid[])",
          [s.id, d.skus],
        )
      ).rows;
      if (skus.length !== d.skus.length)
        throw new BadRequestException(
          "Chỉ chọn SKU đang được phép bán của gian hàng.",
        );
      if (id) {
        const old = await this.voucher(c, actor, key, s.id);
        if (old.published_at || old.enabled || old.revision !== d.revision)
          throw new ConflictException(
            "Chỉ sửa bản nháp đúng phiên bản, chưa công bố.",
          );
        await c.query("DELETE FROM enab.voucher_sku WHERE voucher_id=$1", [
          key,
        ]);
        await c.query(
          "UPDATE enab.voucher SET code=$2,title=$3,starts_at=$4,ends_at=$5,percent_off=$6,min_spend=$7,max_discount=$8,budget_vnd=$9,max_uses=$10,per_user_limit=$11 WHERE id=$1",
          [
            key,
            d.code,
            d.title,
            d.startsAt,
            d.endsAt,
            d.percent,
            d.minimum,
            d.cap,
            d.budget,
            d.maxUses,
            d.perUser,
          ],
        );
      } else {
        const old = (
          await c.query(
            "SELECT id,shop_id,seller_request_hash FROM enab.voucher WHERE id=$1",
            [key],
          )
        ).rows[0];
        if (old) {
          if (old.shop_id !== s.id || old.seller_request_hash !== hash)
            throw new ConflictException(
              "Mã gửi đã được sử dụng cho nội dung khác.",
            );
          return this.voucher(c, actor, key, s.id);
        }
        await c.query(
          "INSERT INTO enab.voucher(id,shop_id,code,title,starts_at,ends_at,percent_off,min_spend,max_discount,budget_vnd,max_uses,per_user_limit,enabled,seller_request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,false,$13)",
          [
            key,
            s.id,
            d.code,
            d.title,
            d.startsAt,
            d.endsAt,
            d.percent,
            d.minimum,
            d.cap,
            d.budget,
            d.maxUses,
            d.perUser,
            hash,
          ],
        );
      }
      for (const sku of d.skus)
        await c.query(
          "INSERT INTO enab.voucher_sku(voucher_id,sku_id) VALUES($1,$2)",
          [key, sku],
        );
      return this.voucher(c, actor, key, s.id);
    });
  }
  switchPromotion(actor: string, shopId: unknown, id: unknown, raw: unknown) {
    const d = validate(
      z
        .object({ revision: z.number().int().positive(), enabled: z.boolean() })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, shopId, "voucher.shop"),
        v = await this.voucher(c, actor, id, s.id);
      if (v.revision !== d.revision)
        throw new ConflictException("Ưu đãi đã thay đổi, cần tải lại.");
      if (d.enabled) {
        const chosen = (
          await c.query(
            "SELECT sku_id FROM enab.voucher_sku WHERE voucher_id=$1",
            [v.id],
          )
        ).rows;
        const valid = (
          await c.query(
            "SELECT id FROM enab.catalog WHERE shop_id=$1 AND id=ANY($2::uuid[])",
            [s.id, chosen.map((k) => k.sku_id)],
          )
        ).rows;
        if (!chosen.length || chosen.length !== valid.length)
          throw new ConflictException("Có SKU không còn được phép bán.");
        const used = (
          await c.query(
            "SELECT coalesce(sum(amount),0)::bigint AS amount,count(DISTINCT order_id)::int AS uses FROM enab.voucher_use WHERE voucher_id=$1 AND status IN('held','redeemed')",
            [v.id],
          )
        ).rows[0];
        if (
          (v.budget_vnd !== null &&
            BigInt(used.amount) >= BigInt(v.budget_vnd)) ||
          (v.max_uses !== null && Number(used.uses) >= Number(v.max_uses))
        )
          throw new ConflictException("Ưu đãi đã hết ngân sách hoặc lượt.");
      }
      await c.query("UPDATE enab.voucher SET enabled=$2 WHERE id=$1", [
        v.id,
        d.enabled,
      ]);
      return this.voucher(c, actor, v.id, s.id);
    });
  }
  reviews(actor: string, raw: unknown) {
    const q = validate(sellerPeriod, raw);
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, q.shopId, "inbox.reply");
      const rows = (
        await c.query(
          `SELECT r.item_id AS id,r.stars,r.body,r.seller_reply AS reply,r.reply_revision AS revision,r.replied_at AS "repliedAt",r.updated_at AS "updatedAt",i.item_name AS name,o.order_no::text AS "orderNumber" FROM enab.review r JOIN enab.order_item i ON i.id=r.item_id JOIN enab.sales_order o ON o.id=i.order_id WHERE i.shop_id=$1 AND r.visibility='public' AND ${periodSql("r", "updated_at")} ORDER BY r.updated_at DESC,r.item_id LIMIT 26 OFFSET $4`,
          [s.id, q.from ?? null, q.to ?? null, q.offset],
        )
      ).rows;
      return { items: rows.slice(0, 25), hasMore: rows.length > 25 };
    });
  }
  reply(actor: string, shopId: unknown, id: unknown, raw: unknown) {
    const d = validate(sellerReviewReply, raw),
      itemId = this.ctx.id(id);
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, shopId, "inbox.reply"),
        r = (
          await c.query(
            "SELECT r.* FROM enab.review r JOIN enab.order_item i ON i.id=r.item_id WHERE r.item_id=$1 AND i.shop_id=$2 AND r.visibility='public' FOR UPDATE OF r",
            [itemId, s.id],
          )
        ).rows[0];
      if (!r) throw new NotFoundException();
      if (r.reply_revision !== d.revision)
        throw new ConflictException("Phản hồi đã thay đổi.");
      await c.query(
        "UPDATE enab.review SET seller_reply=$2,reply_by=$3,replied_at=clock_timestamp(),reply_revision=reply_revision+1 WHERE item_id=$1",
        [itemId, d.body, actor],
      );
      await this.ctx.audit(
        c,
        actor,
        "review",
        itemId,
        "workspace.seller.review-reply",
        {
          before: r.seller_reply,
          after: d.body,
          revision: r.reply_revision + 1,
        },
        s.id,
      );
      return { id: itemId, revision: r.reply_revision + 1 };
    });
  }
  templates(actor: string, shopId: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, shopId, "inbox.reply");
      return { items: s.profile?.sellerQuickReplies ?? [] };
    });
  }
  template(actor: string, shopId: unknown, raw: unknown) {
    const d = validate(quickReplyInput, raw);
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, shopId, "inbox.reply", true),
        items = s.profile?.sellerQuickReplies ?? [],
        index = items.findIndex((r: { id: string }) => r.id === d.requestKey);
      if (index >= 0) {
        if (
          d.revision === undefined &&
          items[index].title === d.title &&
          items[index].body === d.body
        )
          return { items };
        if (items[index].revision !== d.revision)
          throw new ConflictException("Mẫu trả lời đã đổi.");
        items[index] = {
          id: d.requestKey,
          title: d.title,
          body: d.body,
          revision: items[index].revision + 1,
        };
      } else {
        if (items.length >= 20)
          throw new BadRequestException("Tối đa 20 mẫu mỗi gian hàng.");
        items.push({
          id: d.requestKey,
          title: d.title,
          body: d.body,
          revision: 1,
        });
      }
      await c.query(
        "UPDATE enab.shop SET profile=jsonb_set(profile,'{sellerQuickReplies}',$2::jsonb) WHERE id=$1",
        [s.id, JSON.stringify(items)],
      );
      await this.ctx.audit(
        c,
        actor,
        "shop",
        s.id,
        "workspace.seller.quick-reply",
        { templateId: d.requestKey },
        s.id,
      );
      return { items };
    });
  }
  preference(actor: string, raw?: unknown) {
    const d =
      raw === undefined
        ? null
        : validate(z.object({ simple: z.boolean() }).strict(), raw);
    return this.ctx.tx(actor, async (c) => {
      if (d)
        await c.query(
          "UPDATE enab.account SET preferences=jsonb_set(preferences,'{sellerSimple}',$2::jsonb) WHERE id=$1",
          [actor, JSON.stringify(d.simple)],
        );
      return {
        simple:
          (
            await c.query(
              "SELECT preferences->'sellerSimple' AS simple FROM enab.account WHERE id=$1",
              [actor],
            )
          ).rows[0]?.simple === true,
      };
    });
  }

  skus(actor: string, shopId: unknown) {
    return this.ctx.tx(actor, async (c) => {
      const s = await this.ctx.shop(c, actor, shopId, "voucher.shop");
      return (
        await c.query(
          "SELECT c.id,c.title,k.code,c.price::text,c.available AS stock FROM enab.catalog c JOIN enab.sku k ON k.id=c.id WHERE c.shop_id=$1 ORDER BY c.title,c.id LIMIT 200",
          [s.id],
        )
      ).rows;
    });
  }
}
