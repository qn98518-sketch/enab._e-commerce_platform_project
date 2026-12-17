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
  const root = "/seller-applications";
  const org = {
    name: "Tổ chức thử",
    sellerType: "organization",
    priority: true,
  };
  let app = await call(root, org);
  const path = root + "/" + app.id;
  const submit = (code) =>
    call(path + "/submit", { revision: app.revision }, "seller", code);
  const edit = async (data) =>
    (app = await call(
      path,
      { ...org, ...data, revision: app.revision },
      "seller",
      200,
      "PATCH",
    ));
  const file = (purpose) =>
    call(path + "/evidence", {
      revision: app.revision,
      purpose,
      filename: "demo.pdf",
      content: "data:application/pdf;base64,JVBERi0xLjQK",
    });
  const decide = (action, reason, code) =>
    call(
      path + "/decision",
      { revision: app.revision, action, reason },
      "reviewer",
      code,
    );
  assert.equal(app.status, "draft");
  await call(path + "/evidence", undefined, "buyer", 403);
  assert.match((await submit(409)).message, /mã tổ chức/);
  const fields = {
    registration: "DEMO",
    representative: "Mẫu",
    scope: "sell",
    expires: "2099-12-31",
  };
  await edit({ ...fields, scope: "view" });
  assert.match((await submit(409)).message, /quyền bán/);
  await edit({ ...fields, expires: "2000-01-01" });
  await file("authority");
  assert.match((await submit(409)).message, /hiệu lực/);
  await edit(fields);
  await call(
    path + "/evidence",
    {
      revision: app.revision - 1,
      filename: "stale.pdf",
      content: "data:application/pdf;base64,JVBERi0xLjQK",
    },
    "seller",
    409,
  );
  await file("identity");
  assert.equal((await call(path + "/evidence"))[0].current, false);
  assert.match((await submit(409)).message, /ủy quyền/);
  await file("authority");
  assert.match((await submit(409)).message, /ưu tiên/);
  await file("priority");
  app = await submit();
  assert.equal(app.status, "pending");
  await submit(409);
  await decide("needs_info", "", 400);
  app = await decide("needs_info", "Bổ sung");
  assert.equal(app.decision_reason, "Bổ sung");
  await edit({ ...fields, description: "Đã bổ sung" });
  app = await submit();
  await call(
    path + "/decision",
    { revision: app.revision - 3, action: "approved" },
    "reviewer",
    409,
  );
  await call(
    path + "/priority",
    { revision: app.revision - 3, action: "approved", reason: "stale" },
    "reviewer",
    409,
  );
  const reject = {
    revision: app.revision,
    action: "rejected",
    reason: "Thiếu căn cứ",
  };
  await call(path + "/priority", reject, "seller", 403);
  assert.equal(
    (await call(path + "/priority", reject, "reviewer")).status,
    "pending",
  );
  await call(path + "/priority", reject, "reviewer", 409);
  app = await decide("rejected", "Sai mẫu");
  await call(
    path + "/appeal",
    { revision: app.revision, reason: " " },
    "seller",
    400,
  );
  const rejectedRevision = app.revision;
  app = await call(path + "/appeal", {
    revision: app.revision,
    reason: "Xem lại",
  });
  assert.equal(app.status, "appealed");
  const approved = await decide("approved");
  assert.equal(approved.status, "approved");
  assert.equal(approved.priority_status, "rejected");
  const events = await call(path + "/events");
  assert.equal(
    events.filter(
      (e) => e.kind === "submitted" && e.details.evidenceIds.length === 3,
    ).length,
    2,
  );
  assert.equal(
    events.find((e) => e.kind === "appealed").details.previousRevision,
    rejectedRevision,
  );
  app = await call(root, { ...org, ...fields });
  const another = root + "/" + app.id;
  for (const purpose of ["identity", "authority", "priority"])
    await call(another + "/evidence", {
      purpose,
      revision: app.revision,
      filename: "proof.pdf",
      content: "data:application/pdf;base64,JVBERi0xLjQK",
    });
  app = await call(another + "/submit", { revision: app.revision });
  await call(
    another + "/priority",
    { revision: app.revision, action: "approved", reason: "demo" },
    "reviewer",
  );
  app = await call(
    another + "/decision",
    { revision: app.revision, action: "rejected", reason: "demo" },
    "reviewer",
  );
  app = await call(
    another,
    { ...org, ...fields, registration: "REPLACEMENT", revision: app.revision },
    "seller",
    200,
    "PATCH",
  );
  assert.equal(app.priority_status, null);
  assert.equal(app.status, "draft");
  await call(
    another + "/appeal",
    { revision: app.revision, reason: "demo" },
    "seller",
    404,
  );
  const pay = "/payout-settings",
    auth = () => call(pay + "/reauth", { confirmation: "XACNHAN" });
  const info = {
    bankName: "Mẫu",
    accountNumber: "TEST-12345678",
    ...(await auth()),
  };
  await call(pay, info, "buyer", 403);
  await call(pay + "/reauth", { confirmation: "no" }, "seller", 400);
  const access =
    "UPDATE demo_finance_access SET enabled=$1 WHERE seller_id='demo-seller'";
  assert.equal((await db.query(access, [false])).rowCount, 1);
  try {
    await call(pay, info, "seller", 403);
    await call(pay, undefined, "seller", 403);
  } finally {
    await db.query(access, [true]);
  }
  await db.query(
    "UPDATE demo_payout_challenge SET expires_at=now() WHERE seller_id='demo-seller'",
  );
  await call(pay, info, "seller", 403);
  const notices = async () =>
    (
      await db.query(
        "SELECT id FROM notifications WHERE target='/review?focus=payout' AND user_id='demo-seller'",
      )
    ).rowCount;
  const before = await notices();
  for (const digits of ["5678", "9876"]) {
    const update = {
      ...info,
      ...(await auth()),
      accountNumber: "TEST-1234" + digits,
    };
    await call(pay, update);
    await call(pay, update, "seller", 403);
    const saved = await call(pay);
    assert.equal(saved.account_last_four, digits);
    assert.ok(!JSON.stringify(saved).includes("TEST-"));
  }
  assert.equal(await notices(), before + 2);
  const label = (action, data = {}, role = "seller", code) =>
    call("/label-sample", { action, ...data }, role, code);
  const review = (action, code) => label(action, {}, "reviewer", code);
  const start = await label("withdraw");
  const a = start.document === "sample-A" ? "sample-B" : "sample-A";
  const b = a === "sample-A" ? "sample-B" : "sample-A";
  await label("renew", { document: a }, "seller", 409);
  const consent = { label: "Sản xuất mẫu", scope: "shop", version: "v2" };
  const event = (await label("consent", consent)).history.at(-1);
  for (const key in consent) assert.equal(event[key], consent[key]);
  assert.ok(Date.parse(event.at));
  await label("renew", { document: a });
  await label("approve", {}, "seller", 403);
  assert.equal((await review("approve")).visible, true);
  assert.equal((await review("expire")).visible, false);
  await label("renew", { document: a }, "seller", 409);
  assert.equal((await label("renew", { document: b })).visible, false);
  await review("approve");
  await review("revoke");
  await label("appeal", { reason: " " }, "seller", 400);
  assert.equal((await label("appeal", { reason: "Xem lại" })).visible, false);
  assert.equal((await review("deny")).visible, false);
  await label("renew", { document: a });
  await label("withdraw");
  await review("approve", 409);
  console.log(
    count,
    "registration, payout and isolated label API requests passed",
  );
} finally {
  await db.end();
}
