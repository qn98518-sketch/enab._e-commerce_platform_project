import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpException } from "@nestjs/common";
import {
  applicationFields,
  applicationReady,
  normalizeApplication,
  applicationSubjectKey,
  applicationCta,
} from "@enab/shared/workspace";
import { WorkspaceApplications } from "../src/workspace/applications";
import { WorkspaceContext } from "../src/workspace/context";
import { applicationBinding } from "../src/workspace/files";
const actor = "00000000-0000-4000-8000-000000000001",
  id = "00000000-0000-4000-8000-000000000002",
  other = "00000000-0000-4000-8000-000000000003";
const full = () =>
  applicationFields.parse({
    sellerType: "individual",
    name: "Tên gian hàng công khai",
    contact: {
      fullName: "Họ tên riêng tư",
      birthDate: "1995-01-02",
      phone: "0900000000",
      email: "contact@example.test",
      address: "Địa chỉ liên hệ riêng tư",
    },
    business: {
      productTypes: "Đan lát",
      categories: ["Thủ công"],
      hasSoldBefore: false,
    },
  });
test("draft accepts missing later answers; submit requires contact, DOB, industry and experience", () => {
  const draft = applicationFields.parse({
    sellerType: "individual",
    name: "Tên gian hàng",
  });
  assert.equal(draft.editorStep, 1);
  assert.equal(applicationReady.safeParse(draft).success, false);
  assert.equal(applicationReady.safeParse(full()).success, true);
  for (const patch of [
    { birthDate: "2999-01-01" },
    { phone: "abc" },
    { email: "invalid" },
    { address: "" },
    { fullName: "" },
  ])
    assert.equal(
      applicationReady.safeParse({
        ...full(),
        contact: { ...full().contact, ...patch },
      }).success,
      false,
    );
  assert.equal(
    applicationFields.safeParse({ ...full(), admin: true }).success,
    false,
  );
});
test("B and C require valid represented subject/authority, without collecting an unnecessary DOB", () => {
  const base = full();
  const b = {
    ...base,
    sellerType: "representative",
    representedEmail: "principal@example.test",
    representative: "Người đại diện",
    scope: "sell",
    expires: "2999-01-01",
  };
  assert.equal(applicationReady.safeParse(b).success, true);
  assert.equal(
    applicationReady.safeParse({ ...b, representedEmail: "" }).success,
    false,
  );
  assert.equal(
    applicationReady.safeParse({ ...b, scope: "view" }).success,
    false,
  );
  const c = { ...b, sellerType: "organization", registration: "010-123-456" };
  assert.equal(applicationReady.safeParse(c).success, true);
  assert.equal(
    applicationReady.safeParse({ ...c, registration: "---" }).success,
    false,
  );
  assert.equal(
    normalizeApplication(applicationFields.parse(c)).contact.birthDate,
    "",
  );
});
test("channels are shown/required only for prior sellers and hidden values are removed before persistence", () => {
  const f = full();
  assert.deepEqual(
    normalizeApplication({
      ...f,
      business: { ...f.business, channels: ["social"], otherChannel: "stale" },
    }).business.channels,
    [],
  );
  assert.equal(
    applicationReady.safeParse({
      ...f,
      business: { ...f.business, hasSoldBefore: true },
    }).success,
    false,
  );
  assert.equal(
    applicationReady.safeParse({
      ...f,
      business: { ...f.business, hasSoldBefore: true, channels: ["social"] },
    }).success,
    true,
  );
  assert.equal(
    applicationReady.safeParse({
      ...f,
      business: { ...f.business, hasSoldBefore: true, channels: ["other"] },
    }).success,
    false,
  );
});
test("same person is keyed by authenticated owner, organizations by canonical reference, not display names", () => {
  const f = full();
  assert.equal(
    applicationSubjectKey(f, "OWNER@example.test"),
    "person:owner@example.test",
  );
  const org = applicationFields.parse({
    ...f,
    sellerType: "organization",
    registration: "010.123-456",
  });
  const rep = applicationFields.parse({
    ...org,
    sellerType: "representative",
    representedType: "organization",
    name: "Tên hoàn toàn khác",
    registration: "010123456",
  });
  assert.equal(
    applicationSubjectKey(org, "a@test.dev"),
    applicationSubjectKey(rep, "b@test.dev"),
  );
  assert.notEqual(
    applicationSubjectKey(org, "x"),
    applicationSubjectKey({ ...org, registration: "OTHER" }, "x"),
  );
});
function fixture(
  duplicate?: Record<string, any>,
  row?: Record<string, any>,
  lockFailure = false,
) {
  const calls: { sql: string; args: any[] }[] = [];
  const client = {
    async query(sql: string, args: any[] = []) {
      calls.push({ sql, args });
      if (lockFailure && sql.includes("pg_advisory_xact_lock"))
        throw Object.assign(new Error("lock timeout"), { code: "55P03" });
      const rows = sql.startsWith("SELECT email")
        ? [{ email: "owner@example.test" }]
        : sql.startsWith("SELECT a.*")
          ? duplicate
            ? [duplicate]
            : []
          : sql.startsWith("SELECT * FROM enab.application WHERE id=")
            ? row
              ? [row]
              : []
            : sql.startsWith("UPDATE enab.application SET subject_type=")
              ? [
                  {
                    ...row,
                    subject_type: args[1],
                    legal_name: args[2],
                    details: JSON.parse(args[3]),
                    revision: row!.revision + 1,
                  },
                ]
              : sql.startsWith("INSERT INTO enab.application")
                ? [
                    {
                      id,
                      applicant_id: actor,
                      subject_type: args[1],
                      legal_name: args[2],
                      status: "draft",
                      details: JSON.parse(args[3]),
                      revision: 1,
                    },
                  ]
                : [];
      return { rows, rowCount: rows.length };
    },
    release() {},
  };
  const ctx = {
    tx: async (_actor: string, work: any) => work(client),
    id: (v: string) => v,
    audit: async () => {},
    permission: async () => false,
    require: async () => {},
  } as unknown as WorkspaceContext;
  return { api: new WorkspaceApplications(ctx), calls };
}
test("different create keys for the same in-flight owner subject resume the existing application without writes", async () => {
  const existing = {
    id,
    applicant_id: actor,
    subject_type: "individual",
    legal_name: "Existing",
    status: "submitted",
    revision: 7,
    details: {},
    shop_id: null,
  };
  const f = fixture(existing);
  const value = await f.api.create(actor, { ...full(), requestKey: other });
  assert.equal(value.id, id);
  assert.equal(value.status, "pending");
  assert.equal(value.resumed, true);
  assert.equal(
    f.calls.some((c) => c.sql.startsWith("INSERT")),
    false,
  );
  assert.ok(
    f.calls.filter((c) => c.sql.includes("pg_advisory_xact_lock")).length >= 2,
  );
});
test("an already-approved subject of another account produces a generic conflict without their details", async () => {
  const f = fixture({
    id: other,
    applicant_id: other,
    status: "approved",
    details: { contact: { phone: "PRIVATE_PHONE" } },
  });
  await assert.rejects(
    f.api.create(actor, { ...full(), requestKey: id }),
    (e: unknown) =>
      e instanceof HttpException &&
      e.getStatus() === 409 &&
      !JSON.stringify(e.getResponse()).includes(other) &&
      !JSON.stringify(e.getResponse()).includes("PRIVATE_PHONE"),
  );
  const read = f.calls.find((c) => c.sql.startsWith("SELECT a.*"));
  assert.ok(read?.sql.includes("a.status='approved'"));
  assert.equal(
    f.calls.some((c) => c.sql.startsWith("INSERT")),
    false,
  );
});
test("submit checks missing private fields before using evidence or changing state", async () => {
  const row = {
    id,
    applicant_id: actor,
    subject_type: "individual",
    legal_name: "Old draft",
    status: "draft",
    revision: 1,
    details: { name: "Old draft", sellerType: "individual" },
  };
  const f = fixture(undefined, row);
  await assert.rejects(
    f.api.submit(actor, id, { revision: 1 }),
    (e: unknown) => e instanceof HttpException && e.getStatus() === 400,
  );
  assert.equal(
    f.calls.some((c) => c.sql.startsWith("UPDATE")),
    false,
  );
});
test("identity edits invalidate evidence; experience answers do not and legacy bindings stay stable", () => {
  const f = full(),
    row = {
      applicant_id: actor,
      subject_type: f.sellerType,
      legal_name: f.name,
      details: f,
      authority_until: null,
      registration_ref: null,
    };
  const before = applicationBinding(row);
  assert.equal(
    applicationBinding({
      ...row,
      details: { ...f, business: { ...f.business, productTypes: "Different" } },
    }),
    before,
  );
  assert.notEqual(
    applicationBinding({
      ...row,
      details: { ...f, contact: { ...f.contact, birthDate: "1990-01-01" } },
    }),
    before,
  );
  const old = { ...row, details: { name: f.name } };
  assert.equal(
    applicationBinding(old),
    applicationBinding({
      ...old,
      details: { ...old.details, contact: { fullName: "", birthDate: "" } },
    }),
  );
});
test("each application status has a continuation/tracking action instead of a generic create action", () => {
  assert.match(applicationCta("draft"), /Tiếp tục/);
  assert.match(applicationCta("pending"), /Theo dõi/);
  assert.match(applicationCta("needs_info"), /Bổ sung/);
  assert.match(applicationCta("approved"), /Seller Hub/);
});

