import { ServiceUnavailableException } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { businessNeedsSchema } from "@enab/shared/workspace";
// Only the approved listing is joined. Never select pending_profile, evidence or draft_data as a whole.
export const catalogQuery = (made = false) => sql`
 SELECT c.*,g.name AS category_name,sh.description AS shop_bio,k.code AS sku_code,
   l.attributes AS approved_attributes,g.rules->'attributes' AS attribute_definitions,l.origin AS approved_origin,l.draft_data->'businessNeeds' AS business_needs,
   (sh.profile->>'sellerPaused'='true') AS seller_paused,sh.logo_key AS shop_logo,sh.profile->>'shippingPolicy' AS shipping_policy,sh.profile->>'returnPolicy' AS return_policy,
   (sh.profile->>'is_sample'='true') AS is_sample,
   coalesce((SELECT jsonb_agg(jsonb_build_object('key',im.object_key,'alt',im.alt) ORDER BY im.position) FROM
    (SELECT object_key,alt,position FROM enab.listing_image WHERE listing_id=l.id AND position>0 ORDER BY position LIMIT 11) im),'[]'::jsonb) AS approved_images,
   coalesce((SELECT jsonb_agg(jsonb_build_object('id',v.id,'shopId',v.shop_id,'skuId',v.sku_id,'kind',v.kind,'summary',vc.public_summary,'validFrom',vc.valid_from,'validUntil',vc.valid_until)) FROM enab.visible_claim v JOIN enab.claim vc ON vc.id=v.id WHERE v.shop_id=c.shop_id AND (v.sku_id IS NULL OR v.sku_id=c.id)),'[]'::jsonb) AS claims,
   coalesce(r.rating,0) AS rating,coalesce(r.review_count,0) AS review_count,coalesce(s.sold,0) AS sold
 FROM enab.catalog c JOIN enab.category g ON g.id=c.category_id JOIN enab.shop sh ON sh.id=c.shop_id
 JOIN enab.sku k ON k.id=c.id JOIN enab.listing l ON l.product_id=c.product_id AND l.status='approved'
 LEFT JOIN LATERAL (
  SELECT avg(v.stars)::float8 AS rating,count(*)::int AS review_count FROM enab.review v
  JOIN enab.order_item i ON i.id=v.item_id JOIN enab.sales_order o ON o.id=i.order_id
  WHERE i.sku_id=c.id AND v.visibility='public' AND o.status IN('delivered','completed')
 ) r ON true
 LEFT JOIN LATERAL (
  SELECT sum(i.quantity) AS sold FROM enab.order_item i JOIN enab.sales_order o ON o.id=i.order_id
  WHERE i.sku_id=c.id AND o.status IN('delivered','completed')
 ) s ON true
 WHERE (NOT ${made} OR c.made) ORDER BY c.id`;
