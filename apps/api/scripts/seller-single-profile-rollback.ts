import "reflect-metadata";
import { applicationFields } from "@enab/shared/workspace";
import { createPool } from "../src/database";
import { WorkspaceContext } from "../src/workspace/context";
import { WorkspaceShops } from "../src/workspace/shops";
import { WorkspaceApplications } from "../src/workspace/applications";
import type { AuthContext } from "../src/auth-context";
import { ConflictException, ForbiddenException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import type { Pool } from "pg";
async function test() {
  const pool = createPool();
  const c = await pool.connect();
  try {
    assert.equal(
      (await c.query("select current_user as role")).rows[0].role,
      "enab_app",
    );
    await c.query("BEGIN");
    const client = {
      async query(sql: string, params?: unknown[]) {
        if (sql.startsWith("BEGIN")) return c.query("SAVEPOINT board_test");
        if (sql === "COMMIT") return c.query("RELEASE SAVEPOINT board_test");
        if (sql === "ROLLBACK") {
          await c.query("ROLLBACK TO SAVEPOINT board_test");
          return c.query("RELEASE SAVEPOINT board_test");
        }
        try {
          return await c.query(sql, params);
        } catch (e) {
          console.error(
            "SQL failed",
            sql.slice(0, 65),
            (e as Error).message.slice(0, 100),
          );
          throw e;
        }
      },
      release() {},
    };
    const ctx = new WorkspaceContext({
      connect: async () => client,
    } as unknown as Pool);
    const mockId = randomUUID();
    const service = new WorkspaceShops(ctx, (() => ({
      auth: {
        signInWithPassword: async () => ({ data: { user: { id: mockId } } }),
        signOut: async () => ({}),
      },
    })) as any);
    const apps = new WorkspaceApplications(ctx);
    const shops = (
      await c.query(
        "select id,owner_id from enab.shop where status='active' order by published_at",
      )
    ).rows;
    const auth = (id: string) =>
      ({
        id,
        expiresAt: new Date(Date.now() + 600000).toISOString(),
        user: { id: mockId, email: "mock@example.invalid" },
      }) as AuthContext;
    const transferred = (
      await c.query(
        "select a.id,a.applicant_id,a.subject_type from enab.application a join enab.shop s on s.application_id=a.id where s.status='pending' and a.status='needs_info' and a.retired_at is null",
      )
    ).rows;
    for (const item of transferred) {
      const list = await apps.list(item.applicant_id, true);
      assert.equal(list.length, 1);
      const app = list[0];
      const fields = applicationFields.parse({
        ...app.details,
        sellerType: app.seller_type,
      });
      assert.equal(fields.sellerType, item.subject_type);
      assert.equal((await apps.evidence(item.applicant_id, app.id)).length, 0);
      const saved = await apps.update(item.applicant_id, app.id, {
        ...fields,
        revision: app.revision,
      });
      assert.equal(saved.id, item.id);
      console.log(
        "Transferred profile loads and saves without old documents PASS",
        item.subject_type,
      );
    }
    const [primary] = shops;
    const blocked = await service.closure(primary.owner_id, primary.id);
    assert.ok(blocked.blockers.some((b) => b.includes("đơn hàng")));
    await assert.rejects(
      () =>
        service.closeShop(auth(primary.owner_id), primary.id, {
          confirmName: blocked.name,
          revision: blocked.revision,
          password: "mock-only",
        }),
      ConflictException,
    );
    const empty = (
      await c.query(
        "select id from enab.account u where status='active' and not exists(select from enab.application a where a.applicant_id=u.id and retired_at is null) order by id limit 1",
      )
    ).rows[0].id;
    await assert.rejects(
      () => service.closure(empty, primary.id),
      ForbiddenException,
    );
    console.log("Open orders and non-owner blocked PASS");
    const draft = {
      sellerType: "organization",
      name: "Temporary QA",
      requestKey: randomUUID(),
    };
    await assert.rejects(
      () => apps.create(primary.owner_id, draft),
      ConflictException,
    );
    const created = await apps.create(empty, draft);
    assert.equal((await apps.create(empty, draft)).id, created.id);
    await assert.rejects(
      () =>
        apps.create(empty, {
          ...draft,
          sellerType: "individual",
          requestKey: randomUUID(),
        }),
      ConflictException,
    );
    await assert.rejects(
      () =>
        apps.update(empty, created.id, {
          name: draft.name,
          sellerType: "individual",
          revision: created.revision,
        }),
      ConflictException,
    );
    console.log("one profile, retry and role immutability PASS");
    for (const shop of shops.slice(1)) {
      const check = await service.closure(shop.owner_id, shop.id);
      if (check.blockers.length) continue;
      await service.closeShop(auth(shop.owner_id), shop.id, {
        confirmName: check.name,
        revision: check.revision,
        password: "mock-only",
      });
      const row = (
        await c.query(
          "select s.status,s.owner_deleted_at,a.retired_at from enab.shop s join enab.application a on a.id=s.application_id where s.id=$1",
          [shop.id],
        )
      ).rows[0];
      assert.ok(
        row.status === "closed" && row.owner_deleted_at && row.retired_at,
      );
      if (!(await apps.list(shop.owner_id, true)).length)
        assert.ok(
          (
            await apps.create(shop.owner_id, {
              ...draft,
              requestKey: randomUUID(),
            })
          ).id,
        );
      console.log("Owner closure and archive PASS");
    }
  } finally {
    await c.query("ROLLBACK");
    c.release();
    await pool.end();
    console.log("ROLLBACK");
  }
}
test().catch((e) => {
  console.error(e.code ?? e.name, String(e.message).slice(0, 160));
  process.exitCode = 1;
});
