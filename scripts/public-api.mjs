// Only run on a disposable PostgreSQL demo. Mutates test records.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
const { Pool } = createRequire(
  new URL("../backend/api/package.json", import.meta.url),
)("pg");
const api = process.env.DEMO_API_URL || "http://127.0.0.1:4000/api";
assert.equal(process.env.ENAB_DISPOSABLE, "1");
for (const url of [api, process.env.DATABASE_URL])
  assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const db = new Pool({ connectionString: process.env.DATABASE_URL });
const run = randomUUID().slice(0, 8).toUpperCase(),
  code = "CHECK" + run;
const request = async (
  path,
  method = "GET",
  data,
  role = "buyer",
  status = method === "POST" ? 201 : 200,
) => {
  const response = await fetch(api + path, {
    method,
    headers: { "content-type": "application/json", "x-demo-role": role },
    body: JSON.stringify(data),
  });
  const value = await response.json();
  if (status)
    assert.equal(
      response.status,
      status,
      path + " " + JSON.stringify(value).slice(0, 180),
    );
  return status ? value : response.status;
};
try {
  const policies = await request("/policies");
  assert.equal(policies.length, 7);
  const data = {
    policyKey: "terms",
    title: "Future " + run,
    body: "Future sample",
    version: run,
    owner: "Sample",
    effectiveAt: new Date(Date.now() + 86400000).toISOString(),
  };
  await request("/policies/drafts", "POST", data, "buyer", 403);
  const row = await request("/policies/drafts", "POST", data, "policy-owner");
  await request("/policies/" + row.id + "/approve", "POST", {}, "policy-owner");
  assert.ok(!(await request("/policies")).some((p) => p.id === row.id));
  const terms = policies.find((p) => p.policy_key === "terms");
  const accept = "/policies/acceptances";
  const before = await request(accept, "GET", undefined, "seller");
  await request(
    accept,
    "POST",
    { policyVersionIds: [terms.id, row.id] },
    "seller",
    409,
  );
  assert.deepEqual(await request(accept, "GET", undefined, "seller"), before);
  await Promise.all(
    [1, 2].map(() =>
      request(accept, "POST", { policyVersionIds: [terms.id] }, "seller"),
    ),
  );
  const accepted = await request(accept, "GET", undefined, "seller");
  assert.equal(
    accepted.filter(
      (a) => a.policy_version_id === terms.id && Date.parse(a.accepted_at),
    ).length,
    1,
  );
  console.log(
    "PASS BUY-14.05 version validation, role restrictions, future policy, repeat acceptance",
  );
  const history = "/preferences/history";
  await request(history, "GET", undefined, "guest", 401);
  await request(history, "DELETE");
  await request(history, "DELETE", undefined, "seller");
  for (const id of ["1", "2", "1"]) await request(history, "POST", { id });
  await request(history, "POST", { id: "3" }, "seller");
  assert.deepEqual(
    (await request(history)).map((r) => r.product_id),
    ["1", "2"],
  );
  await db.query(
    "UPDATE demo_view_history SET viewed_at=now()-interval '31 days' WHERE user_id='demo-buyer' AND product_id='2'",
  );
  assert.deepEqual(
    (await request(history)).map((r) => r.product_id),
    ["1"],
  );
  await request(history + "/1", "DELETE");
  assert.equal((await request(history)).length, 0);
  await request(history, "DELETE");
  assert.deepEqual(
    (await request(history, "GET", undefined, "seller")).map(
      (r) => r.product_id,
    ),
    ["3"],
  );
  console.log(
    "PASS BUY-09.03 login, repeat views, expiration, order, removal and isolation",
  );
  const wallet = "/preferences/vouchers";
  const quote = wallet + "/quote",
    redeem = wallet + "/redeem";
  await db.query(
    "INSERT INTO demo_vouchers VALUES ($1,10,200000,30000,now()-interval '1 hour',now()+interval '2 hours')",
    [code],
  );
  const lines = [{ id: "1", quantity: 1, price: 259000 }];
  const inputs = { code, lines };
  const amount = await request(quote, "POST", inputs);
  assert.equal(amount.discount, 25900);
  assert.equal(
    (
      await request(quote, "POST", {
        code,
        lines: [{ ...lines[0], quantity: 2 }],
      })
    ).discount,
    30000,
  );
  for (const changed of [
    { id: "2", price: 159000, quantity: 1 },
    { ...lines[0], price: 500000 },
    { ...lines[0], quantity: 100 },
  ])
    await request(quote, "POST", { code, lines: [changed] }, "buyer", 409);
  for (const bad of ["TRIED5", "PAST15", "MISSING"])
    await request(quote, "POST", { code: bad, lines }, "buyer", 409);
  const body = { ...inputs, discount: 25900, orderId: "EN-" + run };
  await request(redeem, "POST", { ...body, discount: 1 }, "buyer", 409);
  await db.query("UPDATE demo_vouchers SET ends_at=now() WHERE code=$1", [
    code,
  ]);
  await request(redeem, "POST", body, "buyer", 409);
  await db.query(
    "UPDATE demo_vouchers SET ends_at=now()+interval '1 hour' WHERE code=$1",
    [code],
  );
  const second = {
    ...body,
    orderId: "EN-" + randomUUID().slice(0, 8).toUpperCase(),
  };
  const results = await Promise.all(
    [body, second].map((order) => request(redeem, "POST", order, "buyer", 0)),
  );
  assert.deepEqual([...results].sort(), [201, 409]);
  await request(redeem, "POST", results[0] === 201 ? body : second);
  await request(quote, "POST", inputs, "buyer", 409);
  await request(quote, "POST", inputs, "seller");
  assert.equal(
    (await request(wallet)).find((v) => v.code === code).status,
    "used",
  );
  console.log(
    "PASS BUY-09.04 trusted prices, minimum, cap, expiry, duplicate and concurrent redemption",
  );
} finally {
  await db.end();
}
