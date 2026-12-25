// Imports only new DRAFT learning resources from the exact user-provided public Drive folder.
// Never grants a role, reviews/publishes content, changes Drive sharing, or invents transcript/duration/grades.
import "reflect-metadata";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { createPool } from "../src/database";
import { WorkspaceContext } from "../src/workspace/context";
import { AcademyService } from "../src/academy/service";
const path = resolve(__dirname, "../../../docs/academy/drive-catalog.json");
const source = JSON.parse(readFileSync(path, "utf8")) as {
  sourceFolder: string;
  folders: {
    folder: string;
    id: string;
    items: { id: string; name: string }[];
  }[];
};
if (
  source.sourceFolder !== "122Zl0MpJjM7XAbJ2MfGRuU_aXkxROp2o" ||
  source.folders.length !== 4 ||
  source.folders.reduce((n, f) => n + f.items.length, 0) !== 37
)
  throw Error("Source manifest changed; review first");
const requestKey = (v: string) => {
  const b = createHash("sha256")
    .update("enab-academy-import:" + v)
    .digest()
    .subarray(0, 16);
  b[6] = (b[6] & 15) | 80;
  b[8] = (b[8] & 63) | 128;
  const h = b.toString("hex");
  return (
    h.slice(0, 8) +
    "-" +
    h.slice(8, 12) +
    "-" +
    h.slice(12, 16) +
    "-" +
    h.slice(16, 20) +
    "-" +
    h.slice(20)
  );
};
async function main() {
  if (!process.argv.includes("--run")) {
    console.log(
      JSON.stringify({
        mode: "plan",
        connectionOpened: false,
        project: "qkafgpdhtqqwduoyojcx",
        publisher: "qn98518@gmail.com",
        instructor: "Hệ thống enab",
        creates: { instructors: 1, courses: 2, chapters: 4, lessons: 37 },
        status: "draft only",
        missing:
          "genuine transcripts/captions, topic titles and verified durations; no fabricated learning content or certificates",
      }),
    );
    return;
  }
  const pool = createPool(),
    c = await pool.connect();
  let outer = false;
  const created: { kind: string; id: string; title: string }[] = [],
    existing: string[] = [];
  try {
    await c.query("BEGIN");
    outer = true;
    await c.query("SET LOCAL lock_timeout='3s'");
    await c.query("SET LOCAL statement_timeout='15s'");
    const actor = (
      await c.query(
        "SELECT id FROM enab.account WHERE lower(email)='qn98518@gmail.com' AND status='active' AND closed_at IS NULL AND email_verified_at IS NOT NULL",
      )
    ).rows[0]?.id;
    if (!actor) throw Error("Existing verified publisher required");
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [actor]);
    if (
      !(
        await c.query(
          "SELECT enab.has_permission($1,'admin.academy.manage') AS ok",
          [actor],
        )
      ).rows[0].ok
    )
      throw Error(
        "Approved publisher role missing or expired; do not self-grant",
      );
    await c.query(`SELECT pg_advisory_xact_lock(hashtextextended($1,0))`, [
      "academy-drive:" + source.sourceFolder,
    ]);
    const client = {
      async query(sql: string, args?: unknown[]) {
        if (sql.startsWith("BEGIN"))
          return c.query("SAVEPOINT import_resource");
        if (sql === "COMMIT")
          return c.query("RELEASE SAVEPOINT import_resource");
        if (sql === "ROLLBACK") {
          await c.query("ROLLBACK TO SAVEPOINT import_resource");
          return c.query("RELEASE SAVEPOINT import_resource");
        }
        return c.query(sql, args);
      },
      release() {},
    };
    const runtime = { connect: async () => client } as unknown as Pool,
      academy = new AcademyService(new WorkspaceContext(runtime));
    const marker = "drive:" + source.sourceFolder + ":";
    async function save(
      kind: string,
      ref: string,
      data: Record<string, unknown>,
    ) {
      const sourceRef = marker + ref;
      const rows = (
        await c.query(
          `SELECT id,status FROM enab.academy_resource WHERE data->>'sourceRef'=$1`,
          [sourceRef],
        )
      ).rows;
      if (rows.length > 1)
        throw Error("Duplicate source references need review");
      if (rows.length) {
        existing.push(rows[0].id);
        return rows[0];
      }
      const r = await academy.save(actor, kind, {
        data: { ...data, sourceRef },
        requestKey: requestKey(sourceRef),
      });
      if (r.status !== "draft") throw Error("Draft guard");
      created.push({ kind, id: r.id, title: r.title });
      return r;
    }
    const teacher = await save("instructors", "instructor", {
      name: "Hệ thống enab",
      expertise:
        "Đơn vị hiển thị theo yêu cầu chủ dự án; nguồn video từ thư mục Drive được cung cấp.",
      accountId: actor,
      type: "organization",
      consentUntil: null,
    });
    for (const prefix of ["CB", "NC"]) {
      const basic = prefix === "CB",
        course = await save("courses", "course:" + prefix, {
          title: basic ? "Khóa học cơ bản" : "Khóa học nâng cao",
          description:
            "Nguồn video do chủ dự án cung cấp qua Google Drive. Cấu trúc theo buổi của thư mục gốc. Nội dung đang chuẩn bị bản chữ và thông tin học liệu trước khi xét duyệt.",
          instructorId: teacher.id,
          category: "Chưa phân loại",
          level: basic ? "beginner" : "advanced",
          passingScore: 70,
          certificateEnabled: false,
          outcomes: [],
        });
      const folders = source.folders.filter((f) => f.folder.startsWith(prefix));
      for (let i = 0; i < folders.length; i++) {
        const folder = folders[i],
          chapter = await save("units", "chapter:" + folder.id, {
            courseId: course.id,
            parentId: null,
            kind: "chapter",
            title: (basic ? "Cơ bản" : "Nâng cao") + " · Buổi " + (i + 1),
            body: "Nhóm video theo thư mục " + folder.folder + ".",
            order: i * 1000,
            required: false,
            durationMinutes: 0,
            resourceUrl: null,
            transcript: "",
            alt: "",
            passingScore: null,
          });
        const items = [...folder.items].sort(
          (a, b) =>
            Number(a.name.match(/(?:-|B2)\s*(\d+)\.mp4/)?.[1] ?? 0) -
            Number(b.name.match(/(?:-|B2)\s*(\d+)\.mp4/)?.[1] ?? 0),
        );
        for (let j = 0; j < items.length; j++) {
          const file = items[j];
          await save("units", "video:" + file.id, {
            courseId: course.id,
            parentId: chapter.id,
            kind: "lesson",
            title: file.name.replace(/\.mp4 Video$/, ""),
            body:
              "Video nguồn: " +
              file.name.replace(/ Video$/, "") +
              ". Đang chuẩn bị bản chữ và thông tin nội dung; chưa xác nhận thời lượng.",
            order: i * 1000 + j + 1,
            required: true,
            durationMinutes: 0,
            resourceUrl: null,
            sourceUrl: "https://drive.google.com/file/d/" + file.id + "/view",
            transcript: "",
            alt: "",
            passingScore: null,
          });
        }
      }
    }
    await c.query("COMMIT");
    outer = false;
    const result = {
      applied: true,
      status: "draft only",
      created,
      existing: existing.length,
      at: new Date().toISOString(),
      sourceFolder: source.sourceFolder,
      courseCertificatesEnabled: false,
      driveSharingChanged: false,
    };
    writeFileSync(
      resolve(__dirname, "../../../../tools/academy/import-receipt.json"),
      JSON.stringify(result, null, 2),
    );
    console.log(
      JSON.stringify({
        created: created.length,
        existing: existing.length,
        status: "draft only",
      }),
    );
  } finally {
    if (outer) await c.query("ROLLBACK").catch(() => {});
    c.release();
    await pool.end();
  }
}
main().catch(() => {
  console.error(
    "Academy draft import failed and rolled back. Inspect configuration/approved role without printing credentials.",
  );
  process.exitCode = 1;
});
