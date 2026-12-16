import {
  catalogSchema,
  productSchema,
  type CatalogGateway,
  type Product,
} from "@enab/shared";
import { readLocal, writeLocal } from "@/lib/storage/demoStore";
import sample from "@/features/catalog/data/catalog.json";
export type { Product } from "@enab/shared";
export const initial = sample as Product[];
export function read<T>(key: string, fallback: T): T {
  return readLocal("enab." + key, fallback);
}
export function save(key: string, value: unknown) {
  writeLocal("enab." + key, value);
}
const base = process.env.NEXT_PUBLIC_API_BASE?.replace(/\/$/, "");
export const remote = Boolean(base);
async function request(init?: RequestInit) {
  const res = await fetch((base || "/api") + "/products", {
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    ...init,
  });
  if (!res.ok) throw Error(String(res.status));
  const body: unknown = await res.json();
  if (body && typeof body === "object" && "success" in body) {
    if (body.success !== true || !("data" in body))
      throw Error("Invalid catalog response");
    return body.data;
  }
  return body;
}
export const gateway: CatalogGateway = remote
  ? {
      async list() {
        return catalogSchema.parse(await request());
      },
      async publish(p) {
        return productSchema.parse(
          await request({
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": p.id,
            },
            body: JSON.stringify(p),
          }),
        );
      },
    }
  : {
      async list() {
        // The offline demo has only public samples and this browser’s listings.
        const catalog =
          navigator.onLine === false
            ? initial
            : catalogSchema.parse(await request());
        const published = catalogSchema.parse(read("published", []));
        const overrides = new Set(published.map((item) => item.id));
        return [
          ...published,
          ...catalog.filter((item) => !overrides.has(item.id)),
        ];
      },
      async publish(p) {
        const item = productSchema.parse(p);
        save("published", [
          item,
          ...read<Product[]>("published", []).filter((x) => x.id !== item.id),
        ]);
        return item;
      },
    };
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .trim();
export const money = (n: number) => n.toLocaleString("vi-VN") + "₫";
