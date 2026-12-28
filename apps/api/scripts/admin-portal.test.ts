import "reflect-metadata";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ForbiddenException, HttpException } from "@nestjs/common";
import type { PoolClient } from "pg";
import {
  adminScreens,
  adminRequirements,
  adminQuery,
  adminDecision,
  adminRoleGrant,
} from "@enab/shared/admin";
import {
  academyCourse,
  academyUnit,
  academyWorkshop,
  academyTransition,
} from "@enab/shared/academy";
import {
  b2bPolicyInput,
  b2bAssessmentInput,
  b2bOfferInput,
} from "@enab/shared/b2b";
import { communityTagInput, communityLiveInput } from "@enab/shared/community";
import { WorkspaceContext } from "../src/workspace/context";
import { AdminService } from "../src/admin/service";
import { portalCommand } from "../src/admin/command";
import { AcademyService } from "../src/academy/service";
import { B2BService } from "../src/b2b/service";
import { cmsLink, cmsEntry } from "@enab/shared/cms";
import { CmsService } from "../src/cms/service";
import { AdminCatalog } from "../src/admin/catalog";
import { CommunityService } from "../src/community/service";
import { operationTables } from "../src/admin/operations";
import { adminTables } from "../src/admin/tables";
import { sourceTables } from "../src/admin/source-tables";
import { WorkspaceApplications } from "../src/workspace/applications";
import { WorkspaceProducts } from "../src/workspace/products";
import { listingReviewScope } from "../src/workspace/review-scope";
const actor = randomUUID(),
  other = randomUUID(),
  id = randomUUID();
