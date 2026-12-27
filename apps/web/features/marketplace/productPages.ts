const PAGE_SIZE = 15;

export function productPage<T>(products: T[], params: URLSearchParams) {
  const raw = params.get("page") ?? "";
  const requested = /^\d+$/.test(raw) ? Number(raw) : 1;
  const pages = Math.ceil(products.length / PAGE_SIZE);
  const page = Math.max(1, Math.min(requested, pages));
  const start = (page - 1) * PAGE_SIZE;
  const items = products.slice(start, start + PAGE_SIZE);
  const count =
    pages > 1
      ? `${start + 1}–${start + items.length} / ${products.length}`
      : String(products.length);
  return { items, count, page, pages };
}

export function pageHref(path: string, params: URLSearchParams, page: number) {
  const query = new URLSearchParams(params);
  if (page === 1) query.delete("page");
  else query.set("page", String(page));
  return query.size ? path + "?" + query : path;
}
