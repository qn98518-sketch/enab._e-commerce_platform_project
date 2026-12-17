import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const env = process.env;
assert.equal(env.ENAB_DISPOSABLE, "1");
for (const url of [env.APP_URL, env.DEMO_API_URL, env.DATABASE_URL])
  assert.ok(["127.0.0.1", "localhost"].includes(new URL(url).hostname));
const { Client } = createRequire(
  new URL("../backend/api/package.json", import.meta.url),
)("pg");
const db = new Client({ connectionString: env.DATABASE_URL });
await db.connect();
try {
  const result = await db.query("SELECT current_database() AS db");
  assert.match(result.rows[0].db, /^(review44|test_|demo_test)/);
  const orders = await db.query("SELECT id FROM demo_shop_orders ORDER BY id");
  assert.equal(orders.rowCount, 5);
} finally {
  await db.end();
}
const suites = [
  "buyer-api",
  "buyer-browser",
  "buyer-browser:mobile",
  "buyer-a11y",
  "public-api",
  "public-browser",
  "public-browser:mobile",
  "policy-a11y",
  "registration-api",
  "registration-browser",
  "integrated",
  "seller-ui",
  "categories",
  "shop-api",
  "shop-browser",
  "server-draft",
  "draft-conflict",
  "publication",
];
const failures = [];
for (const name of suites) {
  const [file, mobile] = name.split(":");
  console.log("START", name);
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL(file + ".mjs", import.meta.url))],
    {
      env: { ...env, MOBILE: mobile ? "1" : "" },
      stdio: "inherit",
      timeout: 180000,
    },
  );
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) failures.push(name);
  console.log(result.status === 0 ? "OK" : "FAILED", name);
}
console.log(
  "Suites passed",
  suites.length - failures.length,
  "of",
  suites.length,
  failures,
);
if (failures.length) process.exitCode = 1;
