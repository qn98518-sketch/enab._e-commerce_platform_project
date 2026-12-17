import { randomBytes, randomUUID } from "node:crypto";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createApp } from "../src/bootstrap";
import { localPool } from "../src/database/database";
import { hashToken } from "../src/auth/session.service";
import { settings } from "../src/config";
import { saveCredentials } from "../src/security/local-credentials";
jest.mock("../src/security/local-credentials", () => ({
  saveCredentials: jest.fn(),
}));
const pool = localPool(true);
const person = () => ({
  id: randomUUID(),
  token: randomBytes(32).toString("hex"),
  email: randomUUID() + "@example.test",
});
const owner = person(),
  helper = person(),
  other = person(),
  agent = person();
const people = [owner, helper, other, agent],
  ids = people.map((p) => p.id);
const storeId = randomUUID();
let app: INestApplication;
beforeAll(async () => {
  for (const p of people) {
    await pool.query(
      "insert into users(id,verified_email,support_agent) values($1,$2,$3)",
      [p.id, p.email, p === agent],
    );
    await pool.query(
      "insert into local_sessions(digest,user_id,expires_at) values($1,$2,now()+interval '1 hour')",
      [hashToken(p.token), p.id],
    );
  }
  await pool.query("insert into stores(id,name) values($1,'phase b')", [
    storeId,
  ]);
  await pool.query(
    "insert into memberships(user_id,store_id,role) values($1,$2,'owner'),($3,$2,'staff')",
    [owner.id, storeId, other.id],
  );
  app = await createApp();
  await app.init();
});
afterAll(async () => {
  await app?.close();
  try {
    for (const [table, key] of [
      ["ticket_replies", "author_id"],
      ["support_tickets", "requester_id"],
      ["seller_preferences", "user_id"],
      ["audit_events", "actor_id"],
      ["delegations", "owner_id"],
      ["seller_drafts", "store_id"],
      ["memberships", "user_id"],
      ["stores", "id"],
      ["local_sessions", "user_id"],
      ["users", "id"],
    ]) {
      await pool.query(
        "delete from " + table + " where " + key + " = any($1::uuid[])",
        [table === "stores" || table === "seller_drafts" ? [storeId] : ids],
      );
    }
  } finally {
    await pool.end();
  }
});
function api(who = owner) {
  const client = request(app.getHttpServer());
  const auth = { Authorization: "Bearer " + who.token };
  return {
    get: (path: string) => client.get("/api/" + path).set(auth),
    post: (path: string, data: object) =>
      client
        .post("/api/" + path)
        .set(auth)
        .send(data),
    patch: (path: string, data: object) =>
      client
        .patch("/api/" + path)
        .set(auth)
        .send(data),
  };
}
const grants = "seller/delegations",
  drafts = "seller/drafts/";
