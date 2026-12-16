import "reflect-metadata";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import {
  ForbiddenException,
  ConflictException,
  UnauthorizedException,
} from "@nestjs/common";
import { requireDemoDatabase } from "../../src/database/database";
import { phase1Pool } from "../../src/database/phase1/connection";
import { withActor } from "../../src/database/phase1/transaction";
import { editListing } from "../../src/catalog/phase1";
import { sendMessage, recentMessages } from "../../src/support/phase1";

test("PostgreSQL 2.1 isolation and workflow fixture", async (t) => {
  const port = Number(process.env.ENAB_TEST_PORT);
  assert.ok(
    Number.isInteger(port) && port >= 1024 && port <= 65535,
    "Set ENAB_TEST_PORT on a disposable local cluster",
  );
  const admin = new Pool({
    host: "127.0.0.1",
    port,
    database: "enab_phase1_test",
    user: "postgres",
    password: process.env.ENAB_TEST_PASSWORD,
  });
  const role = "lam_test_" + randomBytes(8).toString("hex");
  const password = randomBytes(20).toString("hex");
  const env = {
    ENAB_DATABASE_URL:
      "postgres://" +
      role +
      ":" +
      password +
      "@127.0.0.1:" +
      port +
      "/enab_phase1_test",
  };
  const runtime = phase1Pool(env);
  t.after(async () => {
    await runtime.end();
    await admin.end();
  });
  const empty = await admin.query(
    "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('information_schema','pg_catalog')",
  );
  assert.equal(empty.rows[0].count, "0", "Create a fresh empty test database");
  await admin.query(readFileSync("test/phase1/fixture.sql", "utf8"));
  await admin.query(`CREATE ROLE ${role} LOGIN PASSWORD '${password}';
    GRANT USAGE ON SCHEMA enab TO ${role};
    GRANT SELECT ON ALL TABLES IN SCHEMA enab TO ${role};
    GRANT UPDATE(status) ON enab.account TO ${role};
    GRANT UPDATE(disabled_at) ON enab.account_identity TO ${role};
    GRANT UPDATE(sku_id) ON enab.conversation TO ${role};
    GRANT UPDATE(title,description,origin,attributes,revision,updated_by,updated_at) ON enab.listing TO ${role};
    GRANT INSERT ON enab.audit_event,enab.message TO ${role}`);
  const [buyer, staff, other, shop, product, listingId, conversation] =
    Array.from({ length: 7 }, () => randomUUID());
  const identity = (subject: string) => ({
    issuer: "fixture",
    subject,
    expiresAt: new Date(Date.now() + 60000),
  });
  for (const id of [buyer, staff, other]) {
    await admin.query("INSERT INTO enab.account VALUES ($1,'active',NULL)", [
      id,
    ]);
    await admin.query(
      "INSERT INTO enab.account_identity VALUES ($1,'fixture',$1::uuid::text,NULL)",
      [id],
    );
  }
  await admin.query(
    "INSERT INTO enab.conversation(id,buyer_id,shop_id) VALUES ($1,$2,$3)",
    [conversation, buyer, shop],
  );
  await admin.query("INSERT INTO enab.product VALUES ($1,$2)", [product, shop]);
  await admin.query(
    `INSERT INTO enab.listing(id,product_id,status,revision,attributes) VALUES ($1,$2,'draft',1,'{"step":2}')`,
    [listingId, product],
  );
  await admin.query(
    "INSERT INTO enab.test_permission VALUES ($1,'inbox.reply',$2),($1,'catalog.edit',$2),($3,'inbox.reply',gen_random_uuid())",
    [staff, shop, other],
  );
  await t.test(
    "reject demo crossover, privileged logins and direct stock grants",
    async () => {
      assert.throws(() => phase1Pool({ ...env, ENAB_DEMO_MODE: "1" }));
      await assert.rejects(requireDemoDatabase(admin), /enab schema/);
      await assert.rejects(
        withActor(admin, identity(buyer), async () => true),
        /restricted/,
      );
      await admin.query("GRANT UPDATE(stock) ON enab.sku TO " + role);
      await assert.rejects(
        withActor(runtime, identity(buyer), async () => true),
        /restricted/,
      );
      await admin.query("REVOKE UPDATE(stock) ON enab.sku FROM " + role);
    },
  );
  await t.test("reject expired and disabled identities", async () => {
    await assert.rejects(
      withActor(
        runtime,
        { ...identity(buyer), expiresAt: new Date(0) },
        async () => true,
      ),
      UnauthorizedException,
    );
    await admin.query(
      "UPDATE enab.account_identity SET disabled_at=now() WHERE account_id=$1",
      [other],
    );
    await assert.rejects(
      withActor(runtime, identity(other), async () => true),
      ForbiddenException,
    );
    await admin.query("UPDATE enab.account_identity SET disabled_at=NULL");
  });
  await t.test("roll back errors and clear actor on release", async () => {
    await assert.rejects(
      withActor(runtime, identity(staff), async (db) => {
        await db.query("UPDATE enab.listing SET revision=99");
        throw new Error("abort");
      }),
      /abort/,
    );
    const check = await runtime.query(
      "SELECT revision,nullif(current_setting('enab.actor_id',true),'') AS actor FROM enab.listing",
    );
    assert.deepEqual(check.rows, [{ revision: 1, actor: null }]);
  });
  await t.test(
    "one winner for simultaneous draft writes, expired helpers denied",
    async () => {
      const draft = {
        listingId,
        revision: 1,
        title: "Sample",
        description: "Copy",
        origin: "VN",
        attributes: { material: "linen" },
      };
      await assert.rejects(
        editListing(runtime, identity(other), draft),
        ForbiddenException,
      );
      const results = await Promise.allSettled(
        [1, 2].map(() => editListing(runtime, identity(staff), draft)),
      );
      assert.equal(
        results.filter((r) => r.status === "fulfilled").length,
        1,
        JSON.stringify(results),
      );
      assert.ok(
        results.some(
          (r) =>
            r.status === "rejected" && r.reason instanceof ConflictException,
        ),
      );
      await admin.query(
        "INSERT INTO enab.test_grant VALUES ($1,$2,true,now()-interval '1 minute')",
        [other, listingId],
      );
      await assert.rejects(
        editListing(runtime, identity(other), { ...draft, revision: 2 }),
        ForbiddenException,
      );
      await admin.query(
        "UPDATE enab.test_grant SET expires_at=now()+interval '1 minute'",
      );
      await editListing(runtime, identity(other), { ...draft, revision: 2 });
      assert.equal(
        (await admin.query("SELECT * FROM enab.audit_event")).rowCount,
        2,
      );
      assert.equal(
        (await admin.query("SELECT attributes FROM enab.listing")).rows[0]
          .attributes.step,
        2,
      );
    },
  );
  await t.test(
    "buyer and shop can chat, retries deduplicate, revocation blocks reads and writes",
    async () => {
      const msg = { conversation, clientKey: "sample", body: "Hello" };
      const ids = await Promise.all(
        [1, 2].map(() => sendMessage(runtime, identity(buyer), msg)),
      );
      assert.equal(ids[0], ids[1]);
      await assert.rejects(
        sendMessage(runtime, identity(buyer), { ...msg, body: "changed" }),
        ConflictException,
      );
      assert.equal(
        (await recentMessages(runtime, identity(staff), conversation)).length,
        1,
      );
      await assert.rejects(
        recentMessages(runtime, identity(other), conversation),
        ForbiddenException,
      );
      await admin.query(
        "DELETE FROM enab.test_permission WHERE permission='inbox.reply'",
      );
      await assert.rejects(
        recentMessages(runtime, identity(staff), conversation),
        ForbiddenException,
      );
      await assert.rejects(
        sendMessage(runtime, identity(staff), msg),
        ForbiddenException,
      );
    },
  );
});
