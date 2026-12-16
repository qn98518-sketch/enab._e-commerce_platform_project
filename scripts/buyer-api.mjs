// Use only with a disposable, migrated demo database. Creates fictional records.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
const { Pool } = createRequire(
  new URL("../backend/api/package.json", import.meta.url),
)("pg");
const api = process.env.DEMO_API_URL || "http://127.0.0.1:4000/api";
if (
  !["127.0.0.1", "localhost"].includes(new URL(api).hostname) ||
  !["127.0.0.1", "localhost"].includes(
    new URL(process.env.DATABASE_URL).hostname,
  ) ||
  process.env.ENAB_DISPOSABLE !== "1"
)
  throw Error("Use a disposable local database");
const db = new Pool({ connectionString: process.env.DATABASE_URL });
const code = randomUUID().slice(0, 8);
const call = async (role, path, method = "GET", body, status) => {
  const r = await fetch(api + path, {
    method,
    headers: { "x-demo-role": role, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await r.json();
  assert.equal(
    r.status,
    status ?? (method === "POST" ? 201 : 200),
    path + " " + JSON.stringify(result).slice(0, 200),
  );
  return result;
};
const buyer = (...args) => call("buyer", ...args),
  review = (...args) => call("reviewer", ...args),
  seller = (...args) => call("seller", ...args);
try {
  const t = await buyer("/conversations", "POST", { shopId: "Nhà Mây" });
  assert.equal(
    t.id,
    (await buyer("/conversations", "POST", { shopId: "demo-seller" })).id,
  );
  const other = await buyer("/conversations", "POST", { shopId: "Mộc Studio" });
  assert.notEqual(t.id, other.id);
  await seller(
    "/conversations/" + other.id + "/messages",
    "GET",
    undefined,
    404,
  );
  const path = "/conversations/" + t.id + "/messages";
  const msg = {
    id: randomUUID(),
    body: "Hello " + code,
    context: { type: "product", id: "1" },
  };
  await buyer(path, "POST", { ...msg, body: "  " }, 400);
  await buyer(
    path,
    "POST",
    { ...msg, context: { type: "order", id: "unknown" } },
    404,
  );
  const before = (await seller("/notifications")).length;
  await Promise.all(Array.from({ length: 5 }, () => buyer(path, "POST", msg)));
  assert.equal((await seller(path)).filter((m) => m.id === msg.id).length, 1);
  await buyer(path, "POST", { ...msg, body: "changed" }, 404);
  await buyer(
    path,
    "POST",
    { ...msg, context: { type: "product", id: "2" } },
    404,
  );
  const notices = await seller("/notifications");
  assert.equal(notices.length, before + 1);
  assert.equal(notices[0].target, "/messages?thread=" + t.id);
  console.log(
    "PASS BUY-11.01 concurrent retries, context, ownership and validation",
  );
  const mark = "/notifications/" + notices[0].id + "/read";
  await buyer(mark, "PATCH", undefined, 404);
  const reads = await Promise.all([
    seller(mark, "PATCH"),
    seller(mark, "PATCH"),
  ]);
  assert.equal(reads[0].read_at, reads[1].read_at);
  assert.equal(
    (await seller("/notifications")).filter((n) => !n.read_at).length,
    notices.filter((n) => !n.read_at).length - 1,
  );
  const invalid = randomUUID();
  await db.query(
    "INSERT INTO notifications(id,user_id,title,target) VALUES($1,'demo-seller','unavailable',$2)",
    [invalid, "/messages?thread=" + other.id],
  );
  await seller("/notifications/" + invalid + "/read", "PATCH", undefined, 404);
  assert.equal(
    (await seller("/notifications")).find((n) => n.id === invalid).read_at,
    null,
  );
  console.log("PASS BUY-11.02 object authorization and idempotent read");
  const input = { topic: "Test " + code, body: "Details" };
  const count = (await buyer("/tickets")).length;
  await buyer("/tickets", "POST", { ...input, body: " " }, 400);
  await buyer(
    "/tickets",
    "POST",
    {
      ...input,
      attachment: {
        filename: "fake.pdf",
        content: "data:application/pdf;base64,SGVsbG8=",
      },
    },
    400,
  );
  await buyer(
    "/tickets",
    "POST",
    { ...input, context: { type: "order", id: "unknown" } },
    404,
  );
  assert.equal((await buyer("/tickets")).length, count);
  const order = "EN-" + code.toUpperCase();
  await buyer("/demo-order-references", "POST", {
    id: order,
    shops: ["Nhà Mây"],
  });
  await buyer(
    "/conversations/" + other.id + "/messages",
    "POST",
    { ...msg, id: randomUUID(), context: { type: "order", id: order } },
    404,
  );
  const ticket = await buyer("/tickets", "POST", {
    ...input,
    context: { type: "order", id: order },
    attachment: {
      filename: "proof.pdf",
      content: "data:application/pdf;base64,JVBERi0xLjQK",
    },
  });
  assert.equal(ticket.context.id, order);
  assert.ok(Date.parse(ticket.created_at));
  const second = await seller("/tickets", "POST", input);
  assert.notEqual(second.id, ticket.id);
  assert.ok(!(await buyer("/tickets")).some((a) => a.id === second.id));
  const url = "/tickets/" + ticket.id;
  for (const end of ["/messages", "/events", "/attachments"])
    await seller(url + end, "GET", undefined, 404);
  assert.equal((await review(url + "/attachments"))[0].filename, "proof.pdf");
  await seller(url + "/messages", "POST", { body: "denied" }, 404);
  await buyer(url, "PATCH", { status: "resolved" }, 403);
  console.log(
    "PASS BUY-11.03 and BUY-13.04 scoped access, upload rollback, order reference and receipt",
  );
  const states = ["in_progress", "waiting_customer", "resolved"];
  const start = (await buyer("/notifications")).length;
  for (const status of states) {
    await review(url, "PATCH", { status });
    await review(url, "PATCH", { status });
  }
  const events = await buyer(url + "/events");
  assert.deepEqual(
    events.map((e) => e.status),
    ["received", ...states],
  );
  assert.ok(events.every((e) => Date.parse(e.created_at)));
  const alerts = await buyer("/notifications");
  assert.equal(alerts.length, start + 3);
  assert.ok(
    alerts
      .slice(0, 3)
      .every((n) => n.target === "/support?ticket=" + ticket.id),
  );
  await Promise.all(
    ["More info", "One more detail"].map((body) =>
      buyer(url + "/messages", "POST", { body }),
    ),
  );
  assert.equal((await buyer(url + "/events")).length, 5);
  assert.equal((await buyer(url + "/events")).at(-1).status, "received");
  console.log(
    "PASS BUY-13.05 timed history, notifications, repeated state, reopening",
  );
  const favorite = { id: "test-" + code, selected: true };
  for (const selected of [true, false]) {
    await Promise.all(
      [1, 2, 3].map(() =>
        buyer("/preferences/favorites", "PUT", { ...favorite, selected }),
      ),
    );
    assert.equal(
      (await buyer("/preferences/favorites")).filter((id) => id === favorite.id)
        .length,
      Number(selected),
    );
    assert.ok(!(await seller("/preferences/favorites")).includes(favorite.id));
  }
  const shop = "sample-" + code;
  for (const selected of [true, false]) {
    await Promise.all(
      [1, 2, 3].map(() =>
        buyer("/preferences/follows", "PUT", { id: shop, selected }),
      ),
    );
    assert.equal(
      (await buyer("/preferences/followers/" + shop)).count,
      Number(selected),
    );
  }
  console.log(
    "PASS BUY-09.01 and BUY-09.02 repeat saves, removals and follower counts",
  );
} finally {
  await db.end();
}
