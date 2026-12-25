import { randomUUID } from "node:crypto";
import { commerce } from "./commerce";
const { s, pool, api } = commerce();
it("distinguishes missing data, zero sales and completed units", async () => {
  const url = "seller/analytics/products?productId=1";
  await api(s.other).get(url).expect(403);
  expect(
    (await api().get(url + "&from=2099-01-01T00:00:00Z")).body.data.units_sold,
  ).toBeNull();
  expect((await api().get(url)).body.data.units_sold).toBe("0");
  await pool.query("update seller_orders set status='completed' where id=$1", [
    s.orderId,
  ]);
  expect((await api().get(url)).body.data.units_sold).toBe("2");
  const review = (
    await api(s.buyer)
      .post("local/buyer/reviews", {
        body: "Good",
        rating: 4,
        lineId: s.lineId,
      })
      .expect(201)
  ).body.data;
  const path = "seller/reviews/" + review.id + "/reply";
  await api(s.other).post(path, { body: "Thanks" }).expect(403);
  await api().post(path, { body: "Thanks", rating: 5 }).expect(400);
  await api().post(path, { body: "Thanks" }).expect(201);
  expect((await api().get("seller/reviews")).body.data[0]).toMatchObject({
    body: "Good",
    rating: 4,
    reply: "Thanks",
    display_name: null,
  });
});
it("keeps costs independent and checks stale revisions", async () => {
  const url = "seller/finance/",
    id = randomUUID();
  const b = {
    amount: 1000,
    description: "Supplies",
    incurredAt: new Date().toISOString(),
  };
  await api()
    .post(url + "expenses", { ...b, id })
    .expect(201);
  await api()
    .patch(url + "expenses/" + id, { ...b, amount: 3000, revision: 1 })
    .expect(200);
  await api()
    .patch(url + "expenses/" + id, { ...b, revision: 1 })
    .expect(409);
  expect((await api().get(url + "profit")).body.data.estimated_profit).toBe(
    "-3000",
  );
  expect((await api().get(url + "summary")).body.data.net).toBe("0");
});
it("checks dates, SKU ownership and funding and never activates unapproved offers", async () => {
  const url = "seller/promotions",
    id = randomUUID();
  const offer = {
    title: "Winter",
    from: "2098-01-01T00:00:00Z",
    to: "2099-01-01T00:00:00Z",
    budget: 10000,
    percent: 10,
    funding: "seller",
    skus: [s.skuId],
  };
  for (const delta of [
    { funding: "platform" },
    { budget: -1 },
    { from: offer.to },
    { percent: 101 },
  ])
    await api()
      .post(url, { ...offer, ...delta, id })
      .expect(400);
  await api()
    .post(url, { ...offer, id, skus: [randomUUID()] })
    .expect(409);
  await api()
    .post(url, { ...offer, id })
    .expect(201);
  await api()
    .patch(url + "/" + id, { ...offer, revision: 1, percent: 15 })
    .expect(200);
  expect((await api().get(url)).body.data[0].status).toBe("draft");
  await api(s.other)
    .post(url + "/" + id + "/stop")
    .expect(403);
  await api()
    .post(url + "/" + id + "/stop")
    .expect(201);
  await api()
    .patch(url + "/" + id, { ...offer, revision: 3 })
    .expect(409);
});
