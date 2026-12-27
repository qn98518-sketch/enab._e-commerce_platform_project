import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";
import type { PoolClient } from "pg";
import {
  academyInstructor,
  academyManagementQuery,
  academyCourse,
  academyUnit,
  academyWorkshop,
  academyLifecycle,
  academySave,
  academyEntities,
  academyTransition,
  academyEvidence,
  academyGrade,
  academyFeedback,
  type AcademyEntity,
} from "@enab/shared/academy";
import { validate } from "../account";
import { WorkspaceContext } from "../workspace/context";
import { portalCommand } from "../admin/command";
const entities = {
  instructors: academyInstructor,
  courses: academyCourse,
  units: academyUnit,
  workshops: academyWorkshop,
};
const writePermission = "admin.academy.manage",
  readPermission = "admin.academy.read";
export class AcademyService {
  constructor(readonly ctx: WorkspaceContext) {}
  entity(raw: string): AcademyEntity {
    if (!(academyEntities as readonly string[]).includes(raw))
      throw new NotFoundException("Loại học liệu không tồn tại.");
    return raw as AcademyEntity;
  }
  private async resource(
    c: PoolClient,
    raw: string,
    kind?: string,
    lock = false,
  ) {
    const id = this.ctx.id(raw);
    if (!kind || kind === "units") {
      const hint = (
        await c.query(`SELECT * FROM enab.academy_resource WHERE id=$1`, [id])
      ).rows[0];
      if (!hint || (kind && hint.kind !== kind))
        throw new NotFoundException("Không tìm thấy học liệu.");
      if (hint.kind === "units" && hint.course_id)
        await c.query(
          `SELECT pg_advisory_xact_lock_shared(hashtextextended($1,0))`,
          ["academy-resource:" + hint.course_id],
        );
    }
    await c.query(
      `SELECT ${lock ? "pg_advisory_xact_lock" : "pg_advisory_xact_lock_shared"}(hashtextextended($1,0))`,
      ["academy-resource:" + id],
    );
    const r = (
      await c.query(`SELECT * FROM enab.academy_resource WHERE id=$1 `, [id])
    ).rows[0];
    if (!r || (kind && r.kind !== kind))
      throw new NotFoundException("Không tìm thấy học liệu.");
    return r;
  }
  async list(actor: string, entity: string, raw: unknown) {
    const kind = this.entity(entity),
      q = validate(
        academyManagementQuery.extend({
          unitKind: z
            .enum(["chapter", "lesson", "material", "exercise", "question"])
            .optional(),
        }),
        raw,
      );
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, readPermission);
      const params = [kind, q.q, q.status, q.unitKind ?? ""];
      const where = `kind=$1 AND ($2='' OR strpos(lower(title),lower($2))>0) AND ($3='' OR status=$3) AND ($4='' OR data->>'kind'=$4)`;
      const total = (
        await c.query(
          `SELECT count(*)::int AS total FROM enab.academy_resource WHERE ${where}`,
          params,
        )
      ).rows[0].total;
      const rows = await c.query(
        `SELECT * FROM enab.academy_resource WHERE ${where} ORDER BY updated_at DESC,id LIMIT $5 OFFSET $6`,
        [...params, q.size, (q.page - 1) * q.size],
      );
      if (
        kind === "units" &&
        rows.rows.length &&
        (await this.ctx.permission(c, actor, writePermission))
      ) {
        const keys = (
          await c.query(
            `SELECT unit_id,content_revision,answers FROM enab.academy_quiz_key WHERE unit_id=ANY($1::uuid[])`,
            [rows.rows.map((r) => r.id)],
          )
        ).rows;
        for (const r of rows.rows) {
          const k = keys.find(
            (k) =>
              k.unit_id === r.id && k.content_revision === r.data.quizVersion,
          );
          r.data = {
            ...r.data,
            quiz: (r.data.questions ?? []).map((q: any) => ({
              ...q,
              correctIndex: k?.answers[q.id],
            })),
          };
        }
      }
      return { items: rows.rows, total, page: q.page, size: q.size };
    });
  }
  save(actor: string, entity: string, raw: unknown, id?: string) {
    const kind = this.entity(entity),
      b = validate(academySave, raw),
      data = validate(entities[kind], b.data) as Record<string, any>;
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, writePermission);
      return portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { kind, method: "save", id: id ?? null, ...b },
        async () => {
          const old = id ? await this.resource(c, id, kind, true) : null;
          if (old?.data.sourceRef) {
            if (data.sourceRef && data.sourceRef !== old.data.sourceRef)
              throw new ConflictException(
                "Không thay đổi định danh nguồn học liệu đã nhập.",
              );
            data.sourceRef = old.data.sourceRef;
          }
          if (old && old.revision !== b.revision)
            throw new ConflictException(
              "Nội dung đã thay đổi. Tải lại phiên bản mới.",
            );
          if (
            old &&
            !["draft", "needs_info", "rejected", "hidden"].includes(old.status)
          )
            throw new ConflictException(
              "Cần ẩn nội dung đã công bố trước khi sửa; không sửa nội dung đang duyệt.",
            );
          if (
            old &&
            kind === "units" &&
            (old.course_id !== data.courseId || old.data.kind !== data.kind)
          )
            throw new ConflictException(
              "Không chuyển nội dung cũ sang khóa/loại khác; cần tạo nội dung mới để giữ lịch sử học.",
            );
          if (old && kind === "units" && data.parentId === old.id)
            throw new ConflictException(
              "Nội dung không thể là chương cha của chính nó.",
            );
          if (old && kind === "workshops") {
            const occupied = Number(
              (
                await c.query(
                  `SELECT enab.academy_confirmed_seats($1) AS count`,
                  [old.id],
                )
              ).rows[0].count,
            );
            if (data.capacity < occupied)
              throw new ConflictException(
                "Sức chứa không thấp hơn số chỗ đã xác nhận.",
              );
          }
          await this.references(c, kind, data);
          const quiz = kind === "units" ? (data.quiz ?? []) : [];
          delete data.quiz;
          if (kind === "units") {
            data.questions = quiz.map(({ correctIndex, ...q }: any) => q);
            data.quizVersion = old ? old.revision + 1 : 0;
          }
          const title = String(data.title ?? data.name),
            courseId = data.courseId ?? null,
            parentId = data.parentId ?? null;
          const row = (
            old
              ? await c.query(
                  `UPDATE enab.academy_resource SET title=$2,data=$3,course_id=$4,parent_id=$5,status='draft',revision=revision+1,reviewed_by=NULL,reviewed_at=NULL,updated_by=$6,updated_at=clock_timestamp() WHERE id=$1 RETURNING *`,
                  [
                    old.id,
                    title,
                    JSON.stringify(data),
                    courseId,
                    parentId,
                    actor,
                  ],
                )
              : await c.query(
                  `INSERT INTO enab.academy_resource(kind,title,data,course_id,parent_id,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
                  [
                    kind,
                    title,
                    JSON.stringify(data),
                    courseId,
                    parentId,
                    actor,
                  ],
                )
          ).rows[0];
          if (kind === "units" && quiz.length)
            await c.query(
              `INSERT INTO enab.academy_quiz_key(unit_id,content_revision,questions,answers,updated_by) VALUES($1,$2,$3,$4,$5)`,
              [
                row.id,
                data.quizVersion,
                JSON.stringify(data.questions),
                JSON.stringify(
                  Object.fromEntries(
                    quiz.map((q: any) => [q.id, q.correctIndex]),
                  ),
                ),
                actor,
              ],
            );
          await this.version(c, actor, row, "Lưu bản nháp");
          return row;
        },
      );
    });
  }
  private async references(
    c: PoolClient,
    kind: AcademyEntity,
    data: Record<string, any>,
  ) {
    if (
      kind === "courses" &&
      (await c.query("SELECT to_regclass('enab.admin_case') AS ready")).rows[0]
        ?.ready
    ) {
      const category = (
        await c.query(
          "SELECT status FROM enab.admin_case WHERE screen='course-categories' AND lower(title)=lower($1)",
          [data.category],
        )
      ).rows[0];
      if (category && category.status !== "active")
        throw new ConflictException(
          "Danh mục học tập chưa kích hoạt hoặc đang bị khóa.",
        );
    }
    if (kind === "instructors") {
      const a = await c.query(
        `SELECT id FROM enab.account WHERE id=$1 AND status='active' AND closed_at IS NULL`,
        [data.accountId],
      );
      if (!a.rowCount)
        throw new ConflictException("Tài khoản giảng viên không hoạt động.");
      if (
        data.type !== "organization" &&
        (!Number.isFinite(Date.parse(data.consentUntil)) ||
          Date.parse(data.consentUntil) <= Date.now())
      )
        throw new ConflictException("Đồng thuận giảng viên hết hạn.");
    }
    if (kind === "courses")
      await this.resource(c, data.instructorId, "instructors");
    if (data.courseId) await this.resource(c, data.courseId, "courses");
    if (data.parentId) {
      const parent = await this.resource(c, data.parentId, "units");
      if (parent.course_id !== data.courseId || parent.data.kind !== "chapter")
        throw new ConflictException("Chương phải thuộc đúng khóa học.");
    }
  }
  lifecycle(actor: string, id: string, raw: unknown) {
    const b = validate(academyLifecycle, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, writePermission);
      return portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { id, method: "transition", ...b },
        async () => {
          const r = await this.resource(c, id, undefined, true);
          if (r.revision !== b.revision)
            throw new ConflictException("Phiên bản đã đổi.");
          const next = academyTransition[r.status]?.[b.action];
          if (!next)
            throw new ConflictException(
              "Thao tác không phù hợp trạng thái hiện tại.",
            );
          if (
            ["approve", "reject", "supplement"].includes(b.action) &&
            [r.created_by, r.updated_by, r.submitted_by].includes(actor)
          )
            throw new ForbiddenException(
              "Người tạo không tự xét duyệt nội dung.",
            );
          if (b.action === "publish" && !r.reviewed_by)
            throw new ConflictException(
              "Nội dung chưa có người duyệt độc lập.",
            );
          await this.references(c, r.kind, r.data);
          if (
            ["approve", "publish"].includes(b.action) &&
            r.kind === "units" &&
            r.data.sourceUrl &&
            !r.data.resourceUrl
          )
            throw new ConflictException(
              "Video nguồn còn ở bản chuẩn bị. Cần tài nguyên hợp lệ và thông tin bản chữ/phụ đề trước khi công bố.",
            );
          if (
            ["approve", "publish"].includes(b.action) &&
            r.kind === "courses"
          ) {
            const instructor = await this.resource(
              c,
              r.data.instructorId,
              "instructors",
            );
            if (
              !["approved", "published"].includes(instructor.status) ||
              (instructor.data.type !== "organization" &&
                (!Number.isFinite(Date.parse(instructor.data.consentUntil)) ||
                  Date.parse(instructor.data.consentUntil) <= Date.now()))
            )
              throw new ConflictException(
                "Giảng viên chưa được xác minh hoặc đồng thuận hết hạn.",
              );
            if (b.action === "publish") {
              const units = await c.query(
                `SELECT id FROM enab.academy_resource WHERE course_id=$1 AND kind='units' AND data->>'kind' IN('lesson','exercise') AND status='approved'`,
                [r.id],
              );
              if (!units.rowCount)
                throw new ConflictException(
                  "Khóa học cần ít nhất một bài học đã duyệt.",
                );
            }
          }
          if (b.action === "publish" && r.course_id) {
            const course = await this.resource(c, r.course_id, "courses");
            if (course.status !== "published")
              throw new ConflictException(
                "Khóa học chưa công bố hoặc đang ẩn.",
              );
          }
          if (
            b.action === "publish" &&
            r.kind === "workshops" &&
            Date.parse(r.data.startsAt) <= Date.now()
          )
            throw new ConflictException("Không công bố workshop đã bắt đầu.");
          const result = (
            await c.query(
              `UPDATE enab.academy_resource SET status=$2,revision=revision+1,submitted_by=CASE WHEN $3='submit' THEN $4 ELSE submitted_by END,reviewed_by=CASE WHEN $3='approve' THEN $4 ELSE reviewed_by END,reviewed_at=CASE WHEN $3='approve' THEN clock_timestamp() ELSE reviewed_at END,updated_at=clock_timestamp() WHERE id=$1 RETURNING *`,
              [r.id, next, b.action, actor],
            )
          ).rows[0];
          if (b.action === "publish" && r.kind === "courses") {
            // Publish the approved release atomically while the course lock excludes enrollments/unit edits.
            const approved = (
              await c.query(
                `SELECT id FROM enab.academy_resource WHERE course_id=$1 AND kind='units' AND status='approved' ORDER BY id`,
                [r.id],
              )
            ).rows;
            for (const entry of approved) {
              const unit = await this.resource(c, entry.id, "units", true);
              if (!unit.reviewed_by)
                throw new ConflictException(
                  "Học liệu chưa có người duyệt độc lập.",
                );
              if (unit.parent_id) {
                const parent = await this.resource(c, unit.parent_id, "units");
                if (!["approved", "published"].includes(parent.status))
                  throw new ConflictException(
                    "Cần duyệt chương cha trước khi công bố khóa học.",
                  );
              }
              const released = (
                await c.query(
                  `UPDATE enab.academy_resource SET status='published',revision=revision+1,updated_at=clock_timestamp() WHERE id=$1 AND status='approved' AND revision=$2 RETURNING *`,
                  [unit.id, unit.revision],
                )
              ).rows[0];
              if (!released)
                throw new ConflictException(
                  "Học liệu đã thay đổi, cần rà soát lại bản công bố.",
                );
              await this.version(
                c,
                actor,
                released,
                "Công bố đồng thời cùng khóa học: " + b.reason,
              );
            }
          }
          await this.version(c, actor, result, b.reason);
          return result;
        },
      );
    });
  }
  private async version(
    c: PoolClient,
    actor: string,
    row: Record<string, any>,
    reason: string,
  ) {
    await c.query(
      `INSERT INTO enab.academy_resource_version(resource_id,revision,snapshot,actor_id,reason) VALUES($1,$2,$3,$4,$5)`,
      [row.id, row.revision, JSON.stringify(row), actor, reason],
    );
    await this.ctx.audit(
      c,
      actor,
      "academy_resource",
      row.id,
      "academy." + row.status,
      { revision: row.revision, reason },
    );
  }
  publicCatalog(actor: string) {
    return this.ctx.tx(
      actor,
      async (c) =>
        (
          await c.query(
            `SELECT id,title,data-'accountId' AS data FROM enab.academy_resource WHERE kind='courses' AND status='published' ORDER BY updated_at DESC,id LIMIT 100`,
          )
        ).rows,
    );
  }
  course(actor: string, id: string) {
    return this.ctx.tx(actor, async (c) => {
      const r = await this.resource(c, id, "courses");
      if (r.status !== "published")
        throw new NotFoundException("Khóa học chưa công khai.");
      const units = (
        await c.query(
          `SELECT id,title,data-'answer' AS data,revision FROM enab.academy_resource WHERE course_id=$1 AND kind='units' AND status='published' ORDER BY (data->>'order')::int,id`,
          [r.id],
        )
      ).rows;
      const enrollment =
        (
          await c.query(
            `SELECT id,required_units,created_at FROM enab.academy_enrollment WHERE account_id=$1 AND course_id=$2`,
            [actor, r.id],
          )
        ).rows[0] ?? null;
      return { course: r, units, enrollment };
    });
  }
  enroll(actor: string, id: string, raw: unknown) {
    const b = validate(z.object({ requestKey: z.uuid() }).strict(), raw);
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { id, method: "enroll" },
        async () => {
          const r = await this.resource(c, id, "courses", true);
          if (r.status !== "published")
            throw new ConflictException("Khóa học không nhận ghi danh.");
          const old = (
            await c.query(
              `SELECT * FROM enab.academy_enrollment WHERE account_id=$1 AND course_id=$2`,
              [actor, r.id],
            )
          ).rows[0];
          if (old) return old;
          const units = (
            await c.query(
              `SELECT id,revision,data->>'kind' AS kind,data->'passingScore' AS "passingScore" FROM enab.academy_resource WHERE course_id=$1 AND kind='units' AND status='published' AND (data->>'required')::boolean ORDER BY id`,
              [r.id],
            )
          ).rows;
          if (!units.length)
            throw new ConflictException(
              "Khóa học chưa có nội dung bắt buộc hợp lệ.",
            );
          return (
            await c.query(
              `INSERT INTO enab.academy_enrollment(account_id,course_id,required_units,passing_score) VALUES($1,$2,$3,$4) RETURNING *`,
              [actor, r.id, JSON.stringify(units), r.data.passingScore],
            )
          ).rows[0];
        },
      ),
    );
  }
  private async enrollment(
    c: PoolClient,
    actor: string,
    id: string,
    lock = false,
  ) {
    await c.query(
      `SELECT ${lock ? "pg_advisory_xact_lock" : "pg_advisory_xact_lock_shared"}(hashtextextended($1,0))`,
      ["academy-enrollment:" + this.ctx.id(id)],
    );
    const e = (
      await c.query(
        `SELECT * FROM enab.academy_enrollment WHERE id=$1 AND account_id=$2 `,
        [this.ctx.id(id), actor],
      )
    ).rows[0];
    if (!e) throw new NotFoundException("Không tìm thấy ghi danh của bạn.");
    const course = await this.resource(c, e.course_id, "courses");
    if (course.status !== "published")
      throw new ConflictException(
        "Khóa học đang ẩn, tạm dừng tiếp nhận sự kiện mới.",
      );
    return e;
  }
  complete(actor: string, enrollment: string, unit: string, raw: unknown) {
    const b = validate(z.object({ requestKey: z.uuid() }).strict(), raw);
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { enrollment, unit, method: "complete" },
        async () => {
          const e = await this.enrollment(c, actor, enrollment, true),
            u = await this.resource(c, unit, "units");
          if (
            u.course_id !== e.course_id ||
            u.status !== "published" ||
            !["lesson", "material"].includes(u.data.kind)
          )
            throw new ConflictException(
              "Bài học không phù hợp; không tự đánh dấu hoàn thành bài kiểm tra.",
            );
          await c.query(
            `INSERT INTO enab.academy_learning_event(enrollment_id,unit_id) VALUES($1,$2) ON CONFLICT DO NOTHING`,
            [e.id, u.id],
          );
          return { enrollmentId: e.id, unitId: u.id, completed: true };
        },
      ),
    );
  }
  submit(actor: string, enrollment: string, unit: string, raw: unknown) {
    const b = validate(academyEvidence, raw);
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { enrollment, unit, method: "submit", body: b.body },
        async () => {
          const e = await this.enrollment(c, actor, enrollment, true),
            u = await this.resource(c, unit, "units");
          if (
            u.course_id !== e.course_id ||
            u.status !== "published" ||
            !["exercise", "question"].includes(u.data.kind)
          )
            throw new ConflictException(
              "Bài tập không thuộc khóa học hoặc không nhận bài.",
            );
          return (
            await c.query(
              `INSERT INTO enab.academy_submission(enrollment_id,unit_id,body) VALUES($1,$2,$3) RETURNING *`,
              [e.id, u.id, b.body],
            )
          ).rows[0];
        },
      ),
    );
  }
  grade(actor: string, id: string, raw: unknown) {
    const b = validate(academyGrade, raw);
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, writePermission);
      return portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { id, method: "grade", ...b },
        async () => {
          const r = (
            await c.query(
              `SELECT s.*,e.account_id FROM enab.academy_submission s JOIN enab.academy_enrollment e ON e.id=s.enrollment_id WHERE s.id=$1 FOR UPDATE OF s`,
              [this.ctx.id(id)],
            )
          ).rows[0];
          if (!r) throw new NotFoundException("Không có bài nộp.");
          if (r.account_id === actor)
            throw new ForbiddenException("Không tự chấm bài của mình.");
          if (r.revision !== b.revision || r.status !== "submitted")
            throw new ConflictException("Bài nộp đã được xử lý.");
          await c.query(
            `UPDATE enab.academy_submission SET score=$2,feedback=$3,reviewed_by=$4,reviewed_at=clock_timestamp(),status='graded',revision=revision+1 WHERE id=$1`,
            [r.id, b.score, b.feedback, actor],
          );
          await this.ctx.audit(
            c,
            actor,
            "academy_submission",
            r.id,
            "academy.grade",
            { score: b.score, feedback: b.feedback },
          );
          return { id: r.id, status: "graded", score: b.score };
        },
      );
    });
  }
  register(actor: string, id: string, raw: unknown) {
    const b = validate(z.object({ requestKey: z.uuid() }).strict(), raw);
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { id, method: "register" },
        async () => {
          const w = await this.resource(c, id, "workshops", true);
          if (
            w.status !== "published" ||
            Date.parse(w.data.startsAt) <= Date.now()
          )
            throw new ConflictException("Workshop không còn nhận đăng ký.");
          const old = (
            await c.query(
              `SELECT * FROM enab.academy_registration WHERE workshop_id=$1 AND account_id=$2`,
              [w.id, actor],
            )
          ).rows[0];
          if (old && old.status !== "cancelled") return old;
          const count = Number(
              (
                await c.query(
                  `SELECT enab.academy_confirmed_seats($1) AS count`,
                  [w.id],
                )
              ).rows[0].count,
            ),
            status = count < w.data.capacity ? "confirmed" : "waitlisted";
          return (
            old
              ? await c.query(
                  `UPDATE enab.academy_registration SET status=$2,updated_at=clock_timestamp() WHERE id=$1 RETURNING *`,
                  [old.id, status],
                )
              : await c.query(
                  `INSERT INTO enab.academy_registration(workshop_id,account_id,status) VALUES($1,$2,$3) RETURNING *`,
                  [w.id, actor, status],
                )
          ).rows[0];
        },
      ),
    );
  }
  certificate(actor: string, enrollment: string, raw: unknown) {
    const b = validate(
      z
        .object({
          requestKey: z.uuid(),
          reason: z.string().trim().min(10).max(1000),
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, writePermission);
      return portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { enrollment, method: "certificate", reason: b.reason },
        async () => {
          await c.query(
            `SELECT pg_advisory_xact_lock(hashtextextended($1,0))`,
            ["academy-enrollment:" + this.ctx.id(enrollment)],
          );
          const e = (
            await c.query(`SELECT * FROM enab.academy_enrollment WHERE id=$1`, [
              this.ctx.id(enrollment),
            ])
          ).rows[0];
          if (!e) throw new NotFoundException("Không có ghi danh.");
          if (e.account_id === actor)
            throw new ForbiddenException("Không tự cấp chứng nhận.");
          const course = await this.resource(c, e.course_id, "courses");
          if (course.status !== "published" || !course.data.certificateEnabled)
            throw new ConflictException(
              "Chương trình chưa áp dụng cấp chứng nhận.",
            );
          // The enrollment lock serializes issuance even when a retried form has a new request key.
          const existing = (
            await c.query(
              `SELECT id,status,created_at FROM enab.academy_certificate WHERE enrollment_id=$1`,
              [e.id],
            )
          ).rows[0];
          if (existing) {
            if (existing.status !== "issued")
              throw new ConflictException(
                "Chứng nhận đã thu hồi; cần quy trình xét cấp lại riêng.",
              );
            return existing;
          }
          const required = e.required_units as {
            id: string;
            kind: string;
            passingScore: number | null;
          }[];
          if (!required.length)
            throw new ConflictException("Chưa có điều kiện hoàn thành.");
          for (const u of required) {
            if (["exercise", "question"].includes(u.kind)) {
              const s = (
                await c.query(
                  `SELECT score FROM enab.academy_submission WHERE enrollment_id=$1 AND unit_id=$2 AND status='graded'`,
                  [e.id, u.id],
                )
              ).rows[0];
              if (
                !s ||
                s.score < Math.max(e.passing_score, u.passingScore ?? 0)
              )
                throw new ConflictException("Chưa đạt bài kiểm tra bắt buộc.");
            } else if (
              !(
                await c.query(
                  `SELECT 1 FROM enab.academy_learning_event WHERE enrollment_id=$1 AND unit_id=$2`,
                  [e.id, u.id],
                )
              ).rowCount
            )
              throw new ConflictException("Chưa hoàn thành bài học bắt buộc.");
          }
          const cert = (
            await c.query(
              `INSERT INTO enab.academy_certificate(enrollment_id,issued_by,snapshot,reason) VALUES($1,$2,$3,$4) RETURNING id,status,created_at`,
              [
                e.id,
                actor,
                JSON.stringify({
                  courseId: course.id,
                  courseTitle: course.title,
                  enrollmentId: e.id,
                  requiredUnits: required,
                }),
                b.reason,
              ],
            )
          ).rows[0];
          await this.ctx.audit(
            c,
            actor,
            "academy_certificate",
            cert.id,
            "academy.certificate.issue",
            { enrollmentId: e.id, reason: b.reason },
          );
          return cert;
        },
      );
    });
  }
  feedback(actor: string, enrollment: string, raw: unknown) {
    const b = validate(academyFeedback, raw);
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { enrollment, method: "feedback", ...b },
        async () => {
          const e = await this.enrollment(c, actor, enrollment, true);
          return (
            await c.query(
              `INSERT INTO enab.academy_feedback(enrollment_id,score,body) VALUES($1,$2,$3) RETURNING id,status`,
              [e.id, b.score, b.body],
            )
          ).rows[0];
        },
      ),
    );
  }
  registrationAction(actor: string, id: string, raw: unknown) {
    const b = validate(
      z
        .object({
          action: z.enum(["confirm", "attend", "cancel"]),
          reason: z.string().trim().min(10).max(1000),
          requestKey: z.uuid(),
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, writePermission);
      return portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { method: "registration-action", id, ...b },
        async () => {
          const initial = (
            await c.query(
              `SELECT workshop_id FROM enab.academy_registration WHERE id=$1`,
              [this.ctx.id(id)],
            )
          ).rows[0];
          if (!initial) throw new NotFoundException("Không có đăng ký.");
          const w = await this.resource(
            c,
            initial.workshop_id,
            "workshops",
            true,
          );
          const r = (
            await c.query(
              `SELECT * FROM enab.academy_registration WHERE id=$1 FOR UPDATE`,
              [id],
            )
          ).rows[0];
          let status: string;
          if (b.action === "cancel") {
            if (r.status === "cancelled")
              throw new ConflictException("Đăng ký đã hủy.");
            status = "cancelled";
          } else if (b.action === "attend") {
            if (
              r.status !== "confirmed" ||
              Date.now() < Date.parse(w.data.startsAt) ||
              Date.now() > Date.parse(w.data.endsAt)
            )
              throw new ConflictException(
                "Chỉ điểm danh người đã xác nhận trong giờ diễn ra workshop.",
              );
            status = "attended";
          } else {
            if (
              r.status !== "waitlisted" ||
              w.status !== "published" ||
              Date.now() >= Date.parse(w.data.startsAt)
            )
              throw new ConflictException(
                "Đăng ký không còn đủ điều kiện xác nhận chỗ.",
              );
            const count = Number(
              (
                await c.query(
                  `SELECT enab.academy_confirmed_seats($1) AS count`,
                  [w.id],
                )
              ).rows[0].count,
            );
            if (count >= w.data.capacity)
              throw new ConflictException("Workshop đã đủ chỗ.");
            status = "confirmed";
          }
          await c.query(
            `UPDATE enab.academy_registration SET status=$2,updated_at=clock_timestamp() WHERE id=$1`,
            [r.id, status],
          );
          await this.ctx.audit(
            c,
            actor,
            "academy_registration",
            r.id,
            "academy.registration." + status,
            { reason: b.reason },
          );
          return { id: r.id, status };
        },
      );
    });
  }
  revokeCertificate(actor: string, id: string, raw: unknown) {
    const b = validate(
      z
        .object({
          reason: z.string().trim().min(10).max(1000),
          requestKey: z.uuid(),
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, writePermission);
      return portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { method: "certificate-revoke", id, ...b },
        async () => {
          const r = (
            await c.query(
              `SELECT c.*,e.account_id FROM enab.academy_certificate c JOIN enab.academy_enrollment e ON e.id=c.enrollment_id WHERE c.id=$1 FOR UPDATE OF c`,
              [this.ctx.id(id)],
            )
          ).rows[0];
          if (!r) throw new NotFoundException("Không có chứng nhận.");
          if (r.account_id === actor)
            throw new ForbiddenException("Không tự xử lý chứng nhận của mình.");
          if (r.status !== "issued")
            throw new ConflictException("Chứng nhận đã thu hồi.");
          await c.query(
            `UPDATE enab.academy_certificate SET status='revoked',revoked_by=$2,revoked_at=clock_timestamp() WHERE id=$1`,
            [r.id, actor],
          );
          await this.ctx.audit(
            c,
            actor,
            "academy_certificate",
            r.id,
            "academy.certificate.revoke",
            { reason: b.reason },
          );
          return { id: r.id, status: "revoked" };
        },
      );
    });
  }
  feedbackAction(actor: string, id: string, raw: unknown) {
    const b = validate(
      z
        .object({
          action: z.enum(["respond", "hide", "restore"]),
          response: z.string().trim().min(10).max(4000),
          requestKey: z.uuid(),
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) => {
      await this.ctx.require(c, actor, writePermission);
      return portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { method: "feedback-action", id, ...b },
        async () => {
          const r = (
            await c.query(
              `SELECT f.*,e.account_id FROM enab.academy_feedback f JOIN enab.academy_enrollment e ON e.id=f.enrollment_id WHERE f.id=$1 FOR UPDATE OF f`,
              [this.ctx.id(id)],
            )
          ).rows[0];
          if (!r) throw new NotFoundException("Không có phản hồi.");
          if (r.account_id === actor)
            throw new ForbiddenException(
              "Không tự kiểm duyệt phản hồi của mình.",
            );
          const status =
            b.action === "hide"
              ? "hidden"
              : b.action === "restore"
                ? "new"
                : "resolved";
          if (b.action === "restore" && r.status !== "hidden")
            throw new ConflictException("Phản hồi chưa bị ẩn.");
          await c.query(
            `UPDATE enab.academy_feedback SET status=$2,response=$3 WHERE id=$1`,
            [r.id, status, b.response],
          );
          await this.ctx.audit(
            c,
            actor,
            "academy_feedback",
            r.id,
            "academy.feedback." + status,
            { response: b.response },
          );
          return { id: r.id, status };
        },
      );
    });
  }
}