test("canonical draft can update itself while preserving legacy duplicate history", async () => {
  const row = {
    id,
    applicant_id: actor,
    subject_type: "individual",
    legal_name: "Draft",
    status: "draft",
    revision: 1,
    details: full(),
  };
  const f = fixture(row, row);
  const saved = await f.api.update(actor, id, { ...full(), revision: 1 });
  assert.equal(saved.revision, 2);
  assert.equal(saved.id, id);
  assert.equal(
    f.calls.filter((c) => c.sql.startsWith("UPDATE enab.application")).length,
    1,
  );
  assert.equal(
    f.calls.some((c) => c.sql.startsWith("DELETE")),
    false,
  );
});
test("admission lock timeout returns a retriable conflict without inserting an application", async () => {
  const f = fixture(undefined, undefined, true);
  await assert.rejects(
    f.api.create(actor, { ...full(), requestKey: id }),
    (e: unknown) => e instanceof HttpException && e.getStatus() === 409,
  );
  assert.equal(
    f.calls.some((c) => c.sql.startsWith("INSERT")),
    false,
  );
});
test("API rejects authority and priority files that do not apply to this subject", async () => {
  const row = {
    id,
    applicant_id: actor,
    subject_type: "individual",
    status: "draft",
    revision: 1,
    details: full(),
  };
  for (const purpose of ["authority", "priority"]) {
    const f = fixture(undefined, row);
    await assert.rejects(
      f.api.upload(actor, id, {
        revision: 1,
        purpose,
        filename: "qa.pdf",
        content: "synthetic",
      }),
      (e: unknown) => e instanceof HttpException && e.getStatus() === 409,
    );
    assert.equal(
      f.calls.some((c) => c.sql.startsWith("INSERT")),
      false,
    );
  }
});

