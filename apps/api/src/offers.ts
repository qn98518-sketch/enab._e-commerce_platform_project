import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { publicOffersSchema, type PublicOffers } from "@enab/shared/offers";

// Public read model only. Checkout remains the authority for user eligibility,
// stock, exact discount and concurrent voucher redemption. No browser DB grants.
// Bound both catalog and voucher payloads; never return unpublished identifiers.
export const publicOffersSql = `WITH now AS (
 SELECT statement_timestamp() AS at
), usage AS (
 SELECT u.voucher_id,
 count(DISTINCT coalesce(o.checkout_quote_id,o.id)) AS uses,
 coalesce(sum(u.amount),0) AS spent
 FROM enab.voucher_use u JOIN enab.sales_order o ON o.id=u.order_id
 WHERE u.status IN ('held','redeemed') GROUP BY u.voucher_id
), active AS (
 SELECT v.* FROM enab.voucher v CROSS JOIN now
 LEFT JOIN usage u ON u.voucher_id=v.id
 WHERE v.enabled AND v.published_at IS NOT NULL AND v.suspended_reason IS NULL
 AND v.starts_at<=now.at AND v.ends_at>now.at
 AND v.percent_off>0 AND v.percent_off<=100 AND v.max_discount>0
 AND (v.max_uses IS NULL OR coalesce(u.uses,0)<v.max_uses)
 AND (v.budget_vnd IS NULL OR coalesce(u.spent,0)<v.budget_vnd)
), catalog AS (
 SELECT c.* FROM enab.catalog c WHERE c.available>0
 AND NOT EXISTS (SELECT 1 FROM enab.shop s WHERE s.id=c.shop_id AND s.profile->>'sellerPaused'='true')
 AND EXISTS (SELECT 1 FROM active v WHERE
 (v.shop_id IS NULL OR v.shop_id=c.shop_id) AND
 (NOT EXISTS(SELECT 1 FROM enab.voucher_sku t WHERE t.voucher_id=v.id)
 OR EXISTS(SELECT 1 FROM enab.voucher_sku t WHERE t.voucher_id=v.id AND t.sku_id=c.id)))
 ORDER BY c.title,c.id LIMIT 600
), eligible AS (
 SELECT v.id,v.code,v.title,v.percent_off,v.min_spend,v.max_discount,v.starts_at,v.ends_at,
 v.per_user_limit,
 CASE WHEN EXISTS(SELECT 1 FROM enab.voucher_sku t WHERE t.voucher_id=v.id)
 THEN 'products' WHEN v.shop_id IS NOT NULL THEN 'shop' ELSE 'platform' END AS scope,
 CASE WHEN v.shop_id IS NOT NULL THEN min(c.shop_name) ELSE NULL END AS shop_name,
 jsonb_agg(coalesce(c.legacy_id,c.id::text) ORDER BY c.title,c.id) AS product_ids
 FROM active v JOIN catalog c ON (v.shop_id IS NULL OR v.shop_id=c.shop_id)
 AND (NOT EXISTS(SELECT 1 FROM enab.voucher_sku t WHERE t.voucher_id=v.id)
 OR EXISTS(SELECT 1 FROM enab.voucher_sku t WHERE t.voucher_id=v.id AND t.sku_id=c.id))
 GROUP BY v.id,v.code,v.title,v.percent_off,v.min_spend,v.max_discount,v.starts_at,v.ends_at,v.per_user_limit,v.shop_id
 ORDER BY v.ends_at,v.code LIMIT 50
)
SELECT (SELECT at FROM now) AS "serverNow",
 coalesce((SELECT jsonb_agg(jsonb_build_object(
 'code',code,'title',title,'percentOff',percent_off,'minSpend',min_spend,
 'maxDiscount',max_discount,'startsAt',starts_at,'endsAt',ends_at,
 'perUserLimit',per_user_limit,'scope',scope,'shopName',shop_name,'productIds',product_ids
 ) ORDER BY ends_at,code) FROM eligible),'[]'::jsonb) AS vouchers,
 coalesce((SELECT jsonb_agg(jsonb_build_object(
 'id',coalesce(c.legacy_id,c.id::text),'skuId',c.id,'name',c.title,
 'shopName',c.shop_name,'price',c.price,'stock',c.available,'image',c.object_key
 ) ORDER BY c.title,c.id) FROM catalog c
 WHERE EXISTS(SELECT 1 FROM eligible v WHERE v.product_ids ? coalesce(c.legacy_id,c.id::text))), '[]'::jsonb) AS products`;

function imageUrl(key: unknown): string {
  if (typeof key !== "string") throw Error("Invalid image");
  if (/^https:\/\//.test(key) || (key.startsWith("/") && !key.startsWith("//")))
    return key;
  const base = process.env.PRODUCT_IMAGE_BASE_URL;
  if (!base) throw Error("Image delivery unavailable");
  return (
    base.replace(/\/$/, "") +
    "/" +
    key.split("/").map(encodeURIComponent).join("/")
  );
}
export class OffersService {
  constructor(private readonly pool: Pool) {}
  async list(): Promise<PublicOffers> {
    let client: PoolClient | undefined;
    try {
      client = await this.pool.connect();
      await client.query("BEGIN READ ONLY");
      await client.query("SET LOCAL statement_timeout='5s'");
      const {
        rows: [row],
      } = await client.query(publicOffersSql);
      const result = publicOffersSchema.parse({
        serverNow: new Date(row.serverNow).toISOString(),
        vouchers: row.vouchers.map((v: Record<string, unknown>) => ({
          ...v,
          startsAt: new Date(v.startsAt as string).toISOString(),
          endsAt: new Date(v.endsAt as string).toISOString(),
        })),
        products: row.products.map((p: Record<string, unknown>) => ({
          ...p,
          image: imageUrl(p.image),
        })),
      });
      await client.query("COMMIT");
      return result;
    } catch {
      await client?.query("ROLLBACK").catch(() => undefined);
      throw new ServiceUnavailableException("Chưa thể tải ưu đãi. Vui lòng thử lại.");
    } finally {
      client?.release();
    }
  }
}
export function offersController(pool: Pool) {
  const service = new OffersService(pool);
  @Controller("offers")
  class OffersController {
    @Get()
    list() {
      return service.list();
    }
  }
  return OffersController;
}
