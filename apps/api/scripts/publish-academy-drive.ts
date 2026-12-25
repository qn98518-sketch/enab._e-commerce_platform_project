// Exact user-approved release of 37 existing Drive videos. No role grants or fabricated transcripts.
// Default plan; --run tests and ROLLBACK; --run --commit publishes the reviewed existing resources.
import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Pool } from "pg";
import {
  academyMedia,
  academyPendingTranscriptNotice,
} from "@enab/shared/academy";
import { createPool } from "../src/database";
import { WorkspaceContext } from "../src/workspace/context";
import { AcademyService } from "../src/academy/service";
import { AcademyLearner } from "../src/academy/learner";
const folder = "122Zl0MpJjM7XAbJ2MfGRuU_aXkxROp2o",
  prefix = "drive:" + folder + ":";
const reason =
  "Theo yêu cầu chủ dự án ngày25/12/2026: cho mở video, ghi rõ chưa có bản chữ/phụ đề và bổ sung sau. Xét duyệt công bố theo quyết định này; không xác nhận đã kiểm định chuyên môn từng video.";
const nonce = () => ({ requestKey: randomUUID() });
let stage = "plan",
  database: unknown;
async function main() {
  if (!process.argv.includes("--run")) {
    console.log(
      JSON.stringify({
        connectionOpened: false,
        existingResources: 44,
        videos: 37,
        pendingTranscript: true,
        changes:
          "save, independent review and publish exact imported source; no grants",
        commit: "requires --run --commit",
      }),
    );
    return;
  }
  const commit = process.argv.includes("--commit"),
    pool = createPool(),
    c = await pool.connect();
  let outer = false;
  try {
    await c.query("BEGIN");
    outer = true;
    await c.query("SET LOCAL statement_timeout='15s'");
    await c.query("SET LOCAL lock_timeout='3s'");
    const people = (
      await c.query(
        "SELECT id,lower(email) AS email FROM enab.account WHERE lower(email)=ANY($1::text[]) AND status='active' AND email_verified_at IS NOT NULL AND closed_at IS NULL",
        [["qn98518@gmail.com", "quannmth03121@fpt.edu.vn"]],
      )
    ).rows;
    const owner = people.find((x) => x.email === "qn98518@gmail.com")?.id,
      reviewer = people.find((x) => x.email === "quannmth03121@fpt.edu.vn")?.id;
    assert.ok(owner && reviewer && owner !== reviewer);
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [owner]);
    await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      "academy-drive:" + folder,
    ]);
    const rows = (
      await c.query(
        "SELECT * FROM enab.academy_resource WHERE starts_with(data->>'sourceRef',$1) ORDER BY id",
        [prefix],
      )
    ).rows;
    assert.equal(rows.length, 44);
    assert.equal(new Set(rows.map((r) => r.data.sourceRef)).size, 44);
    const manifest = JSON.parse(
      readFileSync(
        resolve(__dirname, "../../../docs/academy/drive-catalog.json"),
        "utf8",
      ),
    );
    const sourceIds = new Set(
      manifest.folders.flatMap((f: any) => f.items.map((v: any) => v.id)),
    );
    assert.equal(sourceIds.size, 37);
    const lessons = rows.filter(
        (r) => r.kind === "units" && r.data.kind === "lesson",
      ),
      chapters = rows.filter(
        (r) => r.kind === "units" && r.data.kind === "chapter",
      ),
      courses = rows.filter((r) => r.kind === "courses"),
      instructors = rows.filter((r) => r.kind === "instructors");
    assert.equal(lessons.length, 37);
    assert.equal(chapters.length, 4);
    assert.equal(courses.length, 2);
    assert.equal(instructors.length, 1);
    assert.equal(instructors[0].data.name, "Hệ thống enab");
    assert.equal(instructors[0].data.type, "organization");
    for (const r of lessons) {
      const media = academyMedia(r.data.sourceUrl);
      assert.equal(media?.provider, "drive");
      assert.ok(
        sourceIds.has(r.data.sourceUrl.match(/\/file\/d\/([^/]+)/)?.[1]),
      );
      assert.equal(r.data.transcript, "");
    }
    if (rows.every((r) => r.status === "published")) {
      assert.ok(
        lessons.every(
          (r) =>
            r.data.transcriptPending === true &&
            r.data.resourceUrl === r.data.sourceUrl,
        ),
      );
      await c.query("ROLLBACK");
      outer = false;
      console.log(
        JSON.stringify({
          alreadyPublished: true,
          resources: 44,
          videos: 37,
          changed: false,
        }),
      );
      return;
    }
    assert.ok(
      rows.every((r) => r.status === "draft"),
      "Expected all exact source resources still draft; review changes instead of overwriting",
    );
    const client = {
      async query(sql: string, args?: unknown[]) {
        if (sql.startsWith("BEGIN"))
          return c.query("SAVEPOINT academy_release");
        if (sql === "COMMIT")
          return c.query("RELEASE SAVEPOINT academy_release");
        if (sql === "ROLLBACK") {
          await c.query("ROLLBACK TO SAVEPOINT academy_release");
          return c.query("RELEASE SAVEPOINT academy_release");
        }
        try {
          return await c.query(sql, args);
        } catch (e) {
          const x = e as any;
          database = {
            code: x.code,
            constraint: x.constraint,
            permission: x.message?.match(
              /permission denied for (?:table|function) [\w.]+/,
            )?.[0],
          };
          throw e;
        }
      },
      release() {},
    };
    const runtime = { connect: async () => client } as unknown as Pool,
      ctx = new WorkspaceContext(runtime),
      academy = new AcademyService(ctx),
      study = new AcademyLearner(ctx);
    stage = "prepare-videos";
    const prepared = [];
    let videoCount = 0;
    for (const r of lessons) {
      const { questions, quizVersion, ...data } = r.data;
      prepared.push(
        await academy.save(
          owner,
          "units",
          {
            revision: r.revision,
            data: {
              ...data,
              resourceUrl: data.sourceUrl,
              body: "Theo dõi video theo nhịp độ của bạn. Bạn có thể lưu ghi chú riêng và đánh dấu bài đã học.",
              transcriptPending: true,
            },
            ...nonce(),
          },
          r.id,
        ),
      );
      if (++videoCount % 8 === 0)
        console.log("Prepared videos " + videoCount + "/37");
    }
    console.log("Prepared video data for all37 resources");
    console.log("Preparing course descriptions");
    for (const r of courses) {
      prepared.push(
        await academy.save(
          owner,
          "courses",
          {
            revision: r.revision,
            data: {
              ...r.data,
              description:
                "Khóa học gồm các video được sắp xếp theo từng buổi để bạn chủ động theo dõi. " +
                academyPendingTranscriptNotice,
            },
            ...nonce(),
          },
          r.id,
        ),
      );
    }
    const institution = await academy.save(
      owner,
      "instructors",
      {
        revision: instructors[0].revision,
        data: {
          ...instructors[0].data,
          expertise: "Học liệu video được tổ chức và cung cấp trên enab.",
        },
        ...nonce(),
      },
      instructors[0].id,
    );
    console.log(
      "PASS Prepared exact37 video links and pending-transcript notice, certificates remain disabled",
    );
    async function review(r: any) {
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
    async function publish(r: any) {
      return academy.lifecycle(owner, r.id, {
        action: "publish",
        revision: r.revision,
        reason,
        ...nonce(),
      });
    }
    stage = "publish-instructor";
    await publish(await review(institution));
    stage = "review-units";
    let reviewedCount = 0;
    for (const r of [
      ...chapters,
      ...prepared.filter((r) => r.kind === "units"),
    ]) {
      await review(r);
      if (++reviewedCount % 8 === 0)
        console.log("Reviewed units " + reviewedCount + "/41");
    }
    stage = "publish-courses";
    for (const r of prepared.filter((r) => r.kind === "courses"))
      await publish(await review(r));
    const after = (
      await c.query(
        "SELECT id,kind,status,data,reviewed_by,created_by,updated_by FROM enab.academy_resource WHERE starts_with(data->>'sourceRef',$1)",
        [prefix],
      )
    ).rows;
    assert.equal(after.length, 44);
    assert.ok(
      after.every(
        (r) =>
          r.status === "published" &&
          r.reviewed_by === reviewer &&
          r.reviewed_by !== r.created_by &&
          r.reviewed_by !== r.updated_by,
      ),
    );
    for (const course of courses) {
      const outline = await study.overview(course.id);
      assert.ok(outline.instructor?.name === "Hệ thống enab");
      assert.ok(
        outline.units
          .filter((u) => u.data.kind === "lesson")
          .every((u) => u.data.transcriptPending === true),
      );
      assert.equal(JSON.stringify(outline).includes("resourceUrl"), false);
      assert.equal(outline.course.data.certificateEnabled, false);
    }
    await c.query(commit ? "COMMIT" : "ROLLBACK");
    outer = false;
    const result = {
      at: new Date().toISOString(),
      applied: commit,
      rollback: !commit,
      resources: 44,
      videos: 37,
      courses: 2,
      chapters: 4,
      instructors: 1,
      status: commit ? "published" : "rollback only",
      pendingTranscript: true,
      accountGrants: 0,
    };
    writeFileSync(
      resolve(
        __dirname,
        "../../../../tools/academy/" +
          (commit ? "publish-receipt.json" : "publish-rollback.json"),
      ),
      JSON.stringify(result, null, 2),
    );
    console.log(JSON.stringify(result));
  } finally {
    if (outer) await c.query("ROLLBACK").catch(() => {});
    c.release();
    await pool.end();
  }
}
main().catch((e) => {
  console.error(
    JSON.stringify({
      failed: true,
      stage,
      type: e?.constructor?.name,
      status: e?.getStatus?.(),
      message: e?.name === "AssertionError" ? e.message : undefined,
      database,
    }),
  );
  process.exitCode = 1;
});