test("application display metadata survives draft updates and UUID/revision remain internal", async () => {
  const row = {
    id,
    code: "SEL-202612-000042",
    created_at: new Date("2026-12-01T01:00:00Z"),
    updated_at: new Date("2026-12-02T02:00:00Z"),
    applicant_id: actor,
    subject_type: "individual",
    legal_name: "Draft",
    status: "draft",
    revision: 3,
    details: full(),
  };
  const f = fixture(row, row);
  const saved = await f.api.update(actor, id, { ...full(), revision: 3 });
  assert.equal(saved.id, id);
  assert.equal(saved.code, row.code);
  assert.equal(saved.created_at, "2026-12-01T01:00:00.000Z");
  assert.equal(saved.updated_at, "2026-12-02T02:00:00.000Z");
  assert.equal(saved.revision, 4);
  assert.equal(
    applicationFields.safeParse({ ...full(), code: "SEL-202612-999999" })
      .success,
    false,
  );
});
test("pending or appealed subjects in another account cannot create a replacement or leak identifiers", async () => {
  for (const status of ["submitted", "appealed"]) {
    const f = fixture({
      id: other,
      code: "SEL-202612-000009",
      applicant_id: other,
      status,
      details: { contact: { email: "private@example.invalid" } },
    });
    await assert.rejects(
      f.api.create(actor, { ...full(), requestKey: id }),
      (e: unknown) =>
        e instanceof HttpException &&
        e.getStatus() === 409 &&
        !JSON.stringify(e.getResponse()).includes(other) &&
        !JSON.stringify(e.getResponse()).includes("SEL-") &&
        !JSON.stringify(e.getResponse()).includes("private@"),
    );
    assert.equal(
      f.calls.some((c) => c.sql.startsWith("INSERT")),
      false,
    );
    assert.ok(
      f.calls.some((c) =>
        c.sql.includes("a.status IN ('approved','submitted','appealed')"),
      ),
    );
  }
});

test("appeal cannot reopen a rejected duplicate while a canonical subject is pending", async () => {
  const row = {
    id,
    applicant_id: actor,
    subject_type: "individual",
    legal_name: "Rejected",
    status: "rejected",
    revision: 2,
    details: full(),
  };
  const f = fixture(
    { id: other, applicant_id: actor, status: "submitted" },
    row,
  );
  await assert.rejects(
    f.api.appeal(actor, id, { revision: 2, reason: "Xem lại quyết định" }),
    (e: unknown) => e instanceof HttpException && e.getStatus() === 409,
  );
  assert.equal(
    f.calls.some((c) => c.sql.startsWith("UPDATE")),
    false,
  );
});
