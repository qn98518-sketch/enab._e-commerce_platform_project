// Real hosted runtime tests, one outer ROLLBACK. No accounts, roles, or providers are provisioned here.
import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { HttpException } from "@nestjs/common";
import type { Pool } from "pg";
import { createPool } from "../src/database";
import { WorkspaceContext } from "../src/workspace/context";
import { CmsService } from "../src/cms/service";
import { AcademyService } from "../src/academy/service";
import { CommunityService } from "../src/community/service";
import { B2BService } from "../src/b2b/service";
import { AdminCatalog } from "../src/admin/catalog";
const checks: string[] = [],
  skipped: string[] = [];
let stage = "plan",
  lastDbError: unknown;
const nonce = () => ({ requestKey: randomUUID() }),
  reason =
    "UAT Admin trong transaction ROLLBACK, không công bố hay giao dịch thật.";
const future = (days: number) =>
  new Date(Date.now() + days * 86400000).toISOString();
const denied = (status: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === status;
const ok = (name: string) => {
  checks.push(name);
  console.log("PASS " + name);
};
async function main() {
  if (!process.argv.includes("--run")) {
    console.log(
      JSON.stringify({
        mode: "plan",
        connectionOpened: false,
        requires:
          "six approved migrations and the explicitly approved five-domain QA roles",
        domains: ["catalog", "cms", "academy", "community", "b2b"],
        scope: "service/SQL/RLS under enab_app, not browser Auth UAT",
        writes: "all business fixtures in one outer ROLLBACK",
      }),
    );
    return;
  }
  const pool = createPool(),
    c = await pool.connect(),
    suffix = randomUUID().replaceAll("-", "").slice(0, 16),
    contentIds: string[] = [],
    resourceIds: string[] = [],
    categoryIds: string[] = [],
    recordIds: string[] = [];
  let inTransaction = false;
  try {
    stage = "runtime-role";
    assert.equal(
      (await c.query("SELECT current_user AS role")).rows[0].role,
      "enab_app",
    );
    await c.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    inTransaction = true;
    await c.query("SET LOCAL statement_timeout='15s'");
    await c.query("SET LOCAL lock_timeout='3s'");
    assert.ok(
      (
        await c.query(
          "SELECT to_regclass('enab.cms_command') IS NOT NULL AS ready",
        )
      ).rows[0].ready,
      "Approved Admin migrations must already be applied",
    );
    const accounts = (
      await c.query(
        "SELECT id,lower(email) AS email FROM enab.account WHERE lower(email)=ANY($1::text[]) AND status='active' AND closed_at IS NULL AND email_verified_at IS NOT NULL",
        [["qn98518@gmail.com", "quannmth03121@fpt.edu.vn"]],
      )
    ).rows;
    const owner = accounts.find((a) => a.email === "qn98518@gmail.com")?.id,
      reviewer = accounts.find(
        (a) => a.email === "quannmth03121@fpt.edu.vn",
      )?.id;
    assert.ok(
      owner && reviewer && owner !== reviewer,
      "Two existing selected verified QA accounts required",
    );
    for (const actor of [owner, reviewer])
      for (const domain of ["catalog", "cms", "academy", "community", "b2b"]) {
        assert.ok(
          (
            await c.query("SELECT enab.has_permission($1,$2) AS ok", [
              actor,
              "admin." + domain + ".manage",
            ])
          ).rows[0].ok,
          "The specifically approved QA roles are required; never self-provision",
        );
      }
    const ordinary = (
      await c.query(
        `SELECT a.id FROM enab.account a WHERE a.status='active' AND a.closed_at IS NULL AND a.email_verified_at IS NOT NULL AND a.id<>ALL($1::uuid[]) AND NOT EXISTS(SELECT FROM enab.account_roles ar JOIN enab.role_permissions rp ON rp.role_code=ar.role_code WHERE ar.user_id=a.id AND ar.revoked_at IS NULL AND (ar.expires_at IS NULL OR ar.expires_at>clock_timestamp()) AND rp.permission_code LIKE 'admin.%') LIMIT 1`,
        [[owner, reviewer]],
      )
    ).rows[0]?.id;
    assert.ok(
      ordinary,
      "An existing ordinary account is required for read/isolation tests; do not create or grant one",
    );
    const client = {
      async query(sql: string, args?: unknown[]) {
        if (sql.startsWith("BEGIN")) return c.query("SAVEPOINT admin_request");
        if (sql === "COMMIT") return c.query("RELEASE SAVEPOINT admin_request");
        if (sql === "ROLLBACK") {
          await c.query("ROLLBACK TO SAVEPOINT admin_request");
          return c.query("RELEASE SAVEPOINT admin_request");
        }
        try {
          return await c.query(sql, args);
        } catch (e) {
          const x = e as {
            code?: string;
            message?: string;
            constraint?: string;
          };
          lastDbError = {
            code: x.code,
            constraint: x.constraint,
            permission: x.message?.match(
              /permission denied for (?:table|sequence|function) [\w.]+/,
            )?.[0],
          };
          throw e;
        }
      },
      release() {},
    };
    const runtime = {
      connect: async () => client,
      query: (sql: string, args?: unknown[]) => client.query(sql, args),
    } as unknown as Pool;
    const ctx = new WorkspaceContext(runtime),
      cms = new CmsService(ctx),
      academy = new AcademyService(ctx),
      community = new CommunityService(ctx),
      b2b = new B2BService(ctx),
      catalog = new AdminCatalog(ctx);
    ok("Actual enab_app connection and approved domain roles verified");
    stage = "catalog";
    const categoryBody = {
      name: "UAT Admin parent " + suffix,
      parentId: null,
      originEvidenceRequired: false,
      attributes: [{ key: "chat_lieu", label: "Chất liệu", required: true }],
      reason,
      ...nonce(),
    };
    const parent = await catalog.category(owner, categoryBody);
    categoryIds.push(parent.id);
    assert.equal(parent.active, false);
    const child = await catalog.category(owner, {
      ...categoryBody,
      name: "UAT Admin child " + suffix,
      parentId: parent.id,
      ...nonce(),
    });
    categoryIds.push(child.id);
    await assert.rejects(
      catalog.category(
        owner,
        {
          ...categoryBody,
          revision: parent.rules.revision,
          parentId: child.id,
          ...nonce(),
        },
        parent.id,
      ),
      denied(409),
    );
    await assert.rejects(
      catalog.category(
        owner,
        { ...categoryBody, revision: 0, ...nonce() },
        parent.id,
      ),
      denied(409),
    );
    await assert.rejects(
      catalog.category(ordinary, {
        ...categoryBody,
        name: "Forbidden " + suffix,
        ...nonce(),
      }),
      denied(403),
    );
    ok(
      "Category draft/attributes, stale revision, cycle and unauthorized writes checked",
    );
    stage = "cms-banner";
    const data = {
      summary: "UAT nội dung công khai, không lưu sau test.",
      image: "/craft.jpg",
      alt: "Ảnh sản phẩm tham khảo",
      href: "/products",
      buttonLabel: "Khám phá",
      eyebrow: "UAT",
      slot: "homepage-hero",
      position: 0,
      skuIds: [],
      shopIds: [],
      sourceLabel: "UAT ROLLBACK",
      sourceUrl: "",
      imageCredit: "Ảnh tham khảo",
    };
    const bannerBody = {
      kind: "banner",
      channel: "marketplace",
      slug: "uat-banner-" + suffix,
      title: "UAT Admin banner " + suffix,
      body: reason,
      data,
      subjectId: null,
      publishAt: null,
      endsAt: null,
      ...nonce(),
    };
    let banner = await cms.save(owner, bannerBody);
    contentIds.push(banner.id);
    const replay = await cms.save(owner, bannerBody);
    assert.equal(replay.id, banner.id);
    banner = await cms.action(owner, banner.id, {
      action: "submit",
      revision: banner.revision,
      reason,
      ...nonce(),
    });
    await assert.rejects(
      cms.action(owner, banner.id, {
        action: "approve",
        revision: banner.revision,
        reason,
        ...nonce(),
      }),
      denied(403),
    );
    banner = await cms.action(reviewer, banner.id, {
      action: "approve",
      revision: banner.revision,
      reason,
      ...nonce(),
    });
    banner = await cms.action(owner, banner.id, {
      action: "publish",
      revision: banner.revision,
      reason,
      ...nonce(),
    });
    assert.ok(
      (
        await cms.publicList({ kind: "banner", channel: "marketplace" })
      ).items.some((x: { id: string }) => x.id === banner.id),
    );
    await assert.rejects(
      cms.save(
        owner,
        { ...bannerBody, revision: banner.revision, ...nonce() },
        banner.id,
      ),
      denied(409),
    );
    await assert.rejects(cms.preview(ordinary, banner.id), denied(404));
    banner = await cms.action(reviewer, banner.id, {
      action: "hide",
      revision: banner.revision,
      reason,
      ...nonce(),
    });
    assert.equal(
      (
        await cms.publicList({ kind: "banner", channel: "marketplace" })
      ).items.some((x: { id: string }) => x.id === banner.id),
      false,
    );
    ok(
      "CMS create/replay/independent review/publication/immutability/hide and preview isolation checked",
    );
    stage = "cms-consent";
    let story = await cms.save(owner, {
      ...bannerBody,
      kind: "story",
      slug: "uat-story-" + suffix,
      subjectId: owner,
      data: { ...data, slot: "story" },
      ...nonce(),
    });
    contentIds.push(story.id);
    const consentBody = {
      accepted: true,
      purpose: "story",
      dataRevision: story.dataRevision,
      expiresAt: future(1),
      version: "uat-rollback-only",
      ...nonce(),
    };
    await assert.rejects(
      cms.consent(reviewer, story.id, consentBody),
      denied(403),
    );
    const consent = await cms.consent(owner, story.id, consentBody);
    await cms.consent(owner, story.id, { ...consentBody, ...nonce() });
    story = await cms.action(owner, story.id, {
      action: "submit",
      revision: story.revision,
      reason,
      ...nonce(),
    });
    story = await cms.action(reviewer, story.id, {
      action: "approve",
      revision: story.revision,
      reason,
      ...nonce(),
    });
    story = await cms.action(owner, story.id, {
      action: "publish",
      revision: story.revision,
      reason,
      ...nonce(),
    });
    assert.ok(
      (
        await cms.publicList({ kind: "story", channel: "marketplace" })
      ).items.some((x: { id: string }) => x.id === story.id),
    );
    await cms.withdraw(owner, consent.id, nonce());
    assert.equal(
      (
        await cms.publicList({ kind: "story", channel: "marketplace" })
      ).items.some((x: { id: string }) => x.id === story.id),
      false,
    );
    assert.equal(
      (await cms.preview(owner, story.id)).consents.filter(
        (x: { withdrawn_at: unknown }) => !x.withdrawn_at,
      ).length,
      0,
    );
    ok(
      "Story consent requires its subject, withdrawal revokes repeat consents and immediately removes public visibility",
    );
    stage = "academy";
    const saveResource = async (entity: string, body: unknown) => {
      const r = await academy.save(owner, entity, { data: body, ...nonce() });
      resourceIds.push(r.id);
      return r;
    };
    const approveResource = async (r: any) => {
      r = await academy.lifecycle(owner, r.id, {
        action: "submit",
        revision: r.revision,
        reason,
        ...nonce(),
      });
      await assert.rejects(
        academy.lifecycle(owner, r.id, {
          action: "approve",
          revision: r.revision,
          reason,
          ...nonce(),
        }),
        denied(403),
      );
      return academy.lifecycle(reviewer, r.id, {
        action: "approve",
        revision: r.revision,
        reason,
        ...nonce(),
      });
    };
    let instructor = await saveResource("instructors", {
      name: "UAT giảng viên " + suffix,
      expertise: reason,
      accountId: owner,
      consentUntil: future(7),
    });
    instructor = await approveResource(instructor);
    let course = await saveResource("courses", {
      title: "UAT khóa học " + suffix,
      description: reason,
      instructorId: instructor.id,
      category: "UAT",
      level: "beginner",
      passingScore: 70,
      certificateEnabled: true,
    });
    let lesson = await saveResource("units", {
      courseId: course.id,
      parentId: null,
      kind: "lesson",
      title: "UAT bài học " + suffix,
      body: reason,
      order: 0,
      required: true,
      durationMinutes: 0,
      resourceUrl: null,
      transcript: "",
      alt: "",
      passingScore: null,
    });
    lesson = await approveResource(lesson);
    course = await approveResource(course);
    course = await academy.lifecycle(owner, course.id, {
      action: "publish",
      revision: course.revision,
      reason,
      ...nonce(),
    });
    assert.ok(
      (await academy.course(ordinary, course.id)).units.some(
        (u: { id: string }) => u.id === lesson.id,
      ),
    );
    const enrollment = await academy.enroll(ordinary, course.id, nonce());
    assert.ok(
      enrollment.required_units.some((u: { id: string }) => u.id === lesson.id),
    );
    await assert.rejects(
      academy.certificate(owner, enrollment.id, { reason, ...nonce() }),
      denied(409),
    );
    await academy.complete(ordinary, enrollment.id, lesson.id, nonce());
    stage = "academy-certificate";
    const certificate = await academy.certificate(owner, enrollment.id, {
      reason,
      ...nonce(),
    });
    assert.ok(certificate.id);
    stage = "academy-certificate-retry";
    const secondCertificate = await academy.certificate(owner, enrollment.id, {
      reason,
      ...nonce(),
    });
    assert.equal(secondCertificate.id, certificate.id);
    ok(
      "Academy independently approves and atomically publishes lessons; ordinary enrollment/progress and certificate eligibility/replay checked",
    );
    stage = "workshop-capacity";
    let workshop = await saveResource("workshops", {
      title: "UAT workshop " + suffix,
      description: reason,
      courseId: null,
      startsAt: future(2),
      endsAt: future(3),
      capacity: 1,
      location: "UAT không tổ chức thật",
      joinUrl: null,
    });
    workshop = await approveResource(workshop);
    workshop = await academy.lifecycle(owner, workshop.id, {
      action: "publish",
      revision: workshop.revision,
      reason,
      ...nonce(),
    });
    assert.equal(
      (await academy.register(owner, workshop.id, nonce())).status,
      "confirmed",
    );
    assert.equal(
      (await academy.register(ordinary, workshop.id, nonce())).status,
      "waitlisted",
    );
    ok(
      "Workshop capacity counts other learners despite RLS and does not require resource UPDATE permission",
    );
    stage = "community";
    const recordBody = {
      kind: "post",
      title: "UAT bài viết " + suffix,
      body: reason,
      parentId: null,
      groupId: null,
      topicId: null,
      targetAccountId: null,
      ...nonce(),
    };
    let post = await community.create(owner, recordBody);
    recordIds.push(post.id);
    await assert.rejects(
      community.moderate(owner, post.id, {
        action: "publish",
        revision: post.revision,
        reason,
        ...nonce(),
      }),
      denied(403),
    );
    post = await community.moderate(reviewer, post.id, {
      action: "publish",
      revision: post.revision,
      reason,
      ...nonce(),
    });
    const comment = await community.create(ordinary, {
      ...recordBody,
      kind: "comment",
      parentId: post.id,
      ...nonce(),
    });
    recordIds.push(comment.id);
    let mentor = await community.create(owner, {
      ...recordBody,
      kind: "mentor",
      ...nonce(),
    });
    recordIds.push(mentor.id);
    mentor = await community.moderate(reviewer, mentor.id, {
      action: "approve",
      revision: mentor.revision,
      reason,
      ...nonce(),
    });
    let request = await community.create(reviewer, {
      ...recordBody,
      kind: "mentor_request",
      parentId: mentor.id,
      ...nonce(),
    });
    recordIds.push(request.id);
    // Cases are assigned and resolved, not approved like public mentor profiles.
    await assert.rejects(
      community.moderate(owner, request.id, {
        action: "approve",
        revision: request.revision,
        reason,
        ...nonce(),
      }),
      denied(409),
    );
    await community.moderate(owner, request.id, {
      action: "assign",
      revision: request.revision,
      reason,
      ...nonce(),
    });
    await community.moderate(owner, request.id, {
      action: "resolve",
      revision: request.revision + 1,
      reason,
      ...nonce(),
    });
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [ordinary]);
    assert.equal(
      (
        await c.query("SELECT id FROM enab.community_record WHERE id=$1", [
          request.id,
        ])
      ).rowCount,
      0,
    );
    assert.throws(() => community.startLive(owner, randomUUID()), denied(503));
    ok(
      "Community public-parent comments work without UPDATE; private resolved requests stay isolated and video start remains disabled",
    );
    stage = "b2b-policy";
    const policyData = {
      title: "UAT policy " + suffix,
      periodDays: 90,
      minSample: 1,
      minCompletionPct: 0,
      minOnTimePct: 0,
      maxDefectPct: 100,
      minRating: 1,
      maxOpenOrders: 1,
      maxOrderValue: 1000000,
      methodology: reason,
    };
    let policy = await b2b.savePolicy(owner, { data: policyData, ...nonce() });
    assert.equal(policy.status, "draft");
    policy = await b2b.policyAction(owner, policy.id, {
      action: "submit",
      revision: policy.revision,
      reason,
      ...nonce(),
    });
    await assert.rejects(
      b2b.policyAction(owner, policy.id, {
        action: "approve",
        revision: policy.revision,
        reason,
        ...nonce(),
      }),
      denied(403),
    );
    policy = await b2b.policyAction(reviewer, policy.id, {
      action: "approve",
      revision: policy.revision,
      reason,
      ...nonce(),
    });
    assert.equal(policy.status, "approved");
    await assert.rejects(
      b2b.savePolicy(ordinary, { data: policyData, ...nonce() }),
      denied(403),
    );
    ok(
      "B2B thresholds remain draft until independent review; policy permissions checked without activating an operational policy",
    );
    skipped.push(
      "B2B Gate/grant/quote/hold/expiry concurrency and financial prerequisite checks require the next scoped test pass; this test never fakes a verified payout account.",
    );
    stage = "rollback";
    await c.query("ROLLBACK");
    inTransaction = false;
    await c.query("BEGIN READ ONLY");
    inTransaction = true;
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [owner]);
    for (const [table, ids] of [
      ["content", contentIds],
      ["academy_resource", resourceIds],
      ["category", categoryIds],
      ["community_record", recordIds],
    ] as const) {
      assert.equal(
        (
          await c.query(
            `SELECT count(*)::integer AS n FROM enab.${table} WHERE id=ANY($1::uuid[])`,
            [ids],
          )
        ).rows[0].n,
        0,
      );
    }
    await c.query("ROLLBACK");
    inTransaction = false;
    ok(
      "All test content, learning resources, categories and community records are absent after ROLLBACK",
    );
    const result = {
      passed: true,
      checks,
      skipped,
      scope:
        "hosted Supabase enab_app service/RLS test; outer ROLLBACK; no browser Auth claims",
      at: new Date().toISOString(),
    };
    writeFileSync(
      resolve(
        __dirname,
        "../../../../tools/admin-portal/domain-cloud-result.json",
      ),
      JSON.stringify(result, null, 2),
    );
    console.log(
      JSON.stringify({
        passed: true,
        checks: checks.length,
        skipped: skipped.length,
      }),
    );
  } finally {
    if (inTransaction) await c.query("ROLLBACK").catch(() => {});
    c.release();
    await pool.end();
  }
}
main().catch((e) => {
  const result = {
    passed: false,
    stage,
    checks,
    skipped,
    errorType: e?.constructor?.name,
    status: e instanceof HttpException ? e.getStatus() : undefined,
    database: lastDbError,
    at: new Date().toISOString(),
  };
  writeFileSync(
    resolve(
      __dirname,
      "../../../../tools/admin-portal/domain-cloud-result.json",
    ),
    JSON.stringify(result, null, 2),
  );
  console.error(JSON.stringify(result));
  process.exitCode = 1;
});
