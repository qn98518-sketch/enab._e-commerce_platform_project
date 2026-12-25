// Real Supabase Academy learner/RLS tests. All fixture writes always ROLLBACK.
import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { HttpException } from "@nestjs/common";
import type { Pool } from "pg";
import { createPool } from "../src/database";
import { WorkspaceContext } from "../src/workspace/context";
import { AcademyService } from "../src/academy/service";
import { AcademyLearner } from "../src/academy/learner";
const checks: string[] = [];
let stage = "plan",
  lastDbError: unknown;
const nonce = () => ({ requestKey: randomUUID() }),
  reason = "Academy UAT, tất cả dữ liệu luôn ROLLBACK.";
const denied = (s: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === s;
const ok = (s: string) => {
  checks.push(s);
  console.log("PASS " + s);
};
async function main() {
  if (!process.argv.includes("--run")) {
    console.log(
      JSON.stringify({
        connectionOpened: false,
        migration: "20261225110000",
        writes: "outer ROLLBACK only",
      }),
    );
    return;
  }
  const pool = createPool(),
    c = await pool.connect();
  let outer = false;
  const ids: string[] = [];
  try {
    await c.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    outer = true;
    await c.query("SET LOCAL statement_timeout='15s'");
    await c.query("SET LOCAL lock_timeout='3s'");
    assert.equal(
      (await c.query("SELECT current_user AS role")).rows[0].role,
      "enab_app",
    );
    const people = (
      await c.query(
        "SELECT id,lower(email) AS email FROM enab.account WHERE lower(email)=ANY($1::text[]) AND status='active' AND email_verified_at IS NOT NULL AND closed_at IS NULL",
        [["qn98518@gmail.com", "quannmth03121@fpt.edu.vn"]],
      )
    ).rows;
    const owner = people.find((x) => x.email === "qn98518@gmail.com")?.id,
      reviewer = people.find((x) => x.email === "quannmth03121@fpt.edu.vn")?.id;
    assert.ok(owner && reviewer && owner !== reviewer);
    const learner = (
      await c.query(
        `SELECT a.id FROM enab.account a WHERE a.status='active' AND a.closed_at IS NULL AND a.email_verified_at IS NOT NULL AND a.id<>ALL($1::uuid[]) AND NOT EXISTS(SELECT FROM enab.account_roles ar JOIN enab.role_permissions rp ON rp.role_code=ar.role_code WHERE ar.user_id=a.id AND ar.revoked_at IS NULL AND (ar.expires_at IS NULL OR ar.expires_at>clock_timestamp()) AND rp.permission_code LIKE 'admin.%') LIMIT 1`,
        [[owner, reviewer]],
      )
    ).rows[0]?.id;
    assert.ok(learner);
    const client = {
      async query(sql: string, args?: unknown[]) {
        if (sql.startsWith("BEGIN"))
          return c.query("SAVEPOINT academy_request");
        if (sql === "COMMIT")
          return c.query("RELEASE SAVEPOINT academy_request");
        if (sql === "ROLLBACK") {
          await c.query("ROLLBACK TO SAVEPOINT academy_request");
          return c.query("RELEASE SAVEPOINT academy_request");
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
      academy = new AcademyService(ctx),
      study = new AcademyLearner(ctx);
    async function save(kind: string, data: unknown) {
      const r = await academy.save(owner, kind, { data, ...nonce() });
      ids.push(r.id);
      return r;
    }
    async function approve(r: any) {
      r = await academy.lifecycle(owner, r.id, {
        action: "submit",
        revision: r.revision,
        reason,
        ...nonce(),
      });
      return academy.lifecycle(reviewer, r.id, {
        action: "approve",
        revision: r.revision,
        reason,
        ...nonce(),
      });
    }
    stage = "authoring";
    let instructor = await save("instructors", {
      name: "Hệ thống enab UAT",
      expertise: reason,
      accountId: owner,
      consentUntil: new Date(Date.now() + 7 * 86400000).toISOString(),
    });
    instructor = await approve(instructor);
    instructor = await academy.lifecycle(owner, instructor.id, {
      action: "publish",
      revision: instructor.revision,
      reason,
      ...nonce(),
    });
    let course = await save("courses", {
      title: "UAT course " + randomUUID(),
      description: reason,
      instructorId: instructor.id,
      category: "UAT",
      level: "beginner",
      passingScore: 70,
      certificateEnabled: true,
    });
    const base = {
      courseId: course.id,
      parentId: null,
      body: reason,
      required: true,
      durationMinutes: 0,
      resourceUrl: null,
      transcript: "",
      alt: "",
      passingScore: null,
    };
    let lesson = await save("units", {
      ...base,
      kind: "lesson",
      title: "UAT text lesson",
      order: 0,
    });
    lesson = await approve(lesson);
    let quiz = await save("units", {
      ...base,
      kind: "exercise",
      title: "UAT quiz",
      order: 1,
      passingScore: 70,
      quiz: [
        {
          id: "q1",
          prompt: "UAT chọn đáp án B",
          options: ["A", "B"],
          correctIndex: 1,
        },
      ],
    });
    quiz = await approve(quiz);
    assert.equal(JSON.stringify(quiz.data).includes("correctIndex"), false);
    course = await approve(course);
    course = await academy.lifecycle(owner, course.id, {
      action: "publish",
      revision: course.revision,
      reason,
      ...nonce(),
    });
    let detail = await study.detail(learner, course.id);
    assert.equal(detail.enrollment, null);
    assert.equal(
      detail.units.some((u) => u.data.body),
      false,
    );
    const outline = JSON.stringify(await study.overview(course.id));
    assert.equal(outline.includes("correctIndex"), false);
    assert.equal(outline.includes(owner), false);
    assert.equal(outline.includes("resourceUrl"), false);
    const e = await academy.enroll(learner, course.id, nonce());
    ok(
      "Course independently reviewed, public/unenrolled outlines omit media/private identities and quiz answers",
    );
    stage = "notes";
    const body = {
      revision: 0,
      note: "UAT private note",
      positionSeconds: 12,
      ...nonce(),
    };
    let state = await study.state(learner, e.id, lesson.id, body);
    assert.equal(state.revision, 1);
    assert.equal(
      (await study.state(learner, e.id, lesson.id, body)).revision,
      1,
    );
    await assert.rejects(
      study.state(learner, e.id, lesson.id, { ...body, ...nonce() }),
      denied(409),
    );
    await assert.rejects(
      study.state(reviewer, e.id, lesson.id, { ...body, ...nonce() }),
      denied(404),
    );
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [reviewer]);
    assert.equal(
      (
        await c.query(
          "SELECT unit_id FROM enab.academy_learning_state WHERE enrollment_id=$1",
          [e.id],
        )
      ).rowCount,
      0,
    );
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [learner]);
    assert.equal(
      (
        await c.query(
          "SELECT unit_id FROM enab.academy_quiz_key WHERE unit_id=$1",
          [quiz.id],
        )
      ).rowCount,
      0,
    );
    detail = await study.detail(learner, course.id);
    assert.equal(detail.states[0].note, body.note);
    assert.equal(JSON.stringify(detail).includes("correctIndex"), false);
    ok(
      "Notes/resume saved once on retry, stale overwrite and another account denied; Admin cannot read another learner notes and learner cannot read quiz keys",
    );
    stage = "grading";
    quiz = (await academy.list(owner, "units", { q: "UAT quiz" })).items.find(
      (u: any) => u.id === quiz.id,
    );
    assert.ok(quiz);
    const request = { revision: quiz.revision, answers: { q1: 1 }, ...nonce() };
    const result = await study.quiz(learner, e.id, quiz.id, request);
    assert.equal(result.score, 100);
    assert.equal(
      (await study.quiz(learner, e.id, quiz.id, request)).id,
      result.id,
    );
    await assert.rejects(
      study.quiz(reviewer, e.id, quiz.id, { ...request, ...nonce() }),
      denied(404),
    );
    await assert.rejects(
      study.quiz(learner, e.id, quiz.id, {
        ...request,
        answers: { q1: 0 },
        ...nonce(),
      }),
      denied(409),
    );
    await academy.complete(learner, e.id, lesson.id, nonce());
    const mine = await study.mine(learner);
    assert.equal(
      mine.items.find((x: any) => x.id === course.id)?.progress,
      100,
    );
    const cert = await academy.certificate(owner, e.id, { reason, ...nonce() });
    assert.ok(cert.id);
    ok(
      "Server grades private reviewed answer keys, replay does not duplicate submission, changed answers/foreign ownership denied, progress reaches 100 only after required lesson and quiz",
    );
    stage = "workshops";
    let workshop = await save("workshops", {
      title: "UAT workshop " + randomUUID(),
      description: reason,
      courseId: null,
      startsAt: new Date(Date.now() + 2 * 86400000).toISOString(),
      endsAt: new Date(Date.now() + 2 * 86400000 + 3600000).toISOString(),
      capacity: 1,
      location: "UAT không tổ chức thật",
      joinUrl: "https://example.com/enab-uat-meeting",
    });
    workshop = await approve(workshop);
    workshop = await academy.lifecycle(owner, workshop.id, {
      action: "publish",
      revision: workshop.revision,
      reason,
      ...nonce(),
    });
    assert.equal(
      JSON.stringify(await study.workshops()).includes("enab-uat-meeting"),
      false,
    );
    const registration = await academy.register(learner, workshop.id, nonce());
    assert.equal(registration.status, "confirmed");
    const waitlisted = await academy.register(reviewer, workshop.id, nonce());
    assert.equal(waitlisted.status, "waitlisted");
    assert.equal(
      (await study.schedule(learner)).items.find(
        (x: any) => x.id === registration.id,
      )?.join_url,
      "https://example.com/enab-uat-meeting",
    );
    assert.equal(
      (await study.schedule(reviewer)).items.find(
        (x: any) => x.id === waitlisted.id,
      )?.join_url,
      null,
    );
    await assert.rejects(
      study.cancelRegistration(reviewer, registration.id, nonce()),
      denied(404),
    );
    await study.cancelRegistration(learner, registration.id, nonce());
    assert.equal(
      (await study.schedule(learner)).items.find(
        (x: any) => x.id === registration.id,
      )?.join_url,
      null,
    );
    assert.equal(
      (await study.cancelRegistration(learner, registration.id, nonce()))
        .status,
      "cancelled",
    );
    ok(
      "Workshop link stays private to confirmed learner, full capacity waitlists, foreign cancellation denied and own cancellation removes join link without duplicate changes",
    );
    stage = "support";
    const supportInput = {
      title: "UAT learning support " + randomUUID(),
      body: reason,
      category: "UAT",
      channel: "text",
      mentorId: null,
      ...nonce(),
    };
    const support = await study.support(learner, supportInput);
    assert.equal((await study.support(learner, supportInput)).id, support.id);
    assert.ok(
      (await study.supportList(learner)).requests.some(
        (x: any) => x.id === support.id,
      ),
    );
    assert.equal(
      (await study.supportList(reviewer)).requests.some(
        (x: any) => x.id === support.id,
      ),
      false,
    );
    ok(
      "Learning support is created once on retry and personal request list excludes another account requests",
    );
    stage = "rollback";
    await c.query("ROLLBACK");
    outer = false;
    await c.query("BEGIN READ ONLY");
    outer = true;
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [owner]);
    assert.equal(
      (
        await c.query(
          "SELECT id FROM enab.academy_resource WHERE id=ANY($1::uuid[])",
          [ids],
        )
      ).rowCount,
      0,
    );
    await c.query("ROLLBACK");
    outer = false;
    ok(
      "All resources, notes, answers, submissions, certificates and audit fixtures rolled back",
    );
    writeFileSync(
      resolve(__dirname, "../../../../tools/academy/cloud-result.json"),
      JSON.stringify(
        {
          passed: true,
          checks,
          at: new Date().toISOString(),
          scope:
            "enab_app service/RLS, all fixtures ROLLBACK; not signed-in browser UAT",
        },
        null,
        2,
      ),
    );
  } finally {
    if (outer) await c.query("ROLLBACK").catch(() => {});
    c.release();
    await pool.end();
  }
}
main().catch((e) => {
  const result = {
    passed: false,
    stage,
    checks,
    status: e instanceof HttpException ? e.getStatus() : undefined,
    errorType: e?.constructor?.name,
    database: lastDbError,
    at: new Date().toISOString(),
  };
  writeFileSync(
    resolve(__dirname, "../../../../tools/academy/cloud-result.json"),
    JSON.stringify(result, null, 2),
  );
  console.error(JSON.stringify(result));
  process.exitCode = 1;
});
