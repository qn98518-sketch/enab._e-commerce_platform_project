import { randomUUID } from "node:crypto";
import { commerce } from "./commerce";

const { s, pool, api } = commerce();
const endpoint = "buyer/orders";
const price = 150_000;

function order(
  lines: { skuId: string; quantity: number }[] = [
    { skuId: s.skuId, quantity: 1 },
  ],
) {
  return {
    storeId: s.storeId,
    recipient: "Sample buyer",
    deliveryAddress: "Sample address",
    lines,
  };
}

const place = (
  person = s.buyer,
  body: object = order(),
  key: string = randomUUID(),
) => api(person).post(endpoint, body).set("Idempotency-Key", key);
const cancel = (id: string, person = s.buyer) =>
  api(person).post(endpoint + "/" + id + "/cancel");

async function setStock(stock: number) {
  await pool.query("update skus set stock=$1, unit_price=$2 where id=$3", [
    stock,
    price,
    s.skuId,
  ]);
}

async function stock() {
  const { rows } = await pool.query<{ stock: number }>(
    "select stock from skus where id=$1",
    [s.skuId],
  );
  return rows[0]?.stock;
}

async function orderCount() {
  const { rows } = await pool.query<{ count: number }>(
    "select count(*)::int as count from seller_orders where store_id=$1",
    [s.storeId],
  );
  return rows[0]?.count;
}

it("denies unrelated buyer and seller access and rejects a SKU from a different shop", async () => {
  await setStock(2);
  const inventory = "seller/inventory/" + s.skuId;
  await api().get(inventory).set("X-Store-Id", s.storeId).expect(200);
  await api(s.other).get(inventory).set("X-Store-Id", s.storeId).expect(403);
  await api(s.other)
    .get(endpoint + "/" + s.orderId)
    .expect(403);
  await cancel(s.orderId, s.other).expect(403);

  const otherStore = randomUUID();
  const otherSku = randomUUID();
  await pool.query("insert into stores(id,name) values($1,'Other shop')", [
    otherStore,
  ]);
  try {
    await pool.query(
      "insert into skus(id,store_id,product_id,name,stock,unit_price) values($1,$2,'other','Other SKU',1,$3)",
      [otherSku, otherStore, price],
    );
    const before = await orderCount();
    await place(
      s.buyer,
      order([
        { skuId: s.skuId, quantity: 1 },
        { skuId: otherSku, quantity: 1 },
      ]),
    ).expect(403);
    expect(await stock()).toBe(2);
    expect(await orderCount()).toBe(before);
    const { rows } = await pool.query<{ stock: number }>(
      "select stock from skus where id=$1",
      [otherSku],
    );
    expect(rows[0]?.stock).toBe(1);
  } finally {
    await pool.query("delete from skus where store_id=$1", [otherStore]);
    await pool.query("delete from stores where id=$1", [otherStore]);
  }
});

it("reserves the last SKU for one buyer and restores it exactly once on cancellation", async () => {
  await setStock(1);
  const before = await orderCount();
  const attempts = await Promise.all([place(), place(s.other)]);
  expect(attempts.map((response) => response.status).sort()).toEqual([
    201, 409,
  ]);
  const winnerIndex = attempts.findIndex((response) => response.status === 201);
  const winner = winnerIndex === 0 ? s.buyer : s.other;
  const loser = winnerIndex === 0 ? s.other : s.buyer;
  const saved = attempts[winnerIndex]?.body.data;
  expect(saved).toMatchObject({
    id: expect.any(String),
    status: "pending",
    total: price,
  });
  expect(await stock()).toBe(0);
  expect(await orderCount()).toBe((before ?? 0) + 1);
  const { rows } = await pool.query<{ sku_id: string; quantity: number }>(
    "select sku_id,quantity from order_lines where order_id=$1",
    [saved.id],
  );
  expect(rows).toEqual([{ sku_id: s.skuId, quantity: 1 }]);

  const path = endpoint + "/" + saved.id;
  const found = await api(winner).get(path).expect(200);
  expect(found.body.data).toMatchObject(saved);
  await api(loser).get(path).expect(403);
  await cancel(saved.id, loser).expect(403);
  const cancellations = await Promise.all([
    cancel(saved.id, winner).expect(201),
    cancel(saved.id, winner).expect(201),
  ]);
  for (const response of cancellations) {
    expect(response.body.data).toMatchObject({
      id: saved.id,
      status: "cancelled",
      total: price,
    });
  }
  expect(await stock()).toBe(1);
});

it("rolls back the whole order when a second SKU is unavailable", async () => {
  await setStock(3);
  const unavailable = "ffffffff-ffff-4fff-bfff-ffffffffffff";
  await pool.query(
    "insert into skus(id,store_id,product_id,name,stock,unit_price) values($1,$2,'empty','Unavailable SKU',0,$3)",
    [unavailable, s.storeId, price],
  );
  try {
    const before = await orderCount();
    await place(
      s.buyer,
      order([
        { skuId: s.skuId, quantity: 1 },
        { skuId: unavailable, quantity: 1 },
      ]),
    ).expect(409);
    expect(await stock()).toBe(3);
    expect(await orderCount()).toBe(before);
  } finally {
    await pool.query("delete from skus where id=$1", [unavailable]);
  }
});

it("uses the stored price and returns the same order on a repeated request", async () => {
  await setStock(10);
  const key = randomUUID();
  const body = order([{ skuId: s.skuId, quantity: 2 }]);
  const before = await orderCount();

  await place(s.buyer, { ...body, total: 1 }).expect(400);
  await place(s.buyer, {
    ...body,
    lines: [{ skuId: s.skuId, quantity: 2, unitPrice: 1 }],
  }).expect(400);
  await place(s.buyer, body, "invalid-key").expect(400);
  expect(await stock()).toBe(10);
  expect(await orderCount()).toBe(before);

  const responses = await Promise.all([
    place(s.buyer, body, key).expect(201),
    place(s.buyer, body, key).expect(201),
  ]);
  const saved = responses[0]?.body.data;
  expect(saved).toMatchObject({ id: expect.any(String), total: price * 2 });
  expect(responses[1]?.body.data).toEqual(saved);
  await place(
    s.buyer,
    { ...body, recipient: "Different recipient" },
    key,
  ).expect(409);
  expect(await stock()).toBe(8);
  expect(await orderCount()).toBe((before ?? 0) + 1);
});

it("rejects disabled shops, unpriced SKUs, duplicates and cancelled retries without stock changes", async () => {
  await setStock(3);
  await pool.query("update stores set sales_enabled=false where id=$1", [
    s.storeId,
  ]);
  await place().expect(403);
  await pool.query("update stores set sales_enabled=true where id=$1", [
    s.storeId,
  ]);
  await pool.query("update skus set unit_price=null where id=$1", [s.skuId]);
  await place().expect(409);
  expect(await stock()).toBe(3);
  await setStock(3);
  await place(
    s.buyer,
    order([
      { skuId: s.skuId, quantity: 1 },
      { skuId: s.skuId.toUpperCase(), quantity: 1 },
    ]),
  ).expect(400);
  const key = randomUUID();
  const placed = await place(s.buyer, order(), key).expect(201);
  for (let i = 0; i < 10; i++) {
    const retry = await place(s.buyer, order(), key).expect(201);
    expect(retry.body.data.id).toBe(placed.body.data.id);
  }
  expect(await stock()).toBe(2);
  await cancel(placed.body.data.id).expect(201);
  const repeat = await place(s.buyer, order(), key).expect(201);
  expect(repeat.body.data.status).toBe("cancelled");
  expect(await stock()).toBe(3);
});
