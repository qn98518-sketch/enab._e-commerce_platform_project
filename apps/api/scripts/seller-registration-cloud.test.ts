// Hosted runtime integration. Every fixture, file, notification and shop ALWAYS rolls back.
// No Auth identity, role, migration, email or external dispatch is created.
import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { HttpException } from "@nestjs/common";
import { createPool } from "../src/database";
import { WorkspaceContext } from "../src/workspace/context";
import { WorkspaceApplications } from "../src/workspace/applications";
const denied = (status: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === status;
let phase = "start";
async function main() {
  const pool = createPool(),
    db = await pool.connect(),
    otherDb = await pool.connect();
  const ids: string[] = [];
  let checks = 0;
  try {
    await db.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    await db.query("SET LOCAL statement_timeout='20s'");
    await otherDb.query("BEGIN");
    const adapter = (connection: typeof db, short = false) => ({
      async query(sql: string, args?: unknown[]) {
        if (sql.startsWith("BEGIN"))
          return connection.query("SAVEPOINT registration_request");
        if (sql === "COMMIT")
          return connection.query("RELEASE SAVEPOINT registration_request");
        if (sql === "ROLLBACK") {
          await connection.query("ROLLBACK TO SAVEPOINT registration_request");
          return connection.query("RELEASE SAVEPOINT registration_request");
        }
        if (short && sql.startsWith("SET LOCAL lock_timeout"))
          return connection.query("SET LOCAL lock_timeout='300ms'");
        return connection.query(sql, args);
      },
      release() {},
    });
    const wrap = (client: ReturnType<typeof adapter>) =>
      ({ connect: async () => client }) as unknown as Pool;
    const ctx = new WorkspaceContext(wrap(adapter(db))),
      api = new WorkspaceApplications(ctx);
    const records = (
      await db.query(
        "SELECT id,email FROM enab.account WHERE lower(email)=ANY($1::text[]) AND status='active'",
        [["qn98518@gmail.com", "quannmth03121@fpt.edu.vn"]],
      )
    ).rows;
    const owner = records.find((r) => r.email === "qn98518@gmail.com")?.id,
      reviewer = records.find(
        (r) => r.email === "quannmth03121@fpt.edu.vn",
      )?.id;
    assert.ok(owner && reviewer);
    const category = (
      await db.query(
        "SELECT name FROM enab.category WHERE active=true ORDER BY id LIMIT 1",
      )
    ).rows[0]?.name;
    assert.ok(category);
    const base = {
      sellerType: "organization",
      name: "ROLLBACK SELLER REGISTRATION",
      description: "Public introduction only",
      registration: "ADMISSION-" + randomUUID(),
      representative: "Người đại diện kiểm thử",
      scope: "sell",
      expires: "2099-01-01",
      contact: {
        fullName: "PRIVATE CONTACT QA",
        phone: "0900000000",
        email: "admission@example.invalid",
        address: "PRIVATE CONTACT ADDRESS",
      },
      business: {
        productTypes: "Sản phẩm đan lát",
        categories: [category],
        hasSoldBefore: false,
      },
      editorStep: 1,
    };
    phase = "create and request/subject deduplication";
    const key = randomUUID();
    let a = await api.create(owner, { ...base, requestKey: key });
    ids.push(a.id);
    assert.equal(a.status, "draft");
    assert.equal(
      (await api.create(owner, { ...base, requestKey: key })).id,
      a.id,
    );
    const same = await api.create(owner, {
      ...base,
      name: "Another display name",
      registration: base.registration.replaceAll("-", "."),
      requestKey: randomUUID(),
    });
    assert.equal(same.id, a.id);
    assert.equal(same.resumed, true);
    checks += 4;
    phase = "private draft and resume";
    await assert.rejects(api.evidence(reviewer, a.id), denied(404));
    a = await api.update(owner, a.id, {
      ...base,
      contact: { ...base.contact, phone: "0911111111" },
      business: {
        ...base.business,
        hasSoldBefore: true,
        channels: ["social", "other"],
        otherChannel: "Livestream",
      },
      editorStep: 3,
      revision: a.revision,
    });
    const restored = (await api.list(owner, true)).find((x) => x.id === a.id)!;
    assert.equal(restored.details.contact.phone, "0911111111");
    assert.equal(restored.details.business.otherChannel, "Livestream");
    assert.equal(restored.details.editorStep, 3);
    checks += 4;
    phase = "evidence binding and submit";
    await assert.rejects(
      api.submit(owner, a.id, { revision: a.revision }),
      denied(409),
    );
    const pdf =
      "data:application/pdf;base64," +
      Buffer.from("%PDF-1.7\nROLLBACK SELLER ONLY").toString("base64");
    for (const purpose of ["identity", "authority"])
      await api.upload(owner, a.id, {
        revision: a.revision,
        purpose,
        filename: purpose + ".pdf",
        content: pdf,
      });
    await api.submit(owner, a.id, { revision: a.revision });
    a = (await api.list(owner, true)).find((x) => x.id === a.id)!;
    assert.equal(a.status, "pending");
    assert.equal(
      (await api.create(owner, { ...base, requestKey: randomUUID() })).id,
      a.id,
    );
    checks += 3;
    phase = "independent review and public privacy";
    await assert.rejects(
      api.decide(owner, a.id, { revision: a.revision, action: "approved" }),
      denied(403),
    );
    await api.decide(reviewer, a.id, {
      revision: a.revision,
      action: "approved",
    });
    a = (await api.list(owner, true)).find((x) => x.id === a.id)!;
    assert.equal(a.status, "approved");
    assert.ok(a.shop_id);
    const shop = (
      await db.query(
        "SELECT name,description,profile FROM enab.shop WHERE id=$1",
        [a.shop_id],
      )
    ).rows[0];
    assert.equal(JSON.stringify(shop).includes("PRIVATE CONTACT"), false);
    assert.equal(
      JSON.stringify(shop).includes("admission@example.invalid"),
      false,
    );
    checks += 5;
    phase =
      "approved cross-account conflict and multiple legitimate organizations";
    await assert.rejects(
      api.create(reviewer, { ...base, requestKey: randomUUID() }),
      (e: unknown) =>
        e instanceof HttpException &&
        e.getStatus() === 409 &&
        !JSON.stringify(e.getResponse()).includes(a.id),
    );
    const rep = await api.create(owner, {
      ...base,
      sellerType: "representative",
      representedType: "organization",
      requestKey: randomUUID(),
    });
    assert.equal(rep.id, a.id);
    const different = await api.create(owner, {
      ...base,
      registration: "OTHER-" + randomUUID(),
      requestKey: randomUUID(),
    });
    ids.push(different.id);
    assert.notEqual(different.id, a.id);
    checks += 3;
    phase = "same-account concurrent request is locked";
    const concurrent = new WorkspaceApplications(
      new WorkspaceContext(wrap(adapter(otherDb, true))),
    );
    await assert.rejects(
      concurrent.create(owner, {
        ...base,
        registration: "CONCURRENT-" + randomUUID(),
        requestKey: randomUUID(),
      }),
      denied(409),
    );
    checks++;
    console.log(
      JSON.stringify({
        sellerRegistrationCloud: "passed",
        checks,
        privateDrafts: true,
        resumeBySubject: true,
        independentApproval: true,
        approvedShopRouting: true,
        privateDataExcludedFromShop: true,
        multipleOrganizations: true,
        concurrentRequestSerialized: true,
        writes: "outer_transaction_rollback",
      }),
    );
  } finally {
    try {
      await otherDb.query("ROLLBACK");
      await db.query("ROLLBACK");
      if (ids.length)
        assert.equal(
          (
            await db.query(
              "SELECT id FROM enab.application WHERE id=ANY($1::uuid[])",
              [ids],
            )
          ).rowCount,
          0,
        );
    } finally {
      otherDb.release();
      db.release();
      await pool.end();
    }
  }
}
main().catch((e: unknown) => {
  console.error(
    JSON.stringify({
      sellerRegistrationCloud: "failed",
      phase,
      status: e instanceof HttpException ? e.getStatus() : undefined,
      error:
        e instanceof HttpException
          ? e.getResponse()
          : e instanceof assert.AssertionError
            ? e.message
            : { code: (e as { code?: string }).code },
    }),
  );
  process.exitCode = 1;
});
