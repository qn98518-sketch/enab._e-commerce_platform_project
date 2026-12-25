import { catalogSchema } from "@enab/shared";
import { initial, normalize, remote } from "@/features/catalog/model";
import { belongsToCategory, productCategoryId } from "@/features/catalog/categories";
import { matchesNeed, shoppingNeeds } from "@/features/discovery/shoppingNeeds";
import { publicCatalog } from "@/features/catalog/shops";
import { byPublication, bySales, salesPeriod } from "@/features/catalog/ranking";

export const dynamic = "force-dynamic";

// Public demo reads only. Never use a browser-supplied session or store profile.
export function GET(request: Request) {
  const headers = {
    "Cache-Control": "no-store",
    "X-Request-Id": crypto.randomUUID(),
  };
  const error = (status: number, message: string) =>
    Response.json({ success: false, message }, { status, headers });
  if (remote) return error(404, "Use the configured catalog service");
  const params = new URL(request.url).searchParams;
  const fields = [
    "q",
    "categoryId",
    "shopId",
    "need",
    "sort",
    "page",
    "limit",
    "id",
  ];
  const sort = params.get("sort") ?? "";
  const page = params.get("page") ?? "1";
  const limit = params.get("limit") ?? (params.has("page") ? "12" : "");
  if (
    [...params.keys()].some(
      (key) =>
        !fields.includes(key) ||
        params.getAll(key).length !== 1 ||
        params.get(key)!.length > 160,
    ) ||
    !["", "new", "best", "asc", "desc"].includes(sort) ||
    !/^[1-9]\d{0,5}$/.test(page) ||
    (params.has("limit") && !/^([1-9]\d?|100)$/.test(limit))
  )
    return error(400, "Invalid catalog query");

  const query = normalize(params.get("q") ?? "");
  const source = catalogSchema.safeParse(initial);
  if (!source.success) return error(503, "Catalog unavailable");
  let rows = publicCatalog(source.data, false).filter(
    (p) =>
      (!params.has("id") || p.id === params.get("id")) &&
      (!params.has("shopId") || p.shopId === params.get("shopId")) &&
      (!params.has("categoryId") ||
        belongsToCategory(p, params.get("categoryId")!)) &&
      (!params.has("need") || matchesNeed(p, params.get("need")!)) &&
      normalize([p.name, p.shop, p.category].join(" ")).includes(query),
  );
  const period = salesPeriod(rows);
  if (sort === "best") rows = period ? bySales(rows) : [];
  if (sort === "new") rows = byPublication(rows);
  if (sort === "asc" || sort === "desc")
    rows.sort((a, b) => (a.price - b.price) * (sort === "asc" ? 1 : -1));
  const total = rows.length;
  if (limit) rows = rows.slice((+page - 1) * +limit, +page * +limit);
  const data = rows.map((p) => ({
    ...p,
    categoryId: productCategoryId(p),
    needTags: shoppingNeeds
      .filter((tag) => matchesNeed(p, tag.id))
      .map((tag) => tag.id),
  }));
  return Response.json(
    {
      success: true,
      data,
      meta: {
        total,
        page: +page,
        period,
        serverTime: new Date().toISOString(),
      },
    },
    { headers },
  );
}