const denied = (status: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === status;
function fake(
  permissions: string[] = [],
  handler: (
    sql: string,
    args: unknown[],
  ) => Record<string, unknown>[] = () => [],
) {
  const queries: { sql: string; args: unknown[] }[] = [];
  const c = {
    async query(sql: string, args: unknown[] = []) {
      queries.push({ sql, args });
      const rows = handler(sql, args);
      return { rows, rowCount: rows.length };
    },
  } as unknown as PoolClient;
  const ctx = {
    id: (v: string) => v,
    async tx<T>(_actor: string, work: (c: PoolClient) => Promise<T>) {
      return work(c);
    },
    async require(_c: PoolClient, _a: string, code: string) {
      if (!permissions.includes(code)) throw new ForbiddenException("Denied");
    },
    async permission(_c: PoolClient, _a: string, code: string) {
      return permissions.includes(code);
    },
    async audit() {},
    async notify() {},
  } as unknown as WorkspaceContext;
  return { ctx, c, queries };
}
const noWrite = (queries: { sql: string }[]) =>
  assert.equal(
    queries.some((x) => /^\s*(INSERT|UPDATE|DELETE)/.test(x.sql)),
    false,
  );
const commandBody = {
  action: "lock",
  expectedStatus: "active",
  reason: "Lý do kiểm thử quyền truy cập",
  requestKey: randomUUID(),
};
test("Specification inventory retains 214 distinct requirements and 150 distinct screens", () => {
  assert.equal(adminRequirements.length, 214);
  assert.equal(new Set(adminRequirements.map((r) => r.id)).size, 214);
  assert.equal(adminScreens.length, 150);
  assert.equal(new Set(adminScreens.map((s) => s.id)).size, 150);
});
test("Admin pagination rejects zero, overflow and arbitrary columns", () => {
  for (const x of [
    { page: 0 },
    { size: 101 },
    { page: 10001 },
    { orderBy: "email;drop table x" },
    { q: "x".repeat(121) },
  ])
    assert.equal(adminQuery.safeParse(x).success, false);
});
test("Admin mutation rejects forged actor, unsupported status and missing reason", () => {
  for (const x of [
    { ...commandBody, actorId: other },
    { ...commandBody, expectedStatus: "suspended" },
    { ...commandBody, reason: "" },
    { ...commandBody, action: "delete" },
  ])
    assert.equal(adminDecision.safeParse(x).success, false);
});
test("Role grant requires explicit valid expiry and rejects scope escalation fields", () => {
  assert.equal(
    adminRoleGrant.safeParse({
      userId: other,
      roleCode: "admin_academy_operator",
      expiresAt: "later",
      reason: "Valid reason text",
      requestKey: randomUUID(),
    }).success,
    false,
  );
  assert.equal(
    adminRoleGrant.safeParse({
      userId: other,
      roleCode: "admin_academy_operator",
      expiresAt: "2030-01-01T00:00:00Z",
      reason: "Valid reason text",
      requestKey: randomUUID(),
      scope: "all",
    }).success,
    false,
  );
});
test("Denied account manager cannot even read target or issue SQL writes", async () => {
  const f = fake();
  await assert.rejects(
    new AdminService(f.ctx).accountStatus(actor, other, commandBody),
    denied(403),
  );
  assert.equal(f.queries.length, 0);
});
test("Account manager cannot lock own current account", async () => {
  const f = fake(["account.manage"]);
  await assert.rejects(
    new AdminService(f.ctx).accountStatus(actor, actor, commandBody),
    denied(403),
  );
  assert.equal(f.queries.length, 0);
});
test("Unknown table and missing table permission cannot expose data", async () => {
  const f = fake();
  await assert.rejects(
    async () => new AdminService(f.ctx).list(actor, "auth.users", {}),
    denied(404),
  );
  await assert.rejects(
    new AdminService(f.ctx).list(actor, "buyers", {}),
    denied(403),
  );
  assert.equal(f.queries.length, 0);
});
test("Capabilities return write permissions independently from read-screen permissions", async () => {
  const f = fake([], (_s, args) =>
    (args[1] as string[])
      .filter((c) => c === "admin.academy.manage" || c === "admin.academy.read")
      .map((code) => ({ code })),
  );
  const a = await new AdminService(f.ctx).access(actor);
  assert.ok(a.permissions.includes("admin.academy.manage"));
  assert.ok(a.screens.includes("courses"));
  assert.ok(!a.screens.includes("buyers"));
});
test("Idempotent command replays stored result without running writes", async () => {
  const f = fake([], (sql) =>
    sql.startsWith("SELECT result") ? [{ same: true, result: { id } }] : [],
  );
  let calls = 0;
  const r = await portalCommand(
    f.c,
    "admin_command",
    actor,
    randomUUID(),
    {},
    async () => {
      calls++;
      return { id: "bad" };
    },
  );
  assert.deepEqual(r, { id });
  assert.equal(calls, 0);
  noWrite(f.queries);
});
test("Reused key with different command is a conflict and never executes work", async () => {
  const f = fake([], (sql) =>
    sql.startsWith("SELECT result") ? [{ same: false, result: { id } }] : [],
  );
  let calls = 0;
  await assert.rejects(
    portalCommand(f.c, "admin_command", actor, randomUUID(), {}, async () => {
      calls++;
      return {};
    }),
    denied(409),
  );
  assert.equal(calls, 0);
  noWrite(f.queries);
});
test("Stale account status is rejected before updating", async () => {
  const f = fake(["account.manage"], (sql) =>
    sql.includes("SELECT id,status,closed_at")
      ? [{ id: other, status: "locked", closed_at: null }]
      : [],
  );
  await assert.rejects(
    new AdminService(f.ctx).accountStatus(actor, other, commandBody),
    denied(409),
  );
  noWrite(f.queries);
});
test("Closed account cannot be reopened", async () => {
  const f = fake(["account.manage"], (sql) =>
    sql.includes("SELECT id,status,closed_at")
      ? [{ id: other, status: "closed", closed_at: new Date() }]
      : [],
  );
  await assert.rejects(
    new AdminService(f.ctx).accountStatus(actor, other, {
      ...commandBody,
      expectedStatus: "closed",
      action: "activate",
    }),
    denied(409),
  );
  noWrite(f.queries);
});
test("Grant manager cannot self-assign any role", async () => {
  const f = fake(["system.grant"]);
  await assert.rejects(
    new AdminService(f.ctx).grant(actor, {
      userId: actor,
      roleCode: "super_admin",
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
      reason: "Explicit QA reason",
      requestKey: randomUUID(),
    }),
    denied(403),
  );
  noWrite(f.queries);
});
test("Role manager cannot grant unbounded/expired permission", async () => {
  for (const expiresAt of ["2020-01-01T00:00:00Z", "2099-01-01T00:00:00Z"]) {
    const f = fake(["system.grant"]);
    await assert.rejects(
      new AdminService(f.ctx).grant(actor, {
        userId: other,
        roleCode: "super_admin",
        expiresAt,
        reason: "Explicit QA reason",
        requestKey: randomUUID(),
      }),
      denied(409),
    );
    noWrite(f.queries);
  }
});
test("Academy requires grading threshold and valid course data", () => {
  assert.equal(
    academyCourse.safeParse({
      title: "Course",
      description: "Description",
      instructorId: id,
      category: "Skills",
      level: "beginner",
      certificateEnabled: true,
    }).success,
    false,
  );
});
test("Media lesson needs transcript and uses HTTPS without URL credentials", () => {
  const unit = {
    courseId: id,
    parentId: null,
    kind: "lesson",
    title: "Lesson",
    body: "Text",
    order: 0,
    required: true,
    durationMinutes: 1,
    resourceUrl: "https://example.invalid/video",
    transcript: "",
    alt: "",
    passingScore: null,
  };
  assert.equal(academyUnit.safeParse(unit).success, false);
  assert.equal(
    academyUnit.safeParse({
      ...unit,
      transcript: "A transcript",
      resourceUrl: "http://example.invalid/x",
    }).success,
    false,
  );
  assert.equal(
    academyUnit.safeParse({
      ...unit,
      transcript: "A transcript",
      resourceUrl: "https://user:pass@example.invalid/x",
    }).success,
    false,
  );
  assert.equal(
    academyUnit.safeParse({ ...unit, transcript: "A transcript" }).success,
    true,
  );
});
test("Workshop end must follow its start and capacity must be positive", () => {
  const w = {
    title: "QA",
    description: "Workshop",
    courseId: null,
    startsAt: "2030-01-01T01:00:00Z",
    endsAt: "2030-01-01T00:00:00Z",
    capacity: 1,
    location: "Online",
    joinUrl: null,
  };
  assert.equal(academyWorkshop.safeParse(w).success, false);
  assert.equal(
    academyWorkshop.safeParse({
      ...w,
      endsAt: "2030-01-01T02:00:00Z",
      capacity: 0,
    }).success,
    false,
  );
});
test("Academy lifecycle cannot directly publish a draft or rejected resource", () => {
  assert.equal(academyTransition.draft.publish, undefined);
  assert.equal(academyTransition.submitted.publish, undefined);
  assert.equal(academyTransition.rejected?.publish, undefined);
  assert.equal(academyTransition.approved.publish, "published");
});
test("Academy content creator cannot approve own submission", async () => {
  const f = fake(["admin.academy.manage"], (sql) =>
    sql.startsWith("SELECT * FROM enab.academy_resource")
      ? [
          {
            id,
            status: "submitted",
            revision: 0,
            kind: "courses",
            created_by: actor,
            data: {},
          },
        ]
      : [],
  );
  await assert.rejects(
    new AcademyService(f.ctx).lifecycle(actor, id, {
      action: "approve",
      revision: 0,
      reason: "Full independent review",
      requestKey: randomUUID(),
    }),
    denied(403),
  );
  noWrite(f.queries);
});
test("Academy stale revision cannot be approved", async () => {
  const f = fake(["admin.academy.manage"], (sql) =>
    sql.startsWith("SELECT * FROM enab.academy_resource")
      ? [
          {
            id,
            status: "submitted",
            revision: 2,
            kind: "courses",
            created_by: other,
            data: {},
          },
        ]
      : [],
  );
  await assert.rejects(
    new AcademyService(f.ctx).lifecycle(actor, id, {
      action: "approve",
      revision: 1,
      reason: "Full independent review",
      requestKey: randomUUID(),
    }),
    denied(409),
  );
  noWrite(f.queries);
});
test("Academy cannot grade own submission", async () => {
  const f = fake(["admin.academy.manage"], (sql) =>
    sql.includes("SELECT s.*,e.account_id")
      ? [{ id, account_id: actor, revision: 0, status: "submitted" }]
      : [],
  );
  await assert.rejects(
    new AcademyService(f.ctx).grade(actor, id, {
      revision: 0,
      score: 100,
      feedback: "Good result text",
      requestKey: randomUUID(),
    }),
    denied(403),
  );
  noWrite(f.queries);
});
test("Academy cannot self-issue a certificate", async () => {
  const f = fake(["admin.academy.manage"], (sql) =>
    sql.includes("SELECT * FROM enab.academy_enrollment WHERE id=")
      ? [{ id, account_id: actor }]
      : [],
  );
  await assert.rejects(
    new AcademyService(f.ctx).certificate(actor, id, {
      reason: "Issue after validation",
      requestKey: randomUUID(),
    }),
    denied(403),
  );
  noWrite(f.queries);
});
test("B2B draft does not embed a default active threshold policy", () => {
  assert.equal(b2bPolicyInput.safeParse({ title: "Defaults" }).success, false);
});
test("B2B quantity constraints reject MOQ beyond lot or capacity", () => {
  assert.equal(
    b2bAssessmentInput.safeParse({
      shopId: id,
      capability: "gift",
      skuIds: [other],
      moq: 10,
      maxLot: 5,
      capacity: 5,
      leadDays: 1,
      evidence: "Evidence",
    }).success,
    false,
  );
  assert.equal(
    b2bOfferInput.safeParse({
      grantId: id,
      skuId: other,
      price: 1000,
      moq: 10,
      maxLot: 2,
      leadDays: 1,
      requestKey: randomUUID(),
    }).success,
    false,
  );
});
test("B2B policy cannot be approved by its author", async () => {
  const f = fake(["admin.b2b.manage"], (sql) =>
    sql.includes("SELECT * FROM enab.b2b_policy")
      ? [{ id, status: "submitted", revision: 0, created_by: actor }]
      : [],
  );
  await assert.rejects(
    new B2BService(f.ctx).policyAction(actor, id, {
      action: "approve",
      revision: 0,
      reason: "Reviewer reason text",
      requestKey: randomUUID(),
    }),
    denied(403),
  );
  noWrite(f.queries);
});
test("B2B quote cannot be accepted by a different buyer", async () => {
  const rfq = randomUUID();
  const f = fake([], (sql) =>
    sql.includes("FROM enab.b2b_quote")
      ? [{ id, rfq_id: rfq, status: "sent" }]
      : sql.includes("FROM enab.b2b_rfq")
        ? [{ id: rfq, buyer_id: other, status: "open" }]
        : [],
  );
  await assert.rejects(
    new B2BService(f.ctx).respond(actor, id, {
      action: "accept",
      reason: "Confirmed terms",
      requestKey: randomUUID(),
    }),
    denied(404),
  );
  noWrite(f.queries);
});
test("B2B cannot accept an expired quote", async () => {
  const rfq = randomUUID();
  const f = fake([], (sql) =>
    sql.includes("FROM enab.b2b_quote")
      ? [
          {
            id,
            rfq_id: rfq,
            status: "sent",
            expires_at: "2020-01-01T00:00:00Z",
          },
        ]
      : sql.includes("FROM enab.b2b_rfq")
        ? [
            {
              id: rfq,
              buyer_id: actor,
              status: "open",
              deadline: "2099-01-01T00:00:00Z",
            },
          ]
        : [],
  );
  await assert.rejects(
    new B2BService(f.ctx).respond(actor, id, {
      action: "accept",
      reason: "Confirmed terms",
      requestKey: randomUUID(),
    }),
    denied(409),
  );
  noWrite(f.queries);
});
test("Community tag requires explicit scoped consent", () => {
  assert.equal(
    communityTagInput.safeParse({
      kind: "pwd",
      applicationId: null,
      evidenceRef: "Private reference",
      consentVersion: "v1",
      consentUntil: "2030-01-01T00:00:00Z",
      consent: false,
      requestKey: randomUUID(),
    }).success,
    false,
  );
});
test("Community cannot derive a tag from a Marketplace claim type", () => {
  assert.equal(
    communityTagInput.safeParse({
      kind: "made",
      applicationId: null,
      evidenceRef: "reference",
      consentVersion: "v1",
      consentUntil: "2030-01-01T00:00:00Z",
      consent: true,
      requestKey: randomUUID(),
    }).success,
    false,
  );
});
test("Community author cannot moderate own content", async () => {
  const f = fake(["admin.community.manage"], (sql) =>
    sql.includes("SELECT * FROM enab.community_record")
      ? [
          {
            id,
            kind: "post",
            author_id: actor,
            status: "submitted",
            revision: 0,
          },
        ]
      : [],
  );
  await assert.rejects(
    new CommunityService(f.ctx).moderate(actor, id, {
      action: "approve",
      revision: 0,
      reason: "Review evidence text",
      requestKey: randomUUID(),
    }),
    denied(403),
  );
  noWrite(f.queries);
});
test("Community sanction is scoped; expired/independent restrictions are not removed by rejoin", async () => {
  const f = fake([], (sql) =>
    sql.includes("SELECT * FROM enab.community_record")
      ? [{ id, kind: "group", status: "published" }]
      : sql.includes("SELECT * FROM enab.community_membership")
        ? [{ status: "suspended" }]
        : [],
  );
  await assert.rejects(
    new CommunityService(f.ctx).membership(actor, id, {
      action: "join",
      requestKey: randomUUID(),
    }),
    denied(403),
  );
  noWrite(f.queries);
});
test("Community cannot self-approve a verified tag", async () => {
  const f = fake(["admin.community.manage"], (sql) =>
    sql.includes("SELECT * FROM enab.community_tag")
      ? [{ id, account_id: actor, status: "submitted", revision: 0 }]
      : [],
  );
  await assert.rejects(
    new CommunityService(f.ctx).tagDecision(actor, id, {
      decision: "approve",
      validUntil: "2030-01-01T00:00:00Z",
      revision: 0,
      evidenceChecked: true,
      reason: "Evidence review text",
      requestKey: randomUUID(),
    }),
    denied(403),
  );
  noWrite(f.queries);
});
test("Community tag validity cannot exceed consent validity", async () => {
  const f = fake(["admin.community.manage"], (sql) =>
    sql.includes("SELECT * FROM enab.community_tag")
      ? [
          {
            id,
            account_id: other,
            status: "submitted",
            revision: 0,
            consent_until: "2030-01-01T00:00:00Z",
          },
        ]
      : [],
  );
  await assert.rejects(
    new CommunityService(f.ctx).tagDecision(actor, id, {
      decision: "approve",
      validUntil: "2031-01-01T00:00:00Z",
      revision: 0,
      evidenceChecked: true,
      reason: "Evidence review text",
      requestKey: randomUUID(),
    }),
    denied(409),
  );
  noWrite(f.queries);
});
test("Community cannot pretend to broadcast without a configured provider", () => {
  const f = fake();
  assert.throws(
    () => new CommunityService(f.ctx).startLive(actor, id),
    denied(503),
  );
  assert.equal(f.queries.length, 0);
});
test("Live proposal must have a valid interval", () => {
  assert.equal(
    communityLiveInput.safeParse({
      title: "Live",
      tagId: id,
      startsAt: "2030-01-01T02:00:00Z",
      endsAt: "2030-01-01T01:00:00Z",
      description: "Description",
      requestKey: randomUUID(),
    }).success,
    false,
  );
});

test("A later Academy editor cannot approve another author’s resource", async () => {
  const f = fake(["admin.academy.manage"], (sql) =>
    sql.includes("SELECT * FROM enab.academy_resource")
      ? [
          {
            id,
            kind: "courses",
            revision: 0,
            status: "submitted",
            created_by: other,
            updated_by: actor,
            submitted_by: other,
          },
        ]
      : [],
  );
  await assert.rejects(
    new AcademyService(f.ctx).lifecycle(actor, id, {
      action: "approve",
      revision: 0,
      reason: "Independent review reason",
      requestKey: randomUUID(),
    }),
    denied(403),
  );
  noWrite(f.queries);
});
test("A later B2B policy editor cannot approve another author’s proposal", async () => {
  const f = fake(["admin.b2b.manage"], (sql) =>
    sql.includes("SELECT * FROM enab.b2b_policy")
      ? [
          {
            id,
            revision: 0,
            status: "submitted",
            created_by: other,
            updated_by: actor,
            submitted_by: other,
          },
        ]
      : [],
  );
  await assert.rejects(
    new B2BService(f.ctx).policyAction(actor, id, {
      action: "approve",
      revision: 0,
      reason: "Independent review reason",
      requestKey: randomUUID(),
    }),
    denied(403),
  );
  noWrite(f.queries);
});

test("CMS links reject executable, credentialed and token-bearing URLs", () => {
  for (const url of [
    "javascript:alert(1)",
    "//evil.test",
    "https://user:pass@example.test",
    "/\\evil.test",
    "https://example.test/?access_token=private",
    "/read?API_KEY=private",
    "https://example.test/?X-Amz-Signature=private",
  ])
    assert.equal(cmsLink.safeParse(url).success, false, url);
  for (const url of ["/products?q=may", "https://example.test/article", ""])
    assert.equal(cmsLink.safeParse(url).success, true, url);
});
test("CMS entry requires accessible media, exact subject and explicit schedule", () => {
  const entry = {
    kind: "story",
    channel: "marketplace",
    slug: "story-one",
    title: "Câu chuyện",
    body: "Nội dung câu chuyện đã được chuẩn bị.",
    data: {
      summary: "Tóm tắt",
      image: "/photo.webp",
      alt: "Người thợ tại xưởng",
      href: "",
      buttonLabel: "",
      eyebrow: "",
      slot: "story",
      position: 0,
      skuIds: [],
      shopIds: [],
    },
    subjectId: other,
    publishAt: null,
    endsAt: null,
    requestKey: randomUUID(),
  };
  assert.equal(cmsEntry.safeParse(entry).success, true);
  for (const invalid of [
    { ...entry, subjectId: null },
    { ...entry, data: { ...entry.data, alt: "" } },
    { ...entry, endsAt: "2030-01-01T00:00:00Z" },
    { ...entry, actorId: actor },
  ])
    assert.equal(cmsEntry.safeParse(invalid).success, false);
});
test("CMS denies management without permission before writes", async () => {
  const { ctx, queries } = fake();
  await assert.rejects(
    new CmsService(ctx).action(actor, id, {
      action: "approve",
      revision: 0,
      reason: "Independent approval check",
      requestKey: randomUUID(),
    }),
    denied(403),
  );
  noWrite(queries);
});
test("CMS reviewer cannot be creator, editor, submitter or story subject", async () => {
  for (const field of [
    "created_by",
    "cms_updated_by",
    "cms_submitted_by",
    "cms_subject_id",
  ]) {
    const { ctx, queries } = fake(["admin.cms.manage"], (sql) =>
      sql.includes("SELECT * FROM enab.content")
        ? [
            {
              id,
              cms_stage: "submitted",
              cms_revision: 1,
              created_by: other,
              cms_updated_by: other,
              cms_submitted_by: other,
              cms_subject_id: other,
              [field]: actor,
            },
          ]
        : [],
    );
    await assert.rejects(
      new CmsService(ctx).action(actor, id, {
        action: "approve",
        revision: 1,
        reason: "Independent approval check",
        requestKey: randomUUID(),
      }),
      denied(403),
    );
    noWrite(queries);
  }
});
test("CMS stale moderation and publication without consent perform no writes", async () => {
  for (const row of [
    { id, cms_stage: "submitted", cms_revision: 2 },
    {
      id,
      cms_stage: "approved",
      cms_revision: 1,
      kind: "story",
      reviewed_by: other,
      cms_data_revision: 1,
    },
  ]) {
    const { ctx, queries } = fake(["admin.cms.manage"], (sql) =>
      sql.includes("SELECT * FROM enab.content")
        ? [row]
        : sql.includes("cms_consent_active")
          ? [{ ok: false }]
          : [],
    );
    await assert.rejects(
      new CmsService(ctx).action(actor, id, {
        action: row.cms_stage === "approved" ? "publish" : "approve",
        revision: 1,
        reason: "Publication consent check",
        requestKey: randomUUID(),
      }),
      denied(409),
    );
    noWrite(queries);
  }
});
test("CMS consent rejects another subject, changed content and expired consent", async () => {
  for (const [subject, revision, expires, status] of [
    [other, 1, "2035-01-01T00:00:00Z", 403],
    [actor, 2, "2035-01-01T00:00:00Z", 409],
    [actor, 1, "2000-01-01T00:00:00Z", 409],
  ] as const) {
    const { ctx, queries } = fake([], (sql) =>
      sql.includes("SELECT * FROM enab.content")
        ? [
            {
              id,
              kind: "story",
              cms_subject_id: subject,
              cms_data_revision: revision,
            },
          ]
        : [],
    );
    await assert.rejects(
      new CmsService(ctx).consent(actor, id, {
        accepted: true,
        purpose: "story",
        dataRevision: 1,
        expiresAt: expires,
        version: "publication-v1",
        requestKey: randomUUID(),
      }),
      denied(status),
    );
    noWrite(queries);
  }
});
test("CMS withdrawal revokes all matching consents only within the same content revision and purpose", async () => {
  const { ctx, queries } = fake([], (sql) =>
    sql.includes("SELECT * FROM enab.publication_consent")
      ? [
          {
            id,
            subject_id: actor,
            content_id: other,
            data_revision: 3,
            purpose: "story",
            withdrawn_at: null,
          },
        ]
      : [],
  );
  await new CmsService(ctx).withdraw(actor, id, { requestKey: randomUUID() });
  const update = queries.find((q) =>
    q.sql.startsWith("UPDATE enab.publication_consent"),
  );
  assert.deepEqual(update?.args, [actor, other, 3, "story"]);
  assert.match(update!.sql, /withdrawn_at IS NULL/);
  assert.doesNotMatch(update!.sql, /WHERE id=/);
});
test("CMS subject preview omits internal account and review identities", async () => {
  const { ctx } = fake([], (sql) =>
    sql.includes("SELECT * FROM enab.content")
      ? [
          {
            id,
            kind: "story",
            cms_subject_id: actor,
            created_by: other,
            cms_updated_by: other,
            reviewed_by: other,
            cms_stage: "draft",
            cms_data_revision: 1,
          },
        ]
      : sql.includes("cms_consent_active")
        ? [{ ok: false }]
        : [],
  );
  const preview = await new CmsService(ctx).preview(actor, id);
  assert.equal(preview.canConsent, true);
  for (const field of [
    "createdBy",
    "updatedBy",
    "reviewedBy",
    "submittedBy",
    "subjectId",
  ])
    assert.equal(field in preview.entry, false, field);
});
test("Catalog stock rejects stale stock and stock below held without inventory writes", async () => {
  for (const expectedStock of [9, 10]) {
    const { ctx, queries } = fake(["admin.catalog.manage"], (sql) =>
      sql.includes("SELECT * FROM enab.sku")
        ? [{ id, stock: 10, held: 3 }]
        : [],
    );
    await assert.rejects(
      new AdminCatalog(ctx).stock(actor, id, {
        stock: 2,
        expectedStock,
        expectedHeld: 3,
        reason: "Inventory correction request",
        requestKey: randomUUID(),
      }),
      denied(409),
    );
    noWrite(queries);
  }
});
test("Catalog moderation blocks shop owners and never changes review rating or content", async () => {
  const { ctx, queries } = fake(["admin.catalog.manage"], (sql) =>
    sql.includes("SELECT v.*")
      ? [
          {
            item_id: id,
            shop_id: other,
            buyer_id: other,
            version: 1,
            visibility: "public",
            order_status: "delivered",
          },
        ]
      : sql.includes("SELECT id FROM enab.shop")
        ? [{ id: other }]
        : [],
  );
  await assert.rejects(
    new AdminCatalog(ctx).state(actor, "reviews", id, {
      action: "hide",
      revision: 1,
      reason: "Moderation reason with evidence",
      requestKey: randomUUID(),
    }),
    denied(403),
  );
  noWrite(queries);
});

test("Workshop capacity uses global occupied seats and requires no resource UPDATE permission", async () => {
  const f = fake([], (sql, args) => {
    if (sql.includes("SELECT * FROM enab.academy_resource"))
      return [
        {
          id,
          kind: "workshops",
          status: "published",
          data: { capacity: 1, startsAt: "2099-01-01T00:00:00Z" },
        },
      ];
    if (sql.includes("academy_confirmed_seats")) return [{ count: 1 }];
    if (sql.startsWith("INSERT INTO enab.academy_registration"))
      return [{ id: other, status: args[2] }];
    return [];
  });
  const r = await new AcademyService(f.ctx).register(actor, id, {
    requestKey: randomUUID(),
  });
  assert.equal(r.status, "waitlisted");
  assert.equal(
    f.queries.some(
      (q) =>
        q.sql.includes("FROM enab.academy_resource") &&
        /FOR (UPDATE|SHARE)/.test(q.sql),
    ),
    false,
  );
});
test("Buyer B2B quota counts orders across buyers without UPDATE access to grant/policy", async () => {
  const offer = randomUUID(),
    grant = randomUUID(),
    policy = randomUUID(),
    sku = randomUUID(),
    rfq = randomUUID(),
    shop = randomUUID();
  const f = fake([], (sql) => {
    if (sql.includes("FROM enab.b2b_quote"))
      return [
        {
          id,
          rfq_id: rfq,
          offer_id: offer,
          status: "sent",
          quantity: 1,
          total: 10000,
          expires_at: "2098-01-01T00:00:00Z",
          payment_due_at: "2098-01-02T00:00:00Z",
        },
      ];
    if (sql.includes("FROM enab.b2b_rfq"))
      return [
        {
          id: rfq,
          buyer_id: actor,
          status: "open",
          deadline: "2099-01-01T00:00:00Z",
        },
      ];
    if (sql.includes("FROM enab.b2b_offer"))
      return [
        {
          id: offer,
          status: "approved",
          grant_id: grant,
          shop_id: shop,
          sku_id: sku,
          moq: 1,
          max_lot: 100,
        },
      ];
    if (sql.includes("FROM enab.b2b_grant"))
      return [
        {
          id: grant,
          policy_id: policy,
          shop_id: shop,
          status: "pilot",
          expires_at: "2099-01-01T00:00:00Z",
          sku_ids: [sku],
        },
      ];
    if (sql.includes("FROM enab.b2b_policy"))
      return [
        {
          id: policy,
          status: "active",
          data: { maxOpenOrders: 1, maxOrderValue: 100000 },
        },
      ];
    if (sql.includes("SELECT s.*")) return [{ id: shop, owner_id: other }];
    if (sql.includes("b2b_open_order_count")) return [{ count: 1 }];
    return [];
  });
  await assert.rejects(
    new B2BService(f.ctx).respond(actor, id, {
      action: "accept",
      reason: "Confirm the current quotation",
      requestKey: randomUUID(),
    }),
    denied(409),
  );
  noWrite(f.queries);
  assert.equal(
    f.queries.some(
      (q) =>
        /FROM enab.b2b_(grant|policy)/.test(q.sql) &&
        /FOR (UPDATE|SHARE)/.test(q.sql),
    ),
    false,
  );
  assert.ok(
    f.queries.some(
      (q) =>
        q.sql.includes("pg_advisory_xact_lock") &&
        q.args.includes("b2b-grant:" + grant),
    ),
  );
});

test("B2B expiry requires a B2B operator and cannot run as an arbitrary active buyer", async () => {
  const f = fake();
  await assert.rejects(new B2BService(f.ctx).expire(actor), denied(403));
  noWrite(f.queries);
});
test("Repeating cancellation of an already cancelled B2B order never releases stock twice", async () => {
  const f = fake([], (sql) =>
    sql.includes("SELECT * FROM enab.b2b_order")
      ? [{ id, buyer_id: actor, status: "cancelled" }]
      : [],
  );
  const r = await new B2BService(f.ctx).cancel(actor, id, {
    reason: "Repeat a cancelled order request",
    requestKey: randomUUID(),
  });
  assert.equal(r.status, "cancelled");
  assert.equal(
    f.queries.some(
      (q) =>
        q.sql.includes("UPDATE enab.sku") ||
        q.sql.includes("INSERT INTO enab.inventory_event"),
    ),
    false,
  );
});

test("Academy issuance with a new request key returns its existing certificate without another write", async () => {
  const existing = {
    id: randomUUID(),
    status: "issued",
    created_at: new Date().toISOString(),
  };
  const f = fake(["admin.academy.manage"], (sql) => {
    if (sql.includes("SELECT * FROM enab.academy_enrollment WHERE id="))
      return [{ id, account_id: other, course_id: id, required_units: [] }];
    if (sql.startsWith("SELECT * FROM enab.academy_resource"))
      return [
        {
          id,
          kind: "courses",
          status: "published",
          data: { certificateEnabled: true },
        },
      ];
    if (
      sql.startsWith(
        "SELECT id,status,created_at FROM enab.academy_certificate",
      )
    )
      return [existing];
    return [];
  });
  const result = await new AcademyService(f.ctx).certificate(actor, id, {
    reason: "Retry certificate request",
    requestKey: randomUUID(),
  });
  assert.deepEqual(result, existing);
  assert.equal(
    f.queries.some(({ sql }) =>
      sql.startsWith("INSERT INTO enab.academy_certificate"),
    ),
    false,
  );
});

test("Academy does not silently reissue a revoked certificate", async () => {
  const f = fake(["admin.academy.manage"], (sql) => {
    if (sql.includes("SELECT * FROM enab.academy_enrollment WHERE id="))
      return [{ id, account_id: other, course_id: id, required_units: [] }];
    if (sql.startsWith("SELECT * FROM enab.academy_resource"))
      return [
        {
          id,
          kind: "courses",
          status: "published",
          data: { certificateEnabled: true },
        },
      ];
    if (
      sql.startsWith(
        "SELECT id,status,created_at FROM enab.academy_certificate",
      )
    )
      return [{ id, status: "revoked" }];
    return [];
  });
  await assert.rejects(
    new AcademyService(f.ctx).certificate(actor, id, {
      reason: "Do not reissue revoked certificate",
      requestKey: randomUUID(),
    }),
    denied(409),
  );
  noWrite(f.queries);
});

test("All active data screens resolve to a permission-matched projection", () => {
  const tables = { ...adminTables, ...sourceTables };
  for (const s of adminScreens) {
    if (s.adapter === "table")
      assert.equal(tables[s.id]?.permission, s.permission, s.id);
  }

  for (const [id, t] of Object.entries(operationTables)) {
    assert.equal(adminScreens.find((s) => s.id === id)?.adapter, "table");
    assert.doesNotMatch(t.select, /admin_ops|cuog\./i);
  }
});
test("Reference scope is enforced in counts and rows, including filter and paging parameters", async () => {
  const f = fake(["admin.orders.read"], (sql) =>
    sql.startsWith("SELECT count") ? [{ total: 1 }] : [],
  );
  const svc = new AdminService(f.ctx);
  await svc.list(actor, "order-timeline", { ref: id, page: 2 });
  assert.equal(f.queries.length, 2);
  for (const q of f.queries) {
    assert.match(q.sql, /v.order_id=\$3::uuid/);
    assert.equal(q.args[2], id);
    assert.ok(!q.sql.includes(id));
  }
  assert.match(
    f.queries[1].sql,
    /ORDER BY v.occurred_at DESC NULLS LAST, v.id LIMIT \$4 OFFSET \$5/,
  );
  assert.deepEqual(f.queries[1].args, ["", "", id, 12, 12]);
  await assert.rejects(svc.list(actor, "payments", { ref: id }), denied(403));
  await assert.rejects(
    svc.list(actor, "orders", { productId: id }),
    denied(400),
  );
  await assert.rejects(
    async () => svc.list(actor, "constructor", {}),
    denied(404),
  );
  assert.equal(f.queries.length, 2);
});
test("Queue totals select only permitted domains and sort by pending workload", async () => {
  const f = fake([], (sql) =>
    sql.includes("unnest")
      ? [{ code: "admin.community.read" }]
      : [
          { idx: 0, pending: 1, total: 7 },
          { idx: 1, pending: 3, total: 4 },
        ],
  );
  const result = await new AdminService(f.ctx).summary(actor);
  assert.deepEqual(
    result.queues.map((q) => q.screen),
    ["moderation-appeals", "reports"],
  );
  assert.deepEqual(f.queries[1].args, []);
  assert.doesNotMatch(
    f.queries[1].sql,
    /enab\.(sales_order|payment|academy|b2b)/,
  );
});

test("Review scope is applied before the page limit and does not use the seller's own edit access", async () => {
  const f = fake(["listing.review", "application.review"]);
  await new WorkspaceApplications(f.ctx).list(actor, false, { shopId: id });
  await new WorkspaceProducts(f.ctx).submissions(actor, id, true);
  const [apps, products] = f.queries;
  for (const q of f.queries) {
    assert.deepEqual(q.args, [actor, true, id, true]);
    assert.ok(
      q.sql.indexOf("$3::uuid") >= 0 &&
        q.sql.indexOf("$3::uuid") < q.sql.lastIndexOf("LIMIT"),
    );
    assert.match(q.sql, /NOT \$4::boolean/);
  }
  assert.match(apps.sql, /selected.id IS NOT NULL/);
  assert.ok(products.sql.includes(listingReviewScope));
});
test("An already decided assessment cannot issue a second Pilot grant", async () => {
  const f = fake(["admin.b2b.manage"], (sql) =>
    sql.includes("FROM enab.b2b_assessment")
      ? [{ id, status: "approved", submitted_by: other, shop_id: other }]
      : [],
  );
  await assert.rejects(
    new B2BService(f.ctx).grant(actor, {
      assessmentId: id,
      policyId: other,
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
      reason: "Đánh giá lại hồ sơ đã duyệt",
      requestKey: randomUUID(),
    }),
    denied(409),
  );
  noWrite(f.queries);
});

test("Audit projects only account status transitions, never private reasons", async () => {
  const action = "admin.account.status";
  const status_change = JSON.stringify({before:"active",after:"locked",reason:"private"});
  const f = fake(["admin.audit.read"], sql => sql.startsWith("SELECT count") ? [{total:3}] : [
    {action,status_change}, {action,status_change:"private"}, {action:"other",status_change},
  ]);
  const result = await new AdminService(f.ctx).list(actor,"audit",{});
  assert.deepEqual(result.items.map(r=>[r.before_status,r.after_status]),[["active","locked"],[null,null],[null,null]]);
  assert.doesNotMatch(JSON.stringify(result),/private|status_change/);
});

test("B2B admin responses only carry the evidence needed by the selected review", async () => {
  const record = {
    id, revision: 3, status: "submitted",
    gates: { identity: { result: "pass", evidence: "Đã đối chiếu", reviewedBy: "private" } },
    data: { moq: 5, capacity: 10, requestKey: "private", shopId: "private" },
  };
  const f = fake(["admin.b2b.read"], (sql) =>
    sql.startsWith("SELECT count") ? [{ total: 1 }] : [record],
  );
  for (const screen of ["b2b-assessments", "b2b-app", "capability-review"]) {
    const result = await new AdminService(f.ctx).list(actor, screen, {});
    assert.doesNotMatch(JSON.stringify(result), /private/);
    const item = result.items[0];
    assert.equal(item.revision, 3);
    if (screen === "capability-review") {
      assert.equal(item.data.capacity, 10);
      assert.ok(!("gates" in item));
    } else {
      assert.equal(item.gates.identity.result, "pass");
      assert.ok(!("data" in item));
    }
  }
});

test("Finance exceptions include value and currency mismatches without modifying orders", async () => {
  const t = operationTables["payment-exceptions"];
  assert.match(t.select,/p.amount <> o.total/);
  assert.match(t.select,/p.currency <> o.currency/);
  assert.doesNotMatch(t.select,/\b(update|delete|insert)\b/i);
  await assert.rejects(new AdminService(fake(["admin.orders.read"]).ctx).list(actor,"payment-exceptions",{}),denied(403));
});
