// Hosted Supabase read-only verification; no fixture/role/schema writes.
import "reflect-metadata";
import assert from "node:assert/strict";
import { drizzle } from "drizzle-orm/node-postgres";
import { productSchema } from "@enab/shared";
import { createPool } from "../src/database";
import { catalogProduct, catalogQuery } from "../src/catalog-presentation";
async function main() {
  const pool = createPool(),
    c = await pool.connect();
  try {
    await c.query("BEGIN READ ONLY");
    await c.query("SET LOCAL statement_timeout='15s'");
    const db = drizzle(c),
      rows = (await db.execute(catalogQuery(false))).rows;
    const products = rows.map((r) =>
      productSchema.parse(
        catalogProduct(r, process.env.PRODUCT_IMAGE_BASE_URL),
      ),
    );
    assert.equal(new Set(products.map((p) => p.skuId)).size, products.length);
    for (const p of products) {
      assert.ok(p.code && p.images?.length);
      assert.equal(p.images![0].src, p.image);
      assert.ok(
        ![
          "draft_data",
          "evidence_ref",
          "phone",
          "email",
          "pending_profile",
        ].some((k) => k in p),
      );
    }
    const made = (await db.execute(catalogQuery(true))).rows;
    assert.ok(made.every((r) => r.made === true));
    await c.query("ROLLBACK");
    console.log(
      JSON.stringify({
        catalogDetailReadonly: "passed",
        products: products.length,
        made: made.length,
        withGallery: products.filter((p) => p.images!.length > 1).length,
        withSpecifications: products.filter(
          (p) => Object.keys(p.specifications ?? {}).length > 0,
        ).length,
        withShopAvatar: products.filter((p) => p.shopLogo).length,
        writes: false,
      }),
    );
  } finally {
    await c.query("ROLLBACK").catch(() => {});
    c.release();
    await pool.end();
  }
}
main().catch((e) => {
  console.error(
    JSON.stringify({ failed: true, code: e.code ?? null, name: e.name }),
  );
  process.exitCode = 1;
});
