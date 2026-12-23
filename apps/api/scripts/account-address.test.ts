import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpException } from "@nestjs/common";
import type { Pool } from "pg";
import type { AuthRequest } from "../src/auth-context";
import { accountController } from "../src/account";
import { CommerceService } from "../src/commerce";
const actor = "00000000-0000-4000-8000-000000000001",
  id = "00000000-0000-4000-8000-000000000002";
const input = {
  recipient: "Người mua",
  phone: "0900000000",
  city: "Hà Nội",
  ward: "Phường A",
  detail: "12 Đường B",
  isDefault: false,
};
const request = { auth: { id: actor } } as AuthRequest;
function fixture(foreign = false) {
  const calls: { sql: string; args: unknown[] }[] = [];
  const c = {
    async query(sql: string, args: unknown[] = []) {
      calls.push({ sql, args });
      const rows = sql.startsWith("SELECT id FROM enab.account")
        ? [{ id: actor }]
        : sql.startsWith("SELECT count(*)")
          ? [{ n: 0 }]
          : sql.startsWith("SELECT id FROM enab.address")
            ? foreign
              ? []
              : [{ id }]
            : sql.startsWith("INSERT INTO enab.address")
              ? [{ id }]
              : sql.startsWith("DELETE FROM enab.address")
                ? foreign
                  ? []
                  : [{ id }]
                : [];
      return { rows, rowCount: rows.length };
    },
    release() {},
  };
  const pool = { connect: async () => c } as unknown as Pool;
  return { calls, controller: new (accountController(pool))() };
}
test("address creation persists ward and honors an unchecked default option even for the first address", async () => {
  const f = fixture();
  await f.controller.add(request, input);
  const write = f.calls.find((q) =>
    q.sql.startsWith("INSERT INTO enab.address"),
  );
  assert.ok(write?.sql.includes("ward_name"));
  assert.equal(write?.args[8], input.ward);
  assert.equal(write?.args[7], false);
  assert.equal(
    f.calls.some((q) => q.sql.startsWith("UPDATE enab.address SET is_default")),
    false,
  );
  assert.equal(f.calls.at(-1)?.sql, "COMMIT");
});
test("missing ward is rejected at the API boundary before any DB work", async () => {
  const f = fixture();
  const { ward, ...missing } = input;
  await assert.rejects(
    f.controller.add(request, missing),
    (e: unknown) =>
      e instanceof HttpException &&
      e.getStatus() === 400 &&
      JSON.stringify(e.getResponse()).includes("ward"),
  );
  assert.equal(f.calls.length, 0);
});
test("updates remain owner-scoped and do not rewrite historical orders", async () => {
  const f = fixture();
  await f.controller.updateAddress(request, id, { ...input, isDefault: true });
  const update = f.calls.find((q) =>
    q.sql.startsWith("UPDATE enab.address SET recipient="),
  );
  assert.ok(update?.sql.includes("account_id=$2"));
  assert.deepEqual(update?.args.slice(0, 2), [id, actor]);
  assert.equal(update?.args[9], input.ward);
  assert.equal(
    f.calls.some((q) =>
      /UPDATE enab.sales_order|DELETE FROM enab.sales_order/.test(q.sql),
    ),
    false,
  );
});
test("foreign address update/delete returns 404 and rolls back", async () => {
  for (const operation of ["update", "delete"]) {
    const f = fixture(true);
    await assert.rejects(
      operation === "update"
        ? f.controller.updateAddress(request, id, input)
        : f.controller.removeAddress(request, id),
      (e: unknown) => e instanceof HttpException && e.getStatus() === 404,
    );
    assert.equal(f.calls.at(-1)?.sql, "ROLLBACK");
  }
});
test("quote rechecks ward as well as the other fields against the actor-owned address", async () => {
  const calls: { sql: string; args: unknown[] }[] = [];
  const c = {
    async query(sql: string, args: unknown[] = []) {
      calls.push({ sql, args });
      const rows = sql.startsWith("SELECT id FROM enab.account")
        ? [{ id: actor }]
        : sql.startsWith("SELECT recipient,phone,city,detail")
          ? [{ ...input, ward: "Old ward" }]
          : [];
      return { rows, rowCount: rows.length };
    },
    release() {},
  };
  const service = new CommerceService({
    connect: async () => c,
  } as unknown as Pool);
  await assert.rejects(
    service.preview(actor, {
      source: "buy_now",
      items: [{ skuId: id, quantity: 1 }],
      recipient: {
        name: input.recipient,
        phone: input.phone,
        city: input.city,
        ward: input.ward,
        address: input.detail,
      },
      addressId: id,
      delivery: "standard",
      method: "cod",
    }),
    (e: unknown) =>
      e instanceof HttpException &&
      e.getStatus() === 409 &&
      JSON.stringify(e.getResponse()).includes("ADDRESS_CHANGED"),
  );
  const read = calls.find((q) =>
    q.sql.startsWith("SELECT recipient,phone,city,detail"),
  );
  assert.deepEqual(read?.args, [id, actor]);
  assert.equal(
    calls.some((q) => q.sql.startsWith("INSERT")),
    false,
  );
});
