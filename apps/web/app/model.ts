import {
  catalogSchema,
  productSchema,
  type CatalogGateway,
  type Product,
} from "@enab/shared";
import { readLocal, writeLocal } from "./demoStore";
import sample from "./catalog.json";
import { demoRequest } from "./demoApi";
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
  const res = await fetch(base + "/products", { cache: "no-store", ...init });
  if (!res.ok) throw Error(String(res.status));
  return res.json();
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
        let approved: Product[] = [];
        let sampleShopActive = true;
        let sampleShopName = "Nhà Mây";
        if (process.env.NODE_ENV === "development") {
          try {
            const [products, shop] = await Promise.all([demoRequest("/products"), demoRequest<{ status: string }>("/shops/demo-seller/status")]);
            approved = catalogSchema.parse(products);
            sampleShopActive = shop.status === "active";
            if (sampleShopActive) sampleShopName = (await demoRequest<{ name: string }>("/shops/demo-seller/profile")).name;
          } catch { /* The sample catalog also works without the API. */ }
        }
        return [...approved, ...catalogSchema.parse(read("published", [])), ...initial]
          .filter((product) => sampleShopActive || product.shop !== "Nhà Mây")
          .map((product) => product.shop === "Nhà Mây" ? { ...product, shopId:"demo-seller", shop: sampleShopName } : product);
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
