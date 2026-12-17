import { randomUUID, randomBytes } from "node:crypto";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { localPool } from "../src/database/database";
import { createApp } from "../src/bootstrap";
import { hashToken } from "../src/auth/session.service";

const owner = localPool(true),
  runtime = localPool();
const user = randomUUID(),
  store = randomUUID(),
  other = randomUUID();
const token = randomBytes(32).toString("hex"),
  expired = randomBytes(32).toString("hex");
const auth = "Bearer " + token;
let app: INestApplication;
beforeAll(async () => {
  await owner.query("insert into users(id) values($1)", [user]);
  await owner.query("insert into stores(id,name) values($1,'one'),($2,'two')", [
    store,
    other,
  ]);
  await owner.query(
    "insert into memberships(user_id,store_id,role) values($1,$2,'owner')",
    [user, store],
  );
  await owner.query(
    "insert into local_sessions(digest,user_id,expires_at) values($1,$3,now()+interval '1 hour'),($2,$3,now()-interval '1 hour')",
    [hashToken(token), hashToken(expired), user],
  );
  app = await createApp();
  await app.init();
});
afterAll(async () => {
  await app?.close();
  try {
    await owner.query("delete from audit_events where actor_id=$1", [user]);
    await owner.query("delete from local_sessions where user_id=$1", [user]);
    await owner.query("delete from memberships where user_id=$1", [user]);
    await owner.query("delete from stores where id in ($1,$2)", [store, other]);
    await owner.query("delete from users where id=$1", [user]);
  } finally {
    await Promise.all([owner.end(), runtime.end()]);
  }
});
it("serves readiness and OpenAPI", async () => {
  const api = request(app.getHttpServer());
  await api.get("/api/health").expect(200).expect("x-request-id", /.+/);
  const docs = await api.get("/docs-json").expect(200);
  expect(docs.body.paths["/api/me"]).toBeDefined();
});
it("rejects missing, invented and expired sessions", async () => {
  for (const header of [
    "",
    "Bearer " + randomBytes(32).toString("hex"),
    "Bearer " + expired,
  ]) {
    await request(app.getHttpServer())
      .get("/api/me")
      .set("Authorization", header)
      .expect(401);
  }
});
it("uses verified identity and does not expose session material", async () => {
  const result = await request(app.getHttpServer())
    .get("/api/me")
    .set("Authorization", auth)
    .expect(200);
  expect(result.body.data).toEqual({ userId: user });
});
it("isolates stores and validates UUIDs", async () => {
  const access = (id: string) =>
    request(app.getHttpServer())
      .get("/api/stores/" + id + "/access")
      .set("Authorization", auth);
  await access(store).expect(200);
  await access(other).expect(403);
  await access("invalid").expect(400);
});
it("prevents runtime modification of audit and role records", async () => {
  await expect(
    runtime.query("update audit_events set reason=null where false"),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(
    runtime.query("delete from audit_events where false"),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(
    runtime.query("delete from memberships where false"),
  ).rejects.toMatchObject({ code: "42501" });
});
it("revokes the session and records exactly one audit event", async () => {
  const api = request(app.getHttpServer());
  const response = await api
    .delete("/api/me/session")
    .set("Authorization", auth)
    .expect(200);
  await api.get("/api/me").set("Authorization", auth).expect(401);
  await api.delete("/api/me/session").set("Authorization", auth).expect(401);
  const events = await owner.query(
    "select action,request_id from audit_events where actor_id=$1",
    [user],
  );
  expect(events.rows).toEqual([
    { action: "session.revoked", request_id: response.headers["x-request-id"] },
  ]);
});

it("limits repeated anonymous authentication attempts", async () => {
  const api = request(app.getHttpServer());
  for (let i = 0; i < 100; i++)
    await api.get("/api/me").expect((res) => {
      if (![401, 429].includes(res.status)) throw Error("unexpected status");
    });
  await api.get("/api/me").expect(429);
}, 15000);
