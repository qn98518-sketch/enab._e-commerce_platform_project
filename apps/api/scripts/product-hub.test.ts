import "reflect-metadata";
import test from "node:test";
import assert from "node:assert/strict";
import { WorkspaceProducts } from "../src/workspace/products";
import type { WorkspaceContext, Client } from "../src/workspace/context";
import { productFields } from "@enab/shared/workspace";
const id = "00000000-0000-4000-8000-000000000001",
  shop = "00000000-0000-4000-8000-000000000002";
const variant = {
  sku: "V2",
  variant: "Xanh",
  unit: "Chiếc",
  stock: 4,
  price: 20000,
  madeToOrderCapacity: 8,
};
const data = {
  name: "Túi",
  category: "Dệt",
  description: "Thủ công",
  image: "image:cover",
  alt: "Mặt trước",
  sku: "V1",
  price: 15000,
  stock: 1,
  madeToOrderCapacity: 2,
  variants: [variant],
  gallery: [{ image: "image:back", alt: "Mặt sau" }],
};
function fixture() {
  const c = {
    query: async (sql: string, args: string[]) => {
      if (sql.includes("FROM enab.category"))
        return { rows: [{ id: shop, rules: {} }] };
      if (sql.includes("FROM enab.listing l"))
        return { rows: [{ draft_data: { sku: "V1" } }] };
      if (sql.includes("FROM enab.workspace_file"))
        return { rowCount: args[0] !== "other" && args[1] === id ? 1 : 0 };
      if (sql.includes("FROM enab.sku"))
        return { rows: [{ code: "V1", product_id: id }] };
      throw Error(sql);
    },
  } as unknown as Client;
  const service = new WorkspaceProducts({
    id: (v: string) => v,
  } as unknown as WorkspaceContext);
  return (input: unknown) =>
    service.validateSubmission(c, { id, shop_id: shop }, { draft_data: input });
}
test("keeps main and gallery order and the new SKU in the review snapshot", async () => {
  const result = await fixture()(data);
  assert.deepEqual(result.paths, [
    "/api/backend/workspace/media/cover",
    "/api/backend/workspace/media/back",
  ]);
  assert.equal(result.data.variants?.[0].sku, "V2");
});
test("blocks duplicate and renamed SKUs, foreign images and empty alt", async () => {
  const check = fixture();
  await assert.rejects(
    check({ ...data, variants: [{ ...variant, sku: "V1" }] }),
    /SKU/,
  );
  await assert.rejects(check({ ...data, sku: "V3" }), /SKU/);
  await assert.rejects(
    check({ ...data, gallery: [{ image: "image:other", alt: "x" }] }),
    /không thuộc/,
  );
  await assert.rejects(
    check({ ...data, gallery: [{ image: "image:back", alt: " " }] }),
    /mô tả/,
  );
});
test("does not accept client supplied held stock, permissions or negative quantities", () => {
  for (const patch of [
    { held: 2 },
    { shopId: id },
    { stock: -1 },
    { price: 4.5 },
  ])
    assert.equal(
      productFields.safeParse({ ...data, variants: [{ ...variant, ...patch }] })
        .success,
      false,
    );
});