export function catalogMedia(key: unknown, base?: string) {
  if (typeof key !== "string" || !key) return "";
  if (/^https:\/\//.test(key) || /^\/(?!\/)/.test(key)) return key;
  if (/^image:[0-9a-f-]{36}$/i.test(key))
    return "/api/backend/workspace/media/" + key.slice(6);
  if (/^[a-z][a-z0-9+.-]*:/i.test(key)) return "";
  return base && /^https:\/\//.test(base)
    ? base.replace(/\/$/, "") +
        "/" +
        key.split("/").map(encodeURIComponent).join("/")
    : "";
}
const text = (v: unknown, max = 2000) =>
  typeof v === "string" ? v.slice(0, max) : undefined;
export function catalogProduct(r: Record<string, unknown>, base?: string) {
  const price = Number(r.price),
    stock = Number(r.available),
    sold = Number(r.sold),
    reviewCount = Number(r.review_count ?? 0);
  if (
    ![price, stock, sold, reviewCount].every(Number.isSafeInteger) ||
    [price, stock, sold, reviewCount].some((n) => n < 0)
  )
    throw new ServiceUnavailableException(
      "Catalog value exceeds supported range",
    );
  const image = catalogMedia(r.object_key, base);
  if (!image)
    throw new ServiceUnavailableException(
      "Product image delivery is not configured",
    );
  const alt = String(r.alt ?? r.title),
    images = [{ src: image, alt }];
  if (Array.isArray(r.approved_images))
    for (const row of r.approved_images) {
      const src = catalogMedia(row?.key, base);
      if (src && !images.some((i) => i.src === src))
        images.push({ src, alt: text(row?.alt, 500) || String(r.title) });
      if (images.length === 12) break;
    }
  const specifications: Record<string, string> = {};
  const allowed = new Map<string, string>(
    [
      "material",
      "dimensions",
      "size",
      "weight",
      "color",
      "colors",
      "brand",
      "pattern",
      "length",
      "width",
      "height",
      "warranty",
      "capacity",
      "finish",
      "model",
    ].map((key) => [key, key]),
  );
  if (Array.isArray(r.attribute_definitions))
    for (const row of r.attribute_definitions) {
      if (row && typeof row.key === "string")
        allowed.set(
          row.key,
          typeof row.label === "string" && row.label.trim()
            ? row.label.slice(0, 80)
            : row.key.slice(0, 80),
        );
    }
  const internal = new Set([
    "__proto__",
    "constructor",
    "prototype",
    "exchange_rate",
    "import_key",
    "is_sample",
    "rate_date",
    "rate_source",
    "source_currency",
    "source_price",
    "source_shop",
    "source_url",
  ]);
  const attributes = (
    r.approved_attributes &&
    typeof r.approved_attributes === "object" &&
    !Array.isArray(r.approved_attributes)
      ? r.approved_attributes
      : {}
  ) as Record<string, unknown>;
  let referenceSource: { name: string; url: string } | undefined;
  if (
    (r.is_sample === true || attributes.is_sample === true) &&
    typeof attributes.source_url === "string"
  )
    try {
      const url = new URL(attributes.source_url);
      if (url.protocol === "https:" && !url.username && !url.password)
        referenceSource = {
          name: text(attributes.source_shop, 200) || "Nguồn tham khảo sản phẩm",
          url: url.href,
        };
    } catch {}
  if (
    r.approved_attributes &&
    typeof r.approved_attributes === "object" &&
    !Array.isArray(r.approved_attributes)
  )
    for (const [key, value] of Object.entries(r.approved_attributes).slice(
      0,
      50,
    )) {
      if (!allowed.has(key) || internal.has(key)) continue;
      const label = allowed.get(key)!;
      if (["string", "number", "boolean"].includes(typeof value))
        specifications[label] = String(value).slice(0, 500);
      else if (
        Array.isArray(value) &&
        value.every((v) => ["string", "number", "boolean"].includes(typeof v))
      )
        specifications[label] = value.slice(0, 10).join(", ").slice(0, 500);
    }
  return {
    id: String(r.legacy_id ?? r.id),
    family: String(r.product_id),
    skuId: String(r.id),
    shopId: String(r.shop_id),
    shopBio: text(r.shop_bio),
    verificationClaims: r.claims ?? [],
    verified: ((r.claims as { kind: string }[]) ?? []).some(
      (v) => v.kind === "verified",
    ),
    variant: r.variant ? String(r.variant) : undefined,
    name: String(r.title),
    description: String(r.description),
    price,
    stock,
    sold,
    rating: Number(r.rating),
    reviewCount,
    referenceSource,
    image,
    images,
    alt,
    shop: String(r.shop_name),
    ...(r.seller_paused === true ? {shopStatus: "suspended" as const} : {}),
    category: String(r.category_name),
    businessNeeds: businessNeedsSchema.safeParse(r.business_needs).data ?? [],
    made: Boolean(r.made),
    code: text(r.sku_code, 150),
    specifications,
    origin: text(r.approved_origin, 500),
    shopLogo: catalogMedia(r.shop_logo, base) || undefined,
    shippingPolicy: text(r.shipping_policy),
    returnPolicy: text(r.return_policy),
    isSample: r.is_sample === true,
  };
}
