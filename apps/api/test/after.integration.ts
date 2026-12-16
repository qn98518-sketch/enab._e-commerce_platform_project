import { randomUUID } from "node:crypto";
function once(socket: ReturnType<typeof io>, event: string): Promise<void> {
  return new Promise((resolve) => socket.once(event, () => resolve()));
}
import { io } from "socket.io-client";
import { commerce } from "./commerce";
const { s, pool, api, app } = commerce();
it("checks eligibility, isolated evidence, approval authority and captured amounts", async () => {
  const path = "local/buyer/returns",
    id = randomUUID(),
    input = {
      id,
      lineId: s.lineId,
      quantity: 2,
      reason: "Damaged",
      evidence: "Private text",
    };
  const detail = "seller/returns/" + id;
  await api(s.buyer).post(path, input).expect(403);
  await pool.query(
    "update seller_orders set status='delivered',captured=1000 where id=$1",
    [s.orderId],
  );
  await api(s.other).post(path, input).expect(403);
  await api(s.buyer)
    .post(path, { ...input, quantity: 3 })
    .expect(409);
  await api(s.buyer).post(path, input).expect(201);
  await api(s.buyer).post(path, input).expect(409);
  await api(s.other).get(detail).expect(403);
  await api()
    .post(detail + "/evidence", { id: randomUUID(), evidence: "Seller note" })
    .expect(201);
  expect((await api().get(detail)).body.data.evidence).toHaveLength(2);
  await api()
    .post(detail + "/respond", { response: "Inspect", dispute: true })
    .expect(201);
  const decision = "local/operations/returns/" + id + "/decision",
    body = { approve: true, reason: "verified" };
  await api().post(decision, body).expect(403);
  await api(s.operations).post(decision, body).expect(409);
  await pool.query("update seller_orders set captured=300000 where id=$1", [
    s.orderId,
  ]);
  await api(s.operations).post(decision, body).expect(201);
  expect((await api().get(detail)).body.data.refund_status).toBe("pending");
  const settle = "local/finance/returns/" + id + "/settle";
  await api().post(settle).expect(403);
  await api(s.finance).post(settle).expect(201);
  await api(s.finance).post(settle).expect(409);
  expect((await api().get(detail)).body.data.refund_status).toBe("paid");
});
it("persists one message, restricts access and read receipts, isolates alerts", async () => {
  const template = { id: randomUUID(), title: "Welcome", body: "Hello" };
  await api().post("seller/quick-replies", template).expect(201);
  const id = (await api().get("seller/conversations")).body.data[0].id;
  const path = "conversations/" + id + "/messages",
    seller = "seller/" + path,
    buyer = "local/buyer/" + path;
  const b = { id: randomUUID(), body: "Hello edited" };
  await api(s.other).get(seller).expect(403);
  await api(s.other).post(buyer, b).expect(403);
  await api()
    .post(seller, { ...b, body: " " })
    .expect(400);
  await api().post(seller, b).expect(201);
  await api().post(seller, b).expect(201);
  await api()
    .post(seller, { ...b, body: "other" })
    .expect(409);
  expect((await api(s.buyer).get(buyer)).body.data).toHaveLength(1);
  expect((await api().patch(seller + "/read")).body.data.changed).toBe(0);
  expect((await api(s.buyer).patch(buyer + "/read")).body.data.changed).toBe(1);
  await api(s.buyer)
    .post(buyer, { ...b, id: randomUUID() })
    .expect(201);
  const url = "seller/notifications";
  const notice = (await api().get(url)).body.data;
  expect(
    notice.items.some((item: { kind: string }) => item.kind === "message"),
  ).toBe(true);
  const read = url + "/" + notice.items[0].id + "/read";
  await api(s.other).patch(read).expect(403);
  await api().patch(read).expect(200);
  await api().patch(read).expect(200);
  expect((await api().get(url)).body.data.unread).toBe(notice.unread - 1);
  await api()
    .post(url + "/read-all")
    .expect(201);
  expect((await api().get(url)).body.data.unread).toBe(0);
});
it("authenticates live signals and disconnects revoked listeners", async () => {
  await app().listen(0, "127.0.0.1");
  const url = await app().getUrl();
  const connect = (token: string) =>
    io(url, {
      auth: { token },
      transports: ["websocket"],
      reconnection: false,
      forceNew: true,
    });
  const bad = connect("invalid"),
    socket = connect(s.buyer.token);
  try {
    await Promise.all([once(bad, "connect_error"), once(socket, "connect")]);
    const id = (await api().get("seller/conversations")).body.data[0].id;
    const send = () =>
      api()
        .post("seller/conversations/" + id + "/messages", {
          id: randomUUID(),
          body: "ping",
        })
        .expect(201);
    const changed = once(socket, "inbox.changed");
    await send();
    await changed;
    await pool.query(
      "update local_sessions set revoked_at=now() where user_id=$1",
      [s.buyer.id],
    );
    const disconnected = once(socket, "disconnect");
    await send();
    await disconnected;
  } finally {
    bad.close();
    socket.close();
  }
}, 10000);
