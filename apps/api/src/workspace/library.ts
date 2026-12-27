// Adapted from vu-lam BuyerLibrary/Personalization; real enab rows and verified actor only.
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { WorkspaceContext } from "./context";
export class LibraryService {
  constructor(private ctx: WorkspaceContext) {}
  list(actor: string, kind: "favorite" | "viewed") {
    return this.ctx.tx(
      actor,
      async (c) =>
        (
          await c.query(
            `SELECT coalesce(k.legacy_id,k.id::text) AS product_id,k.id AS sku_id,m.marked_at AS viewed_at,(v.id IS NOT NULL) AS available,coalesce(v.title,'Sản phẩm không còn hiển thị') AS name FROM enab.product_mark m JOIN enab.sku k ON k.id=m.sku_id LEFT JOIN enab.catalog v ON v.id=k.id WHERE m.user_id=$1 AND m.kind=$2 ORDER BY m.marked_at DESC,k.id LIMIT 100`,
            [actor, kind],
          )
        ).rows,
    );
  }
  mark(actor: string, raw: string, kind: "favorite" | "viewed", on: boolean) {
    const id = this.ctx.id(raw);
    return this.ctx.tx(actor, async (c) => {
      if (on) {
        if (
          !(await c.query("SELECT id FROM enab.catalog WHERE id=$1", [id]))
            .rowCount
        )
          throw new NotFoundException("Sản phẩm không còn công khai.");
        await c.query(
          "INSERT INTO enab.product_mark(user_id,sku_id,kind) VALUES($1,$2,$3) ON CONFLICT(user_id,sku_id,kind) DO UPDATE SET marked_at=clock_timestamp()",
          [actor, id, kind],
        );
        if (kind === "viewed")
          await c.query(
            "DELETE FROM enab.product_mark WHERE user_id=$1 AND kind='viewed' AND sku_id IN(SELECT sku_id FROM enab.product_mark WHERE user_id=$1 AND kind='viewed' ORDER BY marked_at DESC,sku_id OFFSET 100)",
            [actor],
          );
      } else
        await c.query(
          "DELETE FROM enab.product_mark WHERE user_id=$1 AND sku_id=$2 AND kind=$3",
          [actor, id, kind],
        );
      return { ok: true };
    });
  }
  clear(actor: string) {
    return this.ctx.tx(actor, async (c) => {
      await c.query(
        "DELETE FROM enab.product_mark WHERE user_id=$1 AND kind='viewed'",
        [actor],
      );
      return { ok: true };
    });
  }
  follows(actor: string) {
    return this.ctx.tx(
      actor,
      async (c) =>
        (
          await c.query(
            "SELECT s.id,s.name,s.status,(SELECT count(*)::int FROM enab.shop_follow f2 WHERE f2.shop_id=s.id) AS followers FROM enab.shop_follow f JOIN enab.shop s ON s.id=f.shop_id WHERE f.user_id=$1 ORDER BY s.name,s.id LIMIT 100",
            [actor],
          )
        ).rows,
    );
  }
  follow(actor: string, raw: string, on: boolean) {
    const id = this.ctx.id(raw);
    return this.ctx.tx(actor, async (c) => {
      if (on) {
        if (
          !(
            await c.query(
              `SELECT s.id FROM enab.shop s
               JOIN enab.application a ON a.id=s.application_id
               JOIN enab.account u ON u.id=s.owner_id
               WHERE s.id=$1 AND s.status='active' AND s.published_at<=clock_timestamp()
                 AND a.status='approved' AND u.status='active' AND u.closed_at IS NULL
                 AND (a.subject_type='individual' OR (a.authority_until>=current_date AND a.details->>'scope'='sell'))`,
              [id],
            )
          ).rowCount
        )
          throw new NotFoundException("Gian hàng không còn công khai.");
        await c.query(
          "INSERT INTO enab.shop_follow(user_id,shop_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [actor, id],
        );
      } else
        await c.query(
          "DELETE FROM enab.shop_follow WHERE user_id=$1 AND shop_id=$2",
          [actor, id],
        );
      return {
        ok: true,
        followers: (
          await c.query(
            "SELECT count(*)::int AS n FROM enab.shop_follow WHERE shop_id=$1",
            [id],
          )
        ).rows[0].n,
      };
    });
  }
  saveVoucher(actor: string, raw: string) {
    const id = this.ctx.id(raw);
    return this.ctx.tx(actor, async (c) => {
      const result = await c.query(
        `INSERT INTO enab.wallet(user_id,voucher_id)
         SELECT $1,v.id FROM enab.voucher v
         WHERE v.id=$2 AND v.published_at IS NOT NULL AND v.enabled
         AND v.suspended_reason IS NULL AND v.starts_at<=now() AND now()<v.ends_at
         AND (v.shop_id IS NULL OR EXISTS(SELECT FROM enab.catalog k WHERE k.shop_id=v.shop_id))
         ON CONFLICT (user_id,voucher_id) DO UPDATE SET saved_at=now()`,
        [actor, id],
      );
      if (!result.rowCount) throw new NotFoundException("Mã không còn khả dụng.");
      return { ok: true };
    });
  }
  wallet(actor: string) {
    return this.ctx.tx(
      actor,
      async (c) =>
        (
          await c.query(
            `SELECT v.id,v.code,w.voucher_id IS NOT NULL AS saved,v.percent_off AS percent,v.min_spend::text AS minimum,v.max_discount::text AS cap,v.starts_at,v.ends_at,
 CASE WHEN coalesce(u.uses,0)>=v.per_user_limit THEN 'used' WHEN clock_timestamp()>=v.ends_at THEN 'expired' WHEN clock_timestamp()<v.starts_at THEN 'upcoming' WHEN NOT v.enabled OR v.suspended_reason IS NOT NULL THEN 'paused' ELSE 'available' END AS status,u.order_id
 FROM enab.voucher v LEFT JOIN LATERAL(SELECT count(DISTINCT coalesce(o.checkout_quote_id,o.id))::int AS uses,min(o.id::text) AS order_id FROM enab.voucher_use x JOIN enab.sales_order o ON o.id=x.order_id WHERE x.voucher_id=v.id AND x.buyer_id=$1 AND x.status IN('held','redeemed'))u ON true
 LEFT JOIN enab.wallet w ON w.user_id=$1 AND w.voucher_id=v.id
 WHERE (w.voucher_id IS NOT NULL OR u.uses>0 OR (v.published_at IS NOT NULL AND (v.shop_id IS NULL OR EXISTS(SELECT FROM enab.catalog k WHERE k.shop_id=v.shop_id)))) ORDER BY saved DESC,v.ends_at DESC,v.id LIMIT 100`,
            [actor],
          )
        ).rows,
    );
  }
}
