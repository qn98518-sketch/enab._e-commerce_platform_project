import "reflect-metadata";
import test from "node:test";
import assert from "node:assert/strict";
import { shopFields } from "@enab/shared/workspace";
import { WorkspaceShops, shopLimits } from "../src/workspace/shops";
import type { WorkspaceContext } from "../src/workspace/context";
const owner = "00000000-0000-4000-8000-000000000001",
  store = "00000000-0000-4000-8000-000000000002";
const data = {
  name: "Mộc An",
  introduction: "Giới thiệu",
  story: "Câu chuyện",
  logo: "",
  banner: "",
  contact: shopLimits.contact[0],
  shippingPolicy: shopLimits.shippingPolicy[0],
  returnPolicy: shopLimits.returnPolicy[0],
  phone: "0912345678",
  email: "shop@example.com",
  pickupAddress: "Private pickup",
  returnAddress: "Private return",
  policy: "Theo sàn",
};
test("Store ID is not editable and blank name or introduction cannot be submitted", () => {
  assert(shopFields.safeParse(data).success);
  for (const bad of [
    { name: "  " },
    { introduction: " " },
    { shopId: owner },
    { email: "invalid" },
    { story: "x".repeat(4001) },
  ])
    assert(!shopFields.safeParse({ ...data, ...bad }).success);
});
function fixture(publish: boolean) {
  const shop = {
    id: store,
    owner_id: owner,
    workspace_revision: 4,
    pending_revision: 4,
    pending_status: "submitted",
    draft_profile: data,
    pending_profile: {
      ...data,
      publishContact: publish,
      publishStory: publish,
    },
    name: "Published",
  };
  const writes: unknown[][] = [];
  const c = {
    query: async (sql: string, args: unknown[]) => {
      if (sql.startsWith("UPDATE enab.shop")) writes.push(args);
      return {
        rows: sql.startsWith("SELECT * FROM enab.shop") ? [shop] : [],
        rowCount: 0,
      };
    },
  };
  const ctx = {
    tx: async (_: string, work: (c: unknown) => unknown) => work(c),
    id: (id: string) => id,
    shop: async (_: unknown, actor: string, id: string, permission: string) => {
      assert.equal(id, store);
      assert.equal(permission, "shop.edit");
      return shop;
    },
    permission: async () => false,
    require: async () => {},
    audit: async () => {},
    notify: async () => {},
  } as unknown as WorkspaceContext;
  return { api: new WorkspaceShops(ctx), writes };
}
test("review projection omits private addresses, hidden contacts and unsent edits", async () => {
  const { api } = fixture(false);
  const result = await api.profile("reviewer", store);
  assert.equal(result.draft.name, "Published");
  assert.equal(result.pending.pickupAddress, undefined);
  assert.equal(result.pending.email, undefined);
  assert.equal(result.pending.story, undefined);
});
test("only approved, opted-in fields reach public shop data", async () => {
  for (const publish of [false, true]) {
    const { api, writes } = fixture(publish);
    await api.decide("reviewer", store, { revision: 4, action: "approved" });
    assert.equal(writes[0][0], store);
    const publicData = JSON.parse(String(writes[0][5]));
    assert.equal(publicData.story, publish ? data.story : "");
    assert.equal(publicData.phone, publish ? data.phone : "");
    assert.equal(publicData.email, publish ? data.email : "");
    assert(!JSON.stringify(writes).includes("Private"));
  }
});
test("stale approval, self-approval, pending edits and unauthorized pause do not write", async () => {
  const { api, writes } = fixture(true);
  await assert.rejects(
    api.decide(owner, store, { revision: 4, action: "approved" }),
  );
  await assert.rejects(
    api.decide("reviewer", store, { revision: 3, action: "approved" }),
  );
  await assert.rejects(api.save(owner, store, { revision: 4, data }));
  await assert.rejects(
    api.setPause("other", store, { paused: true, reason: "Tạm nghỉ" }),
  );
  assert.equal(writes.length, 0);
  await api.setPause(owner, store, { paused: true, reason: "Tạm nghỉ" });
  assert.deepEqual(writes[0], [store, true]);
});
