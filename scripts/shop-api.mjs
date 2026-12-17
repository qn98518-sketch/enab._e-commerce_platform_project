import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { Pool } = createRequire(
  new URL("../backend/api/package.json", import.meta.url),
)("pg");
const api = process.env.DEMO_API_URL;
assert.equal(process.env.ENAB_DISPOSABLE, "1");
for (const url of [api, process.env.DATABASE_URL])
  assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const db = new Pool({ connectionString: process.env.DATABASE_URL });
let count = 0;
async function call(
  path,
  body,
  role = "seller",
  status = body ? 201 : 200,
  method = body ? "POST" : "GET",
) {
  const response = await fetch(api + path, {
    method,
    headers: { "x-demo-role": role, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const raw = await response.text();
  assert.equal(response.status, status, path + " " + raw.slice(0, 180));
  count++;
  return raw && JSON.parse(raw);
}
try {
  const { orders, limits } = await call("/shops/operations");
  assert.deepEqual(orders.map((o) => o.id).sort(), [
    "M-101",
    "M-102",
    "M-103",
    "M-104",
  ]);
  assert.equal(orders.filter((o) => o.overdue).length, 2);
  await call("/shops/operations", undefined, "buyer", 403);
  const profile = "/shops/profile",
    pub = "/shops/demo-seller/profile";
  const p = await call(profile),
    before = await call(pub);
  const patch = (data, status = 400) =>
    call(
      profile,
      { revision: p.revision, data: { ...p.draft, ...data } },
      "seller",
      status,
      "PATCH",
    );
  for (const key of Object.keys(limits)) {
    const err = await patch({ [key]: "Từ chối mọi quyền" });
    assert.match(err.message, /không phù hợp/);
  }
  await patch({ name: " " });
  await patch({ logo: "https://example.org/logo.jpg" });
  const saved = await patch({ name: "Nháp thử" }, 200);
  await patch({ name: "Cũ" }, 409);
  await call(profile + "/submit", { revision: saved.revision });
  await call(
    pub + "/decision",
    { revision: p.revision, action: "approved" },
    "reviewer",
    409,
  );
  await call(
    pub + "/decision",
    { revision: saved.revision, action: "approved" },
    "seller",
    403,
  );
  await call(
    pub + "/decision",
    { revision: saved.revision, action: "rejected", reason: "Thử nghiệm" },
    "reviewer",
  );
  assert.deepEqual(await call(pub), before);
  const prefix = "OPS-" + Date.now();
  const base = {
    name: "  Túi thử  ",
    category: " Thủ công ",
    description: " Mẫu ",
    image: "/tote.jpg",
    alt: " Túi ",
    sku: prefix,
    price: 1000,
    stock: 0,
    madeToOrderCapacity: 6,
    origin: "Huế",
  };
  const create = (extra = {}, status = 201) =>
    call("/drafts", { ...base, ...extra }, "seller", status);
  const submit = (d, status = 201) =>
    call(
      "/drafts/" + d.id + "/submit",
      { revision: d.revision },
      "seller",
      status,
    );
  const decide = (s, action) =>
    call(
      "/submissions/" + s.id + "/decision",
      { action, reason: "Mẫu" },
      "reviewer",
    );
  for (const key of ["price", "stock", "madeToOrderCapacity"])
    for (const n of [-1, 1.5]) await create({ [key]: n }, 400);
  let i = 0;
  for (const extra of [
    { price: 999 },
    { image: "https://example.com/x.jpg" },
    ...["name", "category", "description", "image", "alt", "sku"].map(
      (key) => ({ [key]: "    " }),
    ),
  ]) {
    const draft = await create({ sku: prefix + "-invalid-" + i++, ...extra });
    await submit(draft, 400);
  }
  const stranger = crypto.randomUUID();
  await db.query(
    "INSERT INTO product_drafts(id,seller_id,data) VALUES($1,'other-shop',$2)",
    [stranger, JSON.stringify(base)],
  );
  assert.ok(!(await call("/drafts")).some((d) => d.id === stranger));
  await call(
    "/drafts/" + stranger,
    { revision: 1, data: base },
    "seller",
    409,
    "PATCH",
  );
  await submit({ id: stranger, revision: 1 }, 409);
  await call(
    "/drafts/" + stranger + "/origin-evidence",
    undefined,
    "seller",
    404,
  );
  const d = await create(),
    s = await submit(d);
  assert.equal(s.snapshot.name, "Túi thử");
  assert.equal(s.snapshot.alt, "Túi");
  assert.equal(s.snapshot.description, "Mẫu");
  await call(
    "/drafts/" + d.id,
    { revision: 1, data: { ...base, sku: prefix + "-edited" } },
    "seller",
    200,
    "PATCH",
  );
  const dup = await create({ sku: " " + prefix.toLowerCase() + " " });
  await submit(dup, 400);
  await decide(s, "approved");
  await submit(dup, 400);
  const stock = "/products/" + d.id + "/stock";
  for (const n of [-1, 2.5])
    await call(stock, { stock: n }, "seller", 400, "PATCH");
  const updated = await call(stock, { stock: 3 }, "seller", 200, "PATCH");
  assert.equal(updated.product.madeToOrderCapacity, 6);
  assert.equal(updated.product.stock, 3);
  assert.equal(
    (await call("/products", undefined, "buyer")).find((x) => x.id === d.id)
      .origin,
    "Huế",
  );
  for (const key of ["fix", "pending", "live", "off", "draft"]) {
    const item = await create({
      sku: prefix + "-" + key,
      name: prefix + " " + key,
    });
    if (key === "draft") continue;
    const sub = await submit(item);
    if (key !== "pending")
      await decide(sub, key === "fix" ? "rejected" : "approved");
    if (key === "off")
      await call(
        "/products/" + item.id + "/availability",
        { active: false },
        "seller",
        200,
        "PATCH",
      );
  }
  await call(
    "/product-images",
    { image: "data:image/jpeg;base64,AAAA" },
    "seller",
    400,
  );
  await call(
    "/product-images",
    {
      image:
        "data:image/jpeg;base64," +
        Buffer.concat([
          Buffer.from([255, 216, 255]),
          Buffer.alloc(2000000),
        ]).toString("base64"),
    },
    "seller",
    400,
  );
  console.log(count, "shop API requests passed", prefix);
} finally {
  await db.end();
}
