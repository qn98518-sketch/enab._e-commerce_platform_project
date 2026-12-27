import "reflect-metadata";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { HttpException } from "@nestjs/common";
import { AcademyLearner } from "../src/academy/learner";
import { WorkspaceContext } from "../src/workspace/context";
import {
  academyMedia,
  academyInstructor,
  academyQuizInput,
  academyStateInput,
  academyUnit,
} from "@enab/shared/academy";
const actor = randomUUID(),
  id = randomUUID(),
  unit = randomUUID();
const denied = (s: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === s;
function fake(handler: (sql: string, args: any[]) => any[] = () => []) {
  const queries: { sql: string; args: any[] }[] = [];
  const c = {
    async query(sql: string, args: any[] = []) {
      queries.push({ sql, args });
      const rows = handler(sql, args);
      return { rows, rowCount: rows.length };
    },
    release() {},
  };
  const ctx = {
    id: (v: string) => v,
    tx: async (_a: string, f: any) => f(c),
    pool: { connect: async () => c },
    audit: async () => {},
    notify: async () => {},
  } as unknown as WorkspaceContext;
  return { service: new AcademyLearner(ctx), queries };
}
test("Drive video uses only canonical preview URLs and rejects unsafe or folder links", () => {
  const key = "1Ufz45hFyk3ECGYCYGJ-EqDeJn0H_I0GA";
  assert.equal(
    academyMedia("https://drive.google.com/file/d/" + key + "/view?usp=sharing")
      ?.url,
    "https://drive.google.com/file/d/" + key + "/preview",
  );
  for (const url of [
    "javascript:alert(1)",
    "http://host.test/a.mp4",
    "https://user:pass@host.test/a.mp4",
    "https://drive.google.com/drive/folders/" + key,
    "https://drive.google.com/file/d/" + key + "/view?access_token=secret",
    "https://host.test/a.html",
  ])
    assert.equal(academyMedia(url), null, url);
  assert.equal(
    academyMedia("https://cdn.example.test/lesson.mp4")?.provider,
    "file",
  );
});
test("Learner cannot forge identity or quiz answer keys through input schemas", () => {
  assert.equal(
    academyStateInput.safeParse({
      revision: 0,
      note: "own",
      positionSeconds: 0,
      requestKey: randomUUID(),
      actorId: actor,
    }).success,
    false,
  );
  assert.equal(
    academyQuizInput.safeParse({
      revision: 0,
      answers: { q: 7 },
      requestKey: randomUUID(),
    }).success,
    false,
  );
  assert.equal(
    academyQuizInput.safeParse({
      revision: 0,
      answers: { q: 0 },
      correctIndex: 0,
      requestKey: randomUUID(),
    }).success,
    false,
  );
});
test("Quiz authoring rejects duplicate IDs and answers outside available options", () => {
  const q = { id: "a", prompt: "Q", options: ["A", "B"], correctIndex: 3 };
  const base = {
    courseId: id,
    parentId: null,
    kind: "exercise",
    title: "Q",
    body: "B",
    order: 0,
    required: true,
    durationMinutes: 0,
    resourceUrl: null,
    transcript: "",
    alt: "",
    passingScore: 70,
  };
  assert.equal(academyUnit.safeParse({ ...base, quiz: [q] }).success, false);
  assert.equal(
    academyUnit.safeParse({
      ...base,
      quiz: [
        { ...q, correctIndex: 0 },
        { ...q, correctIndex: 1 },
      ],
    }).success,
    false,
  );
});
test("Saving notes requires the caller own the enrollment before any write", async () => {
  const f = fake();
  await assert.rejects(
    f.service.state(actor, id, unit, {
      revision: 0,
      note: "Private note",
      positionSeconds: 0,
      requestKey: randomUUID(),
    }),
    denied(404),
  );
  assert.equal(
    f.queries.some((x) => /^(INSERT|UPDATE)/.test(x.sql)),
    false,
  );
});
test("An owned enrollment still cannot write a note on a different course unit", async () => {
  const f = fake((sql) =>
    sql.startsWith("SELECT * FROM enab.academy_enrollment")
      ? [{ id, course_id: randomUUID() }]
      : [],
  );
  await assert.rejects(
    f.service.state(actor, id, unit, {
      revision: 0,
      note: "Note",
      positionSeconds: 0,
      requestKey: randomUUID(),
    }),
    denied(404),
  );
  assert.equal(
    f.queries.some((x) => /^(INSERT|UPDATE)/.test(x.sql)),
    false,
  );
});
test("Stale notes preserve the saved version and reject overwriting", async () => {
  const f = fake((sql) =>
    sql.startsWith("SELECT * FROM enab.academy_enrollment")
      ? [{ id, course_id: randomUUID() }]
      : sql.includes("SELECT u.id FROM")
        ? [{ id: unit }]
        : sql.startsWith("SELECT revision FROM enab.academy_learning_state")
          ? [{ revision: 2 }]
          : [],
  );
  await assert.rejects(
    f.service.state(actor, id, unit, {
      revision: 1,
      note: "Overwrite",
      positionSeconds: 0,
      requestKey: randomUUID(),
    }),
    denied(409),
  );
  assert.equal(
    f.queries.some((x) => /^(INSERT|UPDATE)/.test(x.sql)),
    false,
  );
});
test("Public course outline never contains media, transcript, answer keys or account IDs", async () => {
  const f = fake((sql) =>
    sql.includes("id=$1 AND kind='courses'")
      ? [
          {
            id,
            title: "Course",
            status: "published",
            created_by: actor,
            data: {
              description: "D",
              category: "C",
              level: "beginner",
              instructorId: actor,
            },
          },
        ]
      : sql.includes("course_id=$1 AND kind='units'")
        ? [
            {
              id: unit,
              title: "L",
              parent_id: null,
              revision: 0,
              data: {
                kind: "lesson",
                order: 0,
                required: true,
                durationMinutes: 1,
                resourceUrl: "https://private.test/a.mp4",
                transcript: "Private transcript",
                correctIndex: 0,
              },
            },
          ]
        : [],
  );
  const data = JSON.stringify(await f.service.overview(id));
  for (const value of [
    "private.test",
    "Private transcript",
    "correctIndex",
    "created_by",
    actor,
  ])
    assert.equal(data.includes(value), false, value);
  assert.ok(
    f.queries.some((x) =>
      x.sql.includes("set_config('enab.actor_id','',true)"),
    ),
  );
});
test("A signed-in account without enrollment sees only an outline", async () => {
  const f = fake((sql) =>
    sql.includes("id=$1 AND kind='courses'")
      ? [
          {
            id,
            title: "Course",
            status: "published",
            data: { instructorId: actor },
          },
        ]
      : sql.includes("course_id=$1 AND kind='units'")
        ? [
            {
              id: unit,
              title: "L",
              revision: 0,
              data: {
                kind: "lesson",
                body: "Enrolled only",
                resourceUrl: "https://host.test/a.mp4",
              },
            },
          ]
        : [],
  );
  const data = JSON.stringify(await f.service.detail(actor, id));
  assert.equal(data.includes("Enrolled only"), false);
  assert.equal(data.includes("host.test"), false);
});
test("Another learner cannot cancel someone else workshop registration", async () => {
  const f = fake();
  await assert.rejects(
    f.service.cancelRegistration(actor, id, { requestKey: randomUUID() }),
    denied(404),
  );
  assert.equal(
    f.queries.some((x) => /^(INSERT|UPDATE)/.test(x.sql)),
    false,
  );
});

test("Organization instructors do not invent personal consent, while person profiles still require it", () => {
  const profile = {
    name: "Hệ thống enab",
    accountId: actor,
    expertise: "Đơn vị đào tạo",
    consentUntil: null,
  };
  assert.equal(
    academyInstructor.safeParse({ ...profile, type: "organization" }).success,
    true,
  );
  assert.equal(
    academyInstructor.safeParse({ ...profile, type: "person" }).success,
    false,
  );
});

test("Pending transcript is explicit for supported video, never inferred and cannot conceal a supplied transcript", () => {
  const data = {
    courseId: id,
    parentId: null,
    kind: "lesson",
    title: "Video",
    body: "Video nguồn",
    order: 0,
    required: true,
    durationMinutes: 0,
    resourceUrl:
      "https://drive.google.com/file/d/1Ufz45hFyk3ECGYCYGJ-EqDeJn0H_I0GA/view",
    transcript: "",
    alt: "",
    passingScore: null,
  };
  assert.equal(academyUnit.safeParse(data).success, false);
  assert.equal(
    academyUnit.safeParse({ ...data, transcriptPending: true }).success,
    true,
  );
  assert.equal(
    academyUnit.safeParse({
      ...data,
      transcriptPending: true,
      resourceUrl: "https://example.com/not-video",
    }).success,
    false,
  );
  assert.equal(
    academyUnit.safeParse({
      ...data,
      transcriptPending: true,
      transcript: "Đã có bản chữ",
    }).success,
    false,
  );
  assert.equal(
    academyUnit.safeParse({ ...data, transcript: "Đã có bản chữ" }).success,
    true,
  );
});
test("skill totals cover published courses across pages and ignore the active filters", async () => {
  const f = fake((sql) => {
    if (sql.startsWith("SELECT count(")) return [{ n: 15 }];
    if (sql.includes("GROUP BY")) return [
      { name: "Marketing", count: 15 },
      { name: "Vận hành", count: 3 },
    ];
    return [];
  });
  const result = await f.service.catalog({ category: "Marketing", page: 2 });
  const groups = f.queries.find(({ sql }) => sql.includes("GROUP BY"));
  assert.ok(groups);
  assert.match(groups.sql, /kind = 'courses' AND status = 'published'/);
  assert.match(groups.sql, /count\(\*\)::integer/);
  assert.match(groups.sql, /GROUP BY data->>'category'/);
  assert.doesNotMatch(groups.sql, /LIMIT|OFFSET|\$[0-9]/);
  assert.deepEqual(result.categories, ["Marketing", "Vận hành"]);
  assert.deepEqual(result.categoryCounts, { Marketing: 15, "Vận hành": 3 });
});
test("course search matches public skills and instructors and uses the same filters for counts and results", async () => {
  const f = fake((sql) => (sql.startsWith("SELECT count(") ? [{ n: 0 }] : []));
  await f.service.catalog({
    q: "Đồ HỌA",
    level: "beginner",
    category: "Video",
    page: 2,
  });
  const catalog = f.queries.filter((x) => x.sql.includes("AS course"));
  assert.equal(catalog.length, 2);
  for (const { sql, args } of catalog) {
    assert.match(sql, /course.status = 'published'/);
    assert.match(sql, /teacher.status = 'published'/);
    assert.match(sql, /course.data->>'outcomes'/);
    assert.match(sql, /teacher.title/);
    assert.deepEqual(args.slice(0, 3), ["do hoa", "Video", "beginner"]);
  }
  assert.equal(catalog[1].args[3], "Đồ HỌA");
  assert.equal(catalog[1].args[4], 12);
});