async function createDraft(): Promise<string> {
  const id = randomUUID();
  await api().post("seller/drafts", { id, storeId, name: "Bag" }).expect(201);
  return id;
}
const payload = (draftId: string) => ({
  draftId,
  email: helper.email,
  permission: "edit",
  days: settings().GRANT_DAYS[0],
});
async function invite(
  permission = "edit",
  draftId: string | undefined = undefined,
) {
  const body = { ...payload(draftId ?? (await createDraft())), permission };
  const result = await api().post(grants, body).expect(201);
  const data = result.body.data as {
    id: string;
    draftId: string;
  };
  const delivery = jest.mocked(saveCredentials).mock.lastCall?.[0] as {
    invitationId: string;
    token: string;
  };
  expect(delivery.invitationId).toBe(data.id);
  expect(result.text).not.toContain(delivery.token);
  expect(result.body.data.status).toBe("pending");
  const path = grants + "/" + data.id;
  return {
    id: data.id,
    path,
    draft: drafts + data.draftId,
    token: delivery.token,
    accept: (who = helper, token = delivery.token) =>
      api(who).post("delegations/" + data.id + "/accept", { token }),
  };
}
it("validates invitations and restricts management to owners", async () => {
  const input = payload(await createDraft());
  await request(app.getHttpServer())
    .post("/api/" + grants)
    .send(input)
    .expect(401);
  for (const change of [
    { days: 366 },
    { email: "invalid" },
    { email: owner.email },
    { permission: "publish" },
    { ownerId: other.id },
  ]) {
    await api()
      .post(grants, { ...input, ...change })
      .expect(400);
  }
  await api(other).post(grants, input).expect(403);
  await api(helper).post(grants, input).expect(403);
  await api().post(grants, input).expect(201);
  await api().post(grants, input).expect(409);
});
it("requires both email and token, consumes it once even concurrently", async () => {
  const g = await invite();
  await g.accept(other).expect(403);
  await g.accept(helper, "a".repeat(64)).expect(403);
  await api(helper).get(g.draft).expect(403);
  const results = await Promise.all([g.accept(), g.accept()]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  const detail = await api().get(g.path).expect(200);
  expect(detail.body.data.status).toBe("active");
  expect(detail.text).not.toContain(g.token);
  expect(detail.text).not.toContain("tokenHash");
  await api(helper)
    .get(g.path + "/audit")
    .expect(403);
  await api(helper)
    .post(g.path + "/revoke", {})
    .expect(403);
  expect((await api(helper).get(grants)).body.data).toEqual([]);
});
it("blocks expired and revoked invitations", async () => {
  const g = await invite();
  await pool.query(
    "update delegations set invite_until=now()-interval '1 minute' where id=$1",
    [g.id],
  );
  await g.accept().expect(409);
  expect((await api().get(g.path)).body.data.status).toBe("expired");
  const pending = await invite();
  await api()
    .post(pending.path + "/revoke", {})
    .expect(200);
  await pending.accept().expect(409);
});
it("keeps view grants read-only, including direct requests", async () => {
  const g = await invite("view");
  await g.accept().expect(200);
  await api(helper).get(g.draft).expect(200);
  await api(helper).patch(g.draft, { revision: 1, name: "No" }).expect(403);
  await api(helper)
    .post(g.draft + "/complete", { revision: 1 })
    .expect(403);
});
it("edits only allowed fields on the selected draft, audits changes and blocks stale tabs", async () => {
  const g = await invite();
  await g.accept().expect(200);
  const h = api(helper);
  const change = { revision: 1, name: "Updated" };
  const second = await createDraft();
  await h.patch(drafts + second, change).expect(403);
  await h.get(drafts + second).expect(403);
  for (const field of ["price", "status", "storeId", "published", "ownerId"])
    await h.patch(g.draft, { ...change, [field]: true }).expect(400);
  await h.post(grants, payload(g.draft.slice(drafts.length))).expect(403);
  await h.get("stores/" + storeId + "/access").expect(403);
  await h.post(g.draft + "/complete", { revision: 1 }).expect(403);
  await h.get(g.draft).expect(200);
  const edits = await Promise.all([
    h.patch(g.draft, change),
    h.patch(g.draft, change),
  ]);
  expect(edits.map((r) => r.status).sort()).toEqual([200, 409]);
  expect((await api().get(g.draft)).body.data.name).toBe("Updated");
  await api()
    .post(g.path + "/revoke", { reason: "finished" })
    .expect(200);
  await api()
    .post(g.path + "/revoke", {})
    .expect(200);
  await h.patch(g.draft, { revision: 2, name: "Late" }).expect(403);
  await h.get(g.draft).expect(403);
  const history = await api()
    .get(g.path + "/audit")
    .expect(200);
  const stored = await pool.query(
    "select before_data, after_data, reason from audit_events where target_id=$1",
    [g.id],
  );
  expect(JSON.stringify(stored.rows)).not.toMatch(/Updated|finished|Bag/);
  expect(history.body.data).toHaveLength(5);
  expect(history.body.data).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        actorId: helper.id,
        action: "draft.updated",
        before: expect.objectContaining({ name: "Bag" }),
        after: expect.objectContaining({ name: "Updated" }),
      }),
      expect.objectContaining({ reason: "finished" }),
    ]),
  );
  expect(history.text).not.toContain(g.token);
});
it("expires active grants and checks continued owner membership", async () => {
  const g = await invite();
  await g.accept().expect(200);
  await pool.query(
    "update delegations set expires_at=now()-interval '1 second' where id=$1",
    [g.id],
  );
  await api(helper).get(g.draft).expect(403);
  await api(helper)
    .patch(g.draft, { revision: 1, name: "blocked" })
    .expect(403);
  const next = await invite();
  await next.accept().expect(200);
  await pool.query("update memberships set role='staff' where user_id=$1", [
    owner.id,
  ]);
  try {
    await api(helper).get(next.draft).expect(403);
  } finally {
    await pool.query("update memberships set role='owner' where user_id=$1", [
      owner.id,
    ]);
  }
});
it("closes grants on owner review of the latest revision and retains history", async () => {
  const g = await invite();
  await g.accept().expect(200);
  await api(helper)
    .patch(g.draft, { revision: 1, alt: "Blue bag" })
    .expect(200);
  await api()
    .post(g.draft + "/complete", { revision: 1 })
    .expect(409);
  await api()
    .post(g.draft + "/complete", { revision: 2 })
    .expect(200);
  await api(helper).get(g.draft).expect(403);
  await api().get(g.draft).expect(200);
  expect((await api().get(g.path)).body.data.status).toBe("completed");
  await api()
    .get(g.path + "/audit")
    .expect(200);
});
it("keeps simple mode private and leaves the draft untouched", async () => {
  const path = drafts + (await createDraft());
  const initial = (await api().get(path)).body.data;
  const save = (simple: boolean) =>
    request(app.getHttpServer())
      .put("/api/seller/preferences")
      .set("Authorization", "Bearer " + owner.token)
      .send({ simple })
      .expect(200);
  await save(true);
  expect((await api().get("seller/preferences")).body.data.simple).toBe(true);
  expect((await api(helper).get("seller/preferences")).body.data.simple).toBe(
    false,
  );
  await save(false);
  expect((await api().get(path)).body.data).toEqual(initial);
});
it("isolates tickets and keeps a text-only history of status changes", async () => {
  const id = randomUUID();
  const base = "seller/tickets";
  const path = base + "/" + id;
  const desk = "support/tickets/" + id;
  const entry = { id, storeId, category: "Draft", description: "Cannot save" };
  await api().post(base, entry).expect(201);
  await api().post(base, entry).expect(409);
  await api(helper)
    .post(base, { ...entry, id: randomUUID() })
    .expect(403);
  await api(other).get(path).expect(403);
  await api(other).get(desk).expect(403);
  expect((await api().get(base)).body.data).toHaveLength(1);
  expect((await api(other).get(base)).body.data).toHaveLength(0);
  await api()
    .get(base + "?limit=101")
    .expect(400);
  const message = {
    id: randomUUID(),
    message: "Check revision",
    status: "answered",
  };
  await api()
    .post(path + "/messages", message)
    .expect(400);
  await api()
    .post(desk + "/messages", message)
    .expect(403);
  await api(agent).get(desk).expect(200);
  await api(agent)
    .post(desk + "/messages", message)
    .expect(201);
  const followUp = { id: randomUUID(), message: "Resolved" };
  await api(helper)
    .post(path + "/messages", followUp)
    .expect(403);
  await api()
    .post(path + "/messages", followUp)
    .expect(201);
  await api()
    .post(path + "/messages", followUp)
    .expect(409);
  await api(agent)
    .post(desk + "/messages", {
      id: randomUUID(),
      message: "Thanks",
      status: "closed",
    })
    .expect(201);
  await api()
    .post(path + "/messages", { ...followUp, id: randomUUID() })
    .expect(409);
  const thread = await api().get(path).expect(200);
  expect(thread.body.data.status).toBe("closed");
  expect(
    thread.body.data.messages.map((r: { status: string }) => r.status),
  ).toEqual(["answered", "open", "closed"]);
});
it("documents the invitation contract in OpenAPI", async () => {
  const docs = await request(app.getHttpServer()).get("/docs-json").expect(200);
  const body = docs.body.paths["/api/seller/delegations"].post.requestBody;
  expect(body.content["application/json"].schema.required).toContain("email");
});
