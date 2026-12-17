import request from "supertest";
import { commerce } from "./commerce";

const { s, api, app, pool } = commerce();
const choice = { purpose: "marketing", version: "phase1-demo-1" };
const consents = "me/consents";
const cleanup = "operations/privacy/consents/cleanup";
const retention = (id: string) =>
  "operations/privacy/consents/" + id + "/retention";

function withdraw(person: typeof s.buyer, id: string) {
  return request(app().getHttpServer())
    .delete("/api/" + consents + "/" + id)
    .set("Authorization", "Bearer " + person.token);
}

it("records the policy version and grant and withdrawal times for the authenticated buyer", async () => {
  const list = await api(s.buyer).get(consents).expect(200);
  expect(list.body.data.policies).toEqual([choice]);
  await api(s.buyer)
    .post(consents, { ...choice, version: "unpublished" })
    .expect(409);
  await api(s.buyer)
    .post(consents, { ...choice, userId: s.other.id })
    .expect(400);
  const granted = (await api(s.buyer).post(consents, choice).expect(201)).body
    .data;
  expect(granted).toMatchObject({ ...choice, withdrawnAt: null });
  expect(Number.isFinite(Date.parse(granted.grantedAt))).toBe(true);
  const retry = (await api(s.buyer).post(consents, choice).expect(201)).body
    .data;
  expect(retry.id).toBe(granted.id);
  await withdraw(s.other, granted.id).expect(403);
  const result = (await withdraw(s.buyer, granted.id).expect(200)).body.data;
  expect(Number.isFinite(Date.parse(result.withdrawnAt))).toBe(true);
  expect(Date.parse(result.withdrawnAt)).toBeGreaterThanOrEqual(
    Date.parse(granted.grantedAt),
  );
  expect((await withdraw(s.buyer, granted.id).expect(200)).body.data).toEqual(
    result,
  );
  expect(
    (await api(s.other).get(consents).expect(200)).body.data.entries,
  ).toEqual([]);
});

it("only deletes due approved records while pending records and review holds remain", async () => {
  const cutoff = new Date(Date.now() + 60_000).toISOString();
  const reviewAt = new Date(Date.now() + 3600_000).toISOString();
  const date = () => new Date().toISOString();
  const active = (await api(s.buyer).post(consents, choice).expect(201)).body
    .data;
  const held = (await api(s.other).post(consents, choice).expect(201)).body
    .data;
  await api(s.operations)
    .patch(retention(active.id), { deleteAt: cutoff, hold: null })
    .expect(409);
  await withdraw(s.other, held.id).expect(200);
  const due = (await api(s.other).post(consents, choice).expect(201)).body.data;
  await withdraw(s.other, due.id).expect(200);
  const future = (await api(s.other).post(consents, choice).expect(201)).body
    .data;
  await withdraw(s.other, future.id).expect(200);
  await api(s.owner)
    .patch(retention(due.id), { deleteAt: date(), hold: null })
    .expect(403);
  await api(s.operations)
    .patch(retention(due.id), { deleteAt: date(), hold: null })
    .expect(200);
  await api(s.operations)
    .patch(retention(held.id), {
      deleteAt: date(),
      hold: { reason: "Pending policy review", reviewAt },
    })
    .expect(200);
  await api(s.operations)
    .patch(retention(future.id), { deleteAt: cutoff, hold: null })
    .expect(200);
  await api(s.owner).post(cleanup, { cutoff, dryRun: false }).expect(403);
  await api(s.other).get(retention(held.id)).expect(403);
  const review = await api(s.operations).get(retention(held.id)).expect(200);
  expect(review.body.data.reason).toBe("Pending policy review");
  const saved = await pool.query(
    "select hold_reason from privacy_consents where id=$1",
    [held.id],
  );
  expect(saved.rows[0].hold_reason).not.toContain("Pending policy review");
  const preview = (
    await api(s.operations).post(cleanup, { cutoff }).expect(201)
  ).body.data;
  expect(preview).toEqual({ dryRun: true, eligible: 1 });
  const removed = (
    await api(s.operations).post(cleanup, { cutoff, dryRun: false }).expect(201)
  ).body.data;
  expect(removed).toEqual({ dryRun: false, deleted: 1 });
  expect(
    (
      await api(s.operations)
        .post(cleanup, { cutoff, dryRun: false })
        .expect(201)
    ).body.data.deleted,
  ).toBe(0);
  const data = (await api(s.other).get(consents).expect(200)).body.data;
  expect(data.entries.map(({ id }: { id: string }) => id)).toEqual(
    expect.arrayContaining([held.id, future.id]),
  );
  expect(data.entries.map(({ id }: { id: string }) => id)).not.toContain(
    due.id,
  );
  expect(JSON.stringify(data)).not.toContain("Pending policy review");
  const events = await pool.query(
    "select action, request_id from audit_events where actor_id=$1 and target_type='consent'",
    [s.operations.id],
  );
  expect(events.rows).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        action: "consent.retention_cleanup",
        request_id: expect.any(String),
      }),
    ]),
  );
});
