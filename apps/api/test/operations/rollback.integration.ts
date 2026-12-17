import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import request from "supertest";
import { commerce } from "../commerce";
import { createApp } from "../../src/bootstrap";

// Optional since shallow checkouts may not have the previous commit.
if (process.env.ENAB_TEST_ROLLBACK === "1") {
  const { api, s, pool } = commerce();
  it("reads an old order and a newer draft across app rollback and replays once", async () => {
    const root = mkdtempSync(join(tmpdir(), "enab-rollback-"));
    const baseline = "b97ee3299398ca4c63b347c77a553a9c92e85941";
    try {
      const archive = execFileSync("git", [
        "archive",
        baseline,
        "src",
        "tsconfig.json",
        "tsconfig.build.json",
      ]);
      execFileSync("tar", ["-xf", "-", "-C", root], { input: archive });
      symlinkSync(resolve("node_modules"), join(root, "node_modules"), "dir");
      execFileSync(
        resolve("node_modules/.bin/tsc"),
        ["-p", "tsconfig.build.json"],
        { cwd: root },
      );
      const previous = (await import(join(root, "dist/bootstrap.js"))) as {
        createApp: typeof createApp;
      };
      const old = await previous.createApp();
      await old.init();
      try {
        const legacy = request(old.getHttpServer());
        const key = randomUUID();
        const body = {
          storeId: s.storeId,
          recipient: "Demo",
          deliveryAddress: "Demo address",
          lines: [{ skuId: s.skuId, quantity: 1 }],
        };
        const reserve = () =>
          legacy
            .post("/api/buyer/orders")
            .set("Authorization", "Bearer " + s.buyer.token)
            .set("Idempotency-Key", key)
            .send(body)
            .expect(201);
        const first = await reserve();
        const draft = {
          id: randomUUID(),
          storeId: s.storeId,
          name: "New draft",
        };
        await api().post("seller/drafts", draft).expect(201);
        const current = await api(s.buyer)
          .post("buyer/orders", body)
          .set("Idempotency-Key", key)
          .expect(201);
        expect(current.body.data.id).toBe(first.body.data.id);
        const read = await legacy
          .get("/api/seller/drafts/" + draft.id)
          .set("Authorization", "Bearer " + s.owner.token)
          .expect(200);
        expect(read.body.data).toMatchObject(draft);
        expect((await reserve()).body.data.id).toBe(first.body.data.id);
        expect(
          (await pool.query("select stock from skus where id=$1", [s.skuId]))
            .rows[0].stock,
        ).toBe(9);
      } finally {
        await old.close();
        await pool.query("delete from seller_drafts where store_id=$1", [
          s.storeId,
        ]);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 60000);
} else {
  it.skip("set ENAB_TEST_ROLLBACK=1 with b97ee32 available to test the prior API", () => {});
}
