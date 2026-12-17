import assert from "node:assert/strict";
const base = (process.env.APP_URL || "http://127.0.0.1:3000") + "/api/products";
const ids = new Set();
async function read(query = "", status = 200) {
  const res = await fetch(base + query);
  assert.equal(res.status, status, query);
  assert.match(res.headers.get("cache-control"), /no-store/);
  const id = res.headers.get("x-request-id");
  assert.ok(id && !ids.has(id));
  ids.add(id);
  const body = await res.json();
  assert.equal(body.success, status === 200);
  return body;
}
const { data, meta } = await read();
assert.ok(data.length > 12 && meta.total === data.length);
assert.equal(new Set(data.map((p) => p.id)).size, data.length);
for (const p of data) {
  assert.ok(
    p.shopId &&
      p.categoryId &&
      !p.discontinued &&
      Number.isSafeInteger(p.price),
  );
  assert.ok(
    !p.publishedAt || Date.parse(p.publishedAt) <= Date.parse(meta.serverTime),
  );
  assert.ok(
    !Object.keys(p).some((k) =>
      /password|token|email|document|phone|account/i.test(k),
    ),
  );
}
const bags = await read("?q=tui+xach");
assert.ok(bags.data.length);
assert.deepEqual((await read("?q=túi+xách")).data, bags.data);
const { data: page } = await read("?sort=asc&page=2&limit=12");
assert.deepEqual(
  page.map((p) => p.id),
  data
    .toSorted((a, b) => a.price - b.price)
    .slice(12, 24)
    .map((p) => p.id),
);
assert.equal((await read("?categoryId=C04-07")).data.length, 0);
assert.equal((await read("?sort=best")).data.length, 0);
const needs = await read("?need=work-study&categoryId=C04");
assert.ok(
  needs.data.length &&
    needs.data.every(
      (p) =>
        p.needTags.includes("work-study") && p.categoryId.startsWith("C04"),
    ),
);
assert.deepEqual((await read("?id=1")).data, bags.data);
for (const q of [
  "?limit=0",
  "?limit=101",
  "?page=-1",
  "?q=a&q=b",
  "?sort=invalid",
])
  await read(q, 400);
assert.equal((await fetch(base, { method: "POST" })).status, 405);
console.log("PASS catalog contract and read-only checks", data.length, "SKUs");
