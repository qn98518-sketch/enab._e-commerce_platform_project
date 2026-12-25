import { Logger } from "@nestjs/common";
import request from "supertest";
import { io } from "socket.io-client";
import { createApp } from "../src/bootstrap";
import { commerce } from "./commerce";

const priorLimit = process.env.AUTH_FAILURE_LIMIT;
beforeAll(() => {
  process.env.AUTH_FAILURE_LIMIT = "4";
});
afterAll(() => {
  if (priorLimit === undefined) delete process.env.AUTH_FAILURE_LIMIT;
  else process.env.AUTH_FAILURE_LIMIT = priorLimit;
});

const { app, s, api, pool } = commerce();

it("requires store membership and rejects a session expired by the database clock", async () => {
  const access = "stores/" + s.storeId + "/access";
  await api().get(access).expect(200);
  await api(s.other).get(access).expect(403);

  await pool.query(
    "update local_sessions set expires_at = now() - interval '1 second' where user_id = $1",
    [s.other.id],
  );
  await api(s.other).get(access).expect(401);
});

it("revokes HTTP and already-connected socket access using the same session", async () => {
  await app().listen(0, "127.0.0.1");
  const url = await app().getUrl();
  const client = io(url, {
    auth: { token: s.buyer.token },
    transports: ["websocket"],
    reconnection: false,
  });
  try {
    await new Promise<void>((resolve, reject) => {
      client.once("connect", resolve);
      client.once("connect_error", reject);
    });
    const disconnected = new Promise<void>((resolve) =>
      client.once("disconnect", () => resolve()),
    );
    const response = await request(url)
      .delete("/api/me/session")
      .set("Authorization", "Bearer " + s.buyer.token)
      .expect(200);
    await disconnected;
    await api(s.buyer).get("me").expect(401);
    await api().get("me").expect(200);
    const audit = await pool.query(
      "select request_id from audit_events where actor_id = $1 and action = 'session.revoked'",
      [s.buyer.id],
    );
    expect(audit.rows).toEqual([
      { request_id: response.headers["x-request-id"] },
    ]);
  } finally {
    client.close();
  }
});

it("logs a sanitized throttle event and does not trust forwarded IPs", async () => {
  const warn = jest
    .spyOn(Logger.prototype, "warn")
    .mockImplementation(() => {});
  const isolated = await createApp();
  await isolated.init();
  const client = request(isolated.getHttpServer());
  try {
    for (let i = 1; i <= 4; i++)
      await client
        .get("/api/me")
        .set("Authorization", "Bearer " + String(i).repeat(64))
        .set("X-Forwarded-For", "192.0.2." + i)
        .expect(401);
    const response = await client
      .get("/api/me")
      .set("Authorization", "Bearer " + "3".repeat(64))
      .set("X-Forwarded-For", "192.0.2.3")
      .expect(429);
    expect(warn).toHaveBeenCalledWith({
      event: "session.auth_limited",
      requestId: response.headers["x-request-id"],
    });
  } finally {
    warn.mockRestore();
    await isolated.close();
  }
});
