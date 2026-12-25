// SELECT-only fixtures executed on hosted Supabase, with the restricted runtime
// role inside READ ONLY. No fixture rows, voucher uses, orders or grants persist.
import "reflect-metadata";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { createPool } from "../src/database";
import { OffersService, publicOffersSql } from "../src/offers";

async function main() {
  const pool = createPool();
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN READ ONLY");
      await client.query("SET LOCAL statement_timeout='10s'");
      // The production SQL is reused without changing eligibility predicates.
      const fixture = `WITH fixture_voucher AS (
    SELECT x.id::uuid, x.code, x.code AS title, x.shop::uuid AS shop_id,
     10 AS percent_off,0::bigint AS min_spend,30000::bigint AS max_discount,
     statement_timestamp()+make_interval(secs=>x.start_delta) AS starts_at,
     statement_timestamp()+make_interval(secs=>x.end_delta) AS ends_at,
     x.enabled,CASE WHEN x.published THEN statement_timestamp() ELSE NULL END AS published_at,
     CASE WHEN x.suspended THEN 'paused' ELSE NULL END AS suspended_reason,
     x.max_uses,x.budget::bigint AS budget_vnd,1 AS per_user_limit
    FROM jsonb_to_recordset($1::jsonb) AS x(id text,code text,shop text,start_delta int,end_delta int,enabled bool,published bool,suspended bool,max_uses int,budget int)
   ), fixture_voucher_sku AS (
    SELECT voucher_id::uuid,sku_id::uuid FROM jsonb_to_recordset($2::jsonb) AS x(voucher_id text,sku_id text)
   ), fixture_voucher_use AS (
    SELECT voucher_id::uuid,order_id::uuid,amount,status FROM jsonb_to_recordset($3::jsonb) AS x(voucher_id text,order_id text,amount int,status text)
   ), fixture_sales_order AS (
    SELECT id::uuid,checkout_quote_id::uuid FROM jsonb_to_recordset($4::jsonb) AS x(id text,checkout_quote_id text)
   ), fixture_catalog AS (
    SELECT id::uuid,legacy_id,shop_id::uuid,shop_name,title,available,price,object_key
    FROM jsonb_to_recordset($5::jsonb) AS x(id text,legacy_id text,shop_id text,shop_name text,title text,available int,price int,object_key text)
   ), `;
      let query = publicOffersSql.replace(/^WITH /, fixture);
      for (const name of [
        "voucher_sku",
        "voucher_use",
        "sales_order",
        "voucher",
        "catalog",
      ])
        query = query.replaceAll("enab." + name, "fixture_" + name);
      const id = (n: number) =>
        `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
      const defs = [
        ["ACTIVE", {}],
        ["START_NOW", { start_delta: 0 }],
        ["END_NOW", { end_delta: 0 }],
        ["FUTURE", { start_delta: 60 }],
        ["EXPIRED", { end_delta: -1 }],
        ["DISABLED", { enabled: false }],
        ["DRAFT", { published: false }],
        ["PAUSED", { suspended: true }],
        ["QUOTA", { max_uses: 1 }],
        ["BUDGET", { budget: 100 }],
        ["SHOP", { shop: id(201) }],
        ["SKU", {}],
        ["PRIVATE_SKU", {}],
        ["OUT_OF_STOCK", { shop: id(203) }],
        ["RELEASED", { max_uses: 1 }],
        ["GROUP_COUNT", { max_uses: 2 }],
        ["PRIVATE_SHOP", { shop: id(299) }],
      ] as [string, Record<string, unknown>][];
      const vouchers = defs.map(([code, change], i) => ({
        id: id(i + 1),
        code,
        shop: null,
        start_delta: -1,
        end_delta: 120,
        enabled: true,
        published: true,
        suspended: false,
        max_uses: null,
        budget: null,
        ...change,
      }));
      const restrictions = [
        { voucher_id: id(12), sku_id: id(302) },
        { voucher_id: id(13), sku_id: id(399) },
      ];
      const uses = [
        {
          voucher_id: id(9),
          order_id: id(401),
          amount: 10,
          status: "redeemed",
        },
        { voucher_id: id(10), order_id: id(401), amount: 100, status: "held" },
        {
          voucher_id: id(15),
          order_id: id(401),
          amount: 10,
          status: "released",
        },
        { voucher_id: id(16), order_id: id(401), amount: 10, status: "held" },
        {
          voucher_id: id(16),
          order_id: id(402),
          amount: 10,
          status: "redeemed",
        },
      ];
      const orders = [
        { id: id(401), checkout_quote_id: id(501) },
        { id: id(402), checkout_quote_id: id(501) },
      ];
      const products = [201, 202, 203].map((shop, i) => ({
        id: id(301 + i),
        legacy_id: null,
        shop_id: id(shop),
        shop_name: `Shop ${shop}`,
        title: `Product ${i}`,
        available: i === 2 ? 0 : 10,
        price: 10000,
        object_key: "/sample.webp",
      }));
      const result = (
        await client.query(
          query,
          [vouchers, restrictions, uses, orders, products].map((value) =>
            JSON.stringify(value),
          ),
        )
      ).rows[0];
      const codes = result.vouchers.map((v: { code: string }) => v.code).sort();
      assert.deepEqual(
        codes,
        [
          "ACTIVE",
          "START_NOW",
          "SHOP",
          "SKU",
          "RELEASED",
          "GROUP_COUNT",
        ].sort(),
      );
      const scope = (code: string) =>
        result.vouchers.find((v: { code: string }) => v.code === code);
      assert.deepEqual(scope("SHOP").productIds, [id(301)]);
      assert.deepEqual(scope("SKU").productIds, [id(302)]);
      assert.equal(result.products.length, 2);
      assert.equal(scope("SHOP").scope, "shop");
      assert.equal(scope("SKU").scope, "products");
      await client.query("ROLLBACK");
      console.log(
        "PASS: active/time boundaries, publication, suspension, stock, shop/SKU privacy, quota, budget, released uses and multi-shop counting (SELECT-only)",
      );
    } finally {
      await client.query("ROLLBACK").catch(() => undefined);
      client.release();
    }
    const live = await new OffersService(pool).list();
    assert.ok(
      live.vouchers.every(
        (v) => Date.parse(v.endsAt) > Date.parse(live.serverNow),
      ),
    );
    assert.ok(
      live.products.every(
        (p) =>
          p.stock > 0 && live.vouchers.some((v) => v.productIds.includes(p.id)),
      ),
    );
    console.log(
      JSON.stringify({
        liveVouchers: live.vouchers.map((v) => v.code),
        publicProductCount: live.products.length,
        privateFields: false,
      }),
    );
    if (process.argv[2])
      await writeFile(process.argv[2], JSON.stringify(live, null, 2));
  } finally {
    await pool.end();
  }
}
main().catch(() => {
  console.error(
    "Offers read-only cloud check failed; inspect locally without printing credentials",
  );
  process.exitCode = 1;
});
