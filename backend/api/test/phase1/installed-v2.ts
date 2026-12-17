import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { ConflictException, ForbiddenException } from "@nestjs/common";
import { phase1Pool } from "../../src/database/phase1/connection";
import { editListing } from "../../src/catalog/phase1";
import { sendMessage, recentMessages } from "../../src/support/phase1";
import { requireDemoDatabase } from "../../src/database/database";

test("supplied PostgreSQL 2.0 schema with restricted runtime", async (t) => {
  const url = new URL(process.env.ENAB_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.ok(["/enab_v2_test", "/enab_upgrade_test"].includes(url.pathname));
  assert.equal(process.env.ENAB_SCHEMA_VERSION, "2.0");
  const admin = new Pool({
    host: url.hostname,
    port: Number(url.port),
    database: url.pathname.slice(1),
    user: "enab_owner",
    password: process.env.PGPASSWORD,
  });
  const runtime = phase1Pool();
  t.after(async () => {
    await runtime.end();
    await admin.end();
  });
  await assert.rejects(requireDemoDatabase(admin), /enab schema/);
  const [
    owner,
    buyer,
    stranger,
    shop,
    product,
    listingId,
    category,
    conversation,
  ] = Array.from({ length: 8 }, () => randomUUID());
  const identity = (subject: string) => ({
    issuer: "legacy",
    subject,
    expiresAt: new Date(Date.now() + 60000),
  });
  for (const id of [owner, buyer, stranger])
    await admin.query(
      "INSERT INTO enab.account(id,auth_subject,email,display_name) VALUES ($1,$2,$3,'Example')",
      [id, id, id + "@example.invalid"],
    );
  await admin.query(
    `WITH a AS (INSERT INTO enab.application(applicant_id,subject_type,legal_name,status) VALUES ($1,'individual','Example','approved') RETURNING id)
 INSERT INTO enab.shop(id,owner_id,application_id,name,status) SELECT $2,$1,id,'Example','active' FROM a`,
    [owner, shop],
  );
  await admin.query(
    "INSERT INTO enab.category(id,name) VALUES ($1,'Example')",
    [category],
  );
  await admin.query(
    "INSERT INTO enab.product(id,shop_id,category_id) VALUES ($1,$2,$3)",
    [product, shop, category],
  );
  await admin.query(
    "INSERT INTO enab.listing(id,product_id,version) VALUES ($1,$2,1)",
    [listingId, product],
  );
  await admin.query(
    "INSERT INTO enab.conversation(id,buyer_id,shop_id) VALUES ($1,$2,$3)",
    [conversation, buyer, shop],
  );
  const edit = {
    listingId,
    revision: 0,
    title: "Test",
    description: "Draft",
    origin: "VN",
    attributes: { color: "Blue" },
  };
  await assert.rejects(
    editListing(runtime, identity(stranger), edit),
    ForbiddenException,
  );
  assert.equal((await editListing(runtime, identity(owner), edit)).revision, 1);
  await assert.rejects(
    editListing(runtime, identity(owner), edit),
    ConflictException,
  );
  assert.equal(
    (
      await admin.query(
        "SELECT actor_id FROM enab.audit_event WHERE entity_id=$1",
        [listingId],
      )
    ).rows[0].actor_id,
    owner,
  );
  const input = { conversation, body: "Sample", clientKey: randomUUID() };
  const ids = await Promise.all(
    [1, 2].map(() => sendMessage(runtime, identity(buyer), input)),
  );
  assert.equal(ids[0], ids[1]);
  await assert.rejects(
    sendMessage(runtime, identity(buyer), { ...input, body: "Different" }),
    ConflictException,
  );
  assert.equal(
    (await recentMessages(runtime, identity(owner), conversation)).length,
    1,
  );
  await assert.rejects(
    recentMessages(runtime, identity(stranger), conversation),
    ForbiddenException,
  );
  await admin.query("UPDATE enab.shop SET status='suspended' WHERE id=$1", [
    shop,
  ]);
  await assert.rejects(
    recentMessages(runtime, identity(owner), conversation),
    ForbiddenException,
  );
  await admin.query("UPDATE enab.account SET status='locked' WHERE id=$1", [
    buyer,
  ]);
  await assert.rejects(
    recentMessages(runtime, identity(buyer), conversation),
    ForbiddenException,
  );
  for (const sql of [
    "UPDATE enab.sku SET stock=0 WHERE false",
    "UPDATE enab.account SET status='active' WHERE false",
    "UPDATE enab.account_identity SET disabled_at=NULL WHERE false",
    "UPDATE enab.conversation SET buyer_id=NULL WHERE false",
  ]) {
    await assert.rejects(runtime.query(sql), { code: "42501" });
  }
});
