import { ForbiddenException } from "@nestjs/common";
import { z } from "zod";
import { validate } from "../account";
import { WorkspaceContext } from "../workspace/context";

const request = z
  .object({
    shopId: z.uuid(),
    from: z.iso.date(),
    to: z.iso.date(),
    channel: z.enum(["all", "market", "business"]),
  })
  .refine(
    (q) =>
      q.from <= q.to && Date.parse(q.to) - Date.parse(q.from) < 93 * 86400000,
    "Chọn tối đa 93 ngày.",
  );
export function dashboard(ctx: WorkspaceContext, actor: string, raw: unknown) {
  const q = validate(request, raw);
  return ctx.tx(actor, async (c) => {
    const shop = await ctx.shop(c, actor, q.shopId);
    const { id } = shop;
    const allowed = (code: string) => ctx.permission(c, actor, code, id);
    const finance = await allowed("finance.read"),
      orders = await allowed("order.fulfill"),
      inbox = await allowed("inbox.reply"),
      listing = await allowed("listing.submit");
    const grant =
      listing &&
      (
        await c.query(
          `SELECT g.status FROM enab.b2b_grant g JOIN enab.b2b_policy p ON p.id=g.policy_id
 WHERE g.shop_id=$1 AND g.status IN ('active','pilot') AND g.expires_at>now() AND p.status='active' ORDER BY g.created_at DESC LIMIT 1`,
          [id],
        )
      ).rows[0];
    const assessment = listing
      ? (
          await c.query(
            `SELECT status, gates->'performance'->>'result' AS performance,gates->'identity'->>'result' AS identity,gates->'capacity'->>'result' AS capacity,gates->'commitment'->>'result' AS commitment FROM enab.b2b_assessment WHERE shop_id=$1 ORDER BY created_at DESC,id LIMIT 1`,
            [id],
          )
        ).rows[0]
      : null;
    if (q.channel === "business" && !grant)
      throw new ForbiddenException("Gian hàng chưa có quyền B2B.");
    const market = q.channel !== "business",
      business = !!grant && q.channel !== "market";
    const inventory = (
      await c.query(
        `SELECT k.id,k.product_id AS "productId",k.code,k.capacity,k.stock,c.available,c.title
 FROM enab.catalog c JOIN enab.sku k ON k.id=c.id WHERE c.shop_id=$1 ORDER BY c.available,c.title,k.id`,
        [id],
      )
    ).rows;
    const tasks = (
      await c.query(
        `SELECT
 (SELECT count(*)::int FROM enab.product p JOIN LATERAL(SELECT status FROM enab.listing WHERE product_id=p.id ORDER BY version DESC LIMIT 1) l ON true WHERE p.shop_id=$1 AND l.status IN('draft','needs_info','rejected')) AS drafts,
 (SELECT count(*)::int FROM enab.claim WHERE shop_id=$1 AND status='needs_info' AND $2::uuid=$3::uuid) AS claims`,
        [id, actor, shop.owner_id],
      )
    ).rows[0];
    if (shop.owner_id !== actor) delete tasks.claims;
    if (!(await allowed("catalog.edit"))) delete tasks.drafts;
    if (orders)
      Object.assign(
        tasks,
        (
          await c.query(
            `SELECT count(*) FILTER(WHERE status='pending')::int AS pending,
 count(*) FILTER(WHERE status IN ('confirmed','processing'))::int AS packing,
 count(*) FILTER(WHERE coalesce(handover_by,confirm_by)<now())::int AS overdue
 FROM enab.sales_order WHERE shop_id=$1 AND status IN('pending','confirmed','processing')`,
            [id],
          )
        ).rows[0],
      );
    if (inbox)
      Object.assign(
        tasks,
        (
          await c.query(
            `SELECT count(*)::int AS reviews,round(avg(r.stars),1) AS rating,
 (SELECT count(*)::int FROM enab.conversation v WHERE v.shop_id=$1 AND v.buyer_id<>$2 AND EXISTS(SELECT FROM enab.message m WHERE m.conversation_id=v.id AND m.sender_id=v.buyer_id AND m.sequence>v.shop_read_sequence)) AS unread
 FROM enab.review r JOIN enab.order_item i ON i.id=r.item_id WHERE i.shop_id=$1 AND r.visibility='public' AND r.updated_at>=now()-interval '90 days'`,
            [id, actor],
          )
        ).rows[0],
      );
    const args = [id, q.from, q.to, market, business];
    const period = (column: string) =>
      `${column}>=($2::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AND ${column}<(($3::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')`;
    // B2B orders have no completion timestamp. Attribute completed contracts to their creation day.
    const daily = finance
      ? (
          await c.query(
            `WITH sales AS (
 SELECT (o.completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,i.line_total-i.allocated_discount AS amount
 FROM enab.sales_order o JOIN enab.order_item i ON i.order_id=o.id WHERE $4 AND o.shop_id=$1 AND o.status='completed' AND ${period("o.completed_at")}
 AND EXISTS(SELECT FROM enab.payment p WHERE p.order_id=o.id AND p.status='succeeded' AND p.amount=o.total)
 UNION ALL SELECT (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,total FROM enab.b2b_order WHERE $5 AND shop_id=$1 AND status='completed' AND ${period("created_at")})
 SELECT to_char($2::date+n,'YYYY-MM-DD') AS day,coalesce(sum(amount),0)::text AS amount
 FROM generate_series(0,$3::date-$2::date) n LEFT JOIN sales ON day=$2::date+n GROUP BY n ORDER BY n`,
            args,
          )
        ).rows
      : null;
    const settled =
      finance && market
        ? (
            await c.query(
              "SELECT coalesce(sum(net_vnd),0)::text AS value FROM enab.settlement_total WHERE shop_id=$1 AND status IN ('approved','paid') AND starts_on BETWEEN $2::date AND $3::date",
              args.slice(0, 3),
            )
          ).rows[0].value
        : null;
    const recent = orders
      ? (
          await c.query(
            `SELECT o.id, 'EN-'||o.order_no AS number, o.recipient->>'name' AS customer,o.total::text AS amount,o.status,o.created_at,false AS business FROM enab.sales_order o WHERE $4 AND o.shop_id=$1 AND ${period("o.created_at")}
 UNION ALL SELECT o.id,'B2B-'||left(o.id::text,8),a.display_name,o.total::text,o.status,o.created_at,true FROM enab.b2b_order o LEFT JOIN enab.account a ON a.id=o.buyer_id WHERE $5 AND o.shop_id=$1 AND ${period("o.created_at")}
 ORDER BY created_at DESC,id LIMIT 5`,
            args,
          )
        ).rows
      : null;
    return {
      inventory,
      tasks,
      assessment: assessment ?? null,
      grant: grant?.status ?? null,
      listing,
      daily,
      settled,
      recent,
    };
  });
}
