import {
  ConflictException,
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { z } from "zod";
import type { PoolClient } from "pg";
import {
  academyBrowse,
  academyStateInput,
  academyQuizInput,
} from "@enab/shared/academy";
import { validate } from "../account";
import { WorkspaceContext } from "../workspace/context";
import { portalCommand } from "../admin/command";
const nonce = z.object({ requestKey: z.uuid() }).strict();
const courseDto = (r: any) => ({
  id: r.id,
  title: r.title,
  status: r.status,
  data: {
    description: r.data.description,
    category: r.data.category,
    level: r.data.level,
    certificateEnabled: r.data.certificateEnabled,
    coverImage: r.data.coverImage ?? null,
    outcomes: r.data.outcomes ?? [],
  },
  instructorName:
    typeof r.instructor_name === "string" && r.instructor_name.trim()
      ? r.instructor_name.trim()
      : null,
  lessonCount: Number.isFinite(Number(r.lesson_count))
    ? Number(r.lesson_count)
    : undefined,
  totalDurationMinutes: Number.isFinite(Number(r.total_duration_minutes))
    ? Number(r.total_duration_minutes)
    : undefined,
  isFree: r.data?.isFree !== false && !(Number(r.data?.price) > 0),
  featured: r.data?.featured === true,
  featuredRank: Number.isFinite(Number(r.data?.featuredRank))
    ? Number(r.data.featuredRank)
    : null,
});
const unitDto = (r: any, full = false) => ({
  id: r.id,
  title: r.title,
  parentId: r.parent_id,
  revision: r.revision,
  data: {
    kind: r.data.kind,
    order: r.data.order,
    required: r.data.required,
    durationMinutes: r.data.durationMinutes,
    transcriptPending: r.data.transcriptPending === true,
    ...(full
      ? {
          body: r.data.body,
          resourceUrl: r.data.resourceUrl,
          transcript: r.data.transcript,
          captionsUrl: r.data.captionsUrl,
          questions: r.data.questions,
          passingScore: r.data.passingScore,
        }
      : {}),
  },
});
export class AcademyLearner {
  constructor(readonly ctx: WorkspaceContext) {}
  private async publicRead<T>(work: (c: PoolClient) => Promise<T>) {
    const c = await this.ctx.pool.connect();
    try {
      await c.query("BEGIN READ ONLY");
      await c.query("SELECT set_config('enab.actor_id','',true)");
      const result = await work(c);
      await c.query("COMMIT");
      return result;
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      if (e instanceof HttpException) throw e;
      throw new ServiceUnavailableException(
        "Chưa tải được học liệu. Vui lòng thử lại.",
      );
    } finally {
      c.release();
    }
  }
  catalog(raw: unknown) {
    const q = validate(academyBrowse, raw);
    return this.publicRead(async (c) => {
      // Search only public course fields and the same instructor details as overview().
      const catalog = `
        FROM enab.academy_resource AS course
        LEFT JOIN enab.academy_resource AS teacher
          ON teacher.id::text = course.data->>'instructorId'
          AND teacher.kind = 'instructors' AND teacher.status = 'published'
        WHERE course.kind = 'courses' AND course.status = 'published'
          AND ($1 = '' OR strpos(lower(course.data->>'description'), lower($4)) > 0 OR strpos(
            translate(lower(concat_ws(' ', course.title,
              course.data->>'category', course.data->>'outcomes',
              teacher.title, teacher.data->>'expertise')),
              'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ',
              'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd'), $1
          ) > 0)
          AND ($2 = '' OR course.data->>'category' = $2)
          AND ($3 = '' OR course.data->>'level' = $3)`;
      const term = q.q
        .toLocaleLowerCase("vi")
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .replaceAll("đ", "d");
      // Preserve accents in free text so “cơ bản” does not match “có bản chữ”.
      const args = [term, q.category, q.level, q.q];
      const total = (
        await c.query(`SELECT count(*)::integer AS n ${catalog}`, args)
      ).rows[0].n;
      const rows = (
        await c.query(
          `SELECT course.id, course.title, course.status, course.data, course.updated_at,
                  teacher.title AS instructor_name,
                  (
                    SELECT count(*)::integer
                    FROM enab.academy_resource u
                    WHERE u.course_id = course.id
                      AND u.kind = 'units'
                      AND u.status = 'published'
                      AND coalesce(u.data->>'kind', '') <> 'chapter'
                  ) AS lesson_count,
                  (
                    SELECT coalesce(sum(GREATEST(0, coalesce((u.data->>'durationMinutes')::integer, 0))), 0)::integer
                    FROM enab.academy_resource u
                    WHERE u.course_id = course.id
                      AND u.kind = 'units'
                      AND u.status = 'published'
                      AND coalesce(u.data->>'kind', '') <> 'chapter'
                  ) AS total_duration_minutes
            ${catalog}
            ORDER BY ${q.sort === "title" ? "course.title ASC, course.id" : "course.updated_at DESC, course.id"}
            LIMIT 12 OFFSET $5`,
          [...args, (q.page - 1) * 12],
        )
      ).rows;
      // The skill cards describe the entire public catalog, independent of filters and pagination.
      const groups = (
        await c.query<{ name: string; count: number }>(
          `SELECT data->>'category' AS name, count(*)::integer AS count
            FROM enab.academy_resource
            WHERE kind = 'courses' AND status = 'published' AND data->>'category' IS NOT NULL
            GROUP BY data->>'category' ORDER BY name`,
        )
      ).rows;
      return {
        items: rows.map(courseDto),
        total,
        page: q.page,
        categories: groups.map((group) => group.name),
        categoryCounts: Object.fromEntries(groups.map(({ name, count }) => [name, count])),
      };
    });
  }
  overview(id: string) {
    id = this.ctx.id(id);
    return this.publicRead(async (c) => {
      const r = (
        await c.query(
          `SELECT * FROM enab.academy_resource WHERE id=$1 AND kind='courses' AND status='published'`,
          [id],
        )
      ).rows[0];
      if (!r) throw new NotFoundException("Khóa học chưa được công bố.");
      const units = (
        await c.query(
          `SELECT id,title,parent_id,revision,data FROM enab.academy_resource WHERE course_id=$1 AND kind='units' AND status='published' ORDER BY (data->>'order')::integer,id`,
          [id],
        )
      ).rows;
      const teacher = (
        await c.query(
          `SELECT title,data->>'expertise' AS expertise FROM enab.academy_resource WHERE id=$1 AND kind='instructors' AND status='published'`,
          [r.data.instructorId],
        )
      ).rows[0];
      return {
        course: courseDto(r),
        units: units.map((x) => unitDto(x)),
        instructor: teacher
          ? { name: teacher.title, expertise: teacher.expertise }
          : null,
      };
    });
  }
  detail(actor: string, id: string) {
    id = this.ctx.id(id);
    return this.ctx.tx(actor, async (c) => {
      const r = (
        await c.query(
          `SELECT * FROM enab.academy_resource WHERE id=$1 AND kind='courses' AND status='published'`,
          [id],
        )
      ).rows[0];
      if (!r)
        throw new NotFoundException(
          "Khóa học chưa được công bố hoặc đang tạm ẩn.",
        );
      const e =
        (
          await c.query(
            `SELECT id,required_units,passing_score,created_at FROM enab.academy_enrollment WHERE course_id=$1 AND account_id=$2`,
            [id, actor],
          )
        ).rows[0] ?? null;
      const units = (
        await c.query(
          `SELECT id,title,parent_id,revision,data FROM enab.academy_resource WHERE course_id=$1 AND kind='units' AND status='published' ORDER BY (data->>'order')::integer,id`,
          [id],
        )
      ).rows;
      const teacher = (
        await c.query(
          `SELECT title,data->>'expertise' AS expertise FROM enab.academy_resource WHERE id=$1 AND kind='instructors' AND status IN('approved','published')`,
          [r.data.instructorId],
        )
      ).rows[0];
      const events = e
        ? (
            await c.query(
              `SELECT unit_id FROM enab.academy_learning_event WHERE enrollment_id=$1`,
              [e.id],
            )
          ).rows.map((x) => x.unit_id)
        : [];
      const submissions = e
        ? (
            await c.query(
              `SELECT id,unit_id,body,status,score,feedback,revision,created_at FROM enab.academy_submission WHERE enrollment_id=$1 ORDER BY created_at`,
              [e.id],
            )
          ).rows
        : [];
      const states = e
        ? (
            await c.query(
              `SELECT unit_id,note,position_seconds,revision FROM enab.academy_learning_state WHERE enrollment_id=$1`,
              [e.id],
            )
          ).rows
        : [];
      const certificate = e
        ? ((
            await c.query(
              `SELECT id,status,created_at FROM enab.academy_certificate WHERE enrollment_id=$1`,
              [e.id],
            )
          ).rows[0] ?? null)
        : null;
      return {
        course: courseDto(r),
        instructor: teacher
          ? { name: teacher.title, expertise: teacher.expertise }
          : null,
        units: units.map((u) => unitDto(u, !!e)),
        enrollment: e,
        completed: events,
        submissions,
        states,
        certificate,
      };
    });
  }
  mine(actor: string) {
    return this.ctx.tx(actor, async (c) => {
      const courses = (
        await c.query(
          `SELECT e.id AS enrollment_id,e.course_id,e.required_units,e.passing_score,e.created_at,
                  r.id,r.title,r.status,r.data,
                  teacher.title AS instructor_name,
                  coalesce(unit_stats.lesson_count, 0)::integer AS lesson_count,
                  coalesce(unit_stats.total_duration_minutes, 0)::integer AS total_duration_minutes
           FROM enab.academy_enrollment e
           LEFT JOIN enab.academy_resource r
             ON r.id=e.course_id AND r.status='published'
           LEFT JOIN enab.academy_resource teacher
             ON teacher.id::text = r.data->>'instructorId'
             AND teacher.kind = 'instructors'
             AND teacher.status IN ('approved', 'published')
           LEFT JOIN LATERAL (
             SELECT count(*)::integer AS lesson_count,
                    coalesce(sum(GREATEST(0, coalesce((u.data->>'durationMinutes')::integer, 0))), 0)::integer AS total_duration_minutes
             FROM enab.academy_resource u
             WHERE u.course_id = e.course_id
               AND u.kind = 'units'
               AND u.status = 'published'
               AND coalesce(u.data->>'kind', '') <> 'chapter'
           ) unit_stats ON true
           WHERE e.account_id=$1
           ORDER BY e.created_at DESC`,
          [actor],
        )
      ).rows;
      const events = (
        await c.query(
          `SELECT v.enrollment_id,v.unit_id FROM enab.academy_learning_event v JOIN enab.academy_enrollment e ON e.id=v.enrollment_id WHERE e.account_id=$1`,
          [actor],
        )
      ).rows;
      const submissions = (
        await c.query(
          `SELECT s.enrollment_id,s.unit_id,s.score,s.status,s.feedback FROM enab.academy_submission s JOIN enab.academy_enrollment e ON e.id=s.enrollment_id WHERE e.account_id=$1`,
          [actor],
        )
      ).rows;
      const states = (
        await c.query(
          `SELECT st.enrollment_id,st.unit_id,st.updated_at FROM enab.academy_learning_state st JOIN enab.academy_enrollment e ON e.id=st.enrollment_id WHERE e.account_id=$1 ORDER BY st.updated_at DESC`,
          [actor],
        )
      ).rows;
      return {
        items: courses.map((r) => {
          const required = (r.required_units as any[]) ?? [];
          const isUnitDone = (u: any) =>
            ["exercise", "question"].includes(u.kind)
              ? submissions.some(
                  (s) =>
                    s.enrollment_id === r.enrollment_id &&
                    s.unit_id === u.id &&
                    s.status === "graded" &&
                    s.score >= Math.max(r.passing_score, u.passingScore ?? 0),
                )
              : events.some(
                  (e) =>
                    e.enrollment_id === r.enrollment_id && e.unit_id === u.id,
                );
          const completed = required.filter(isUnitDone).length;
          const incompleteIds = new Set(
            required.filter((u) => !isUnitDone(u)).map((u) => u.id),
          );
          const recentState = states.find(
            (st) =>
              st.enrollment_id === r.enrollment_id &&
              incompleteIds.has(st.unit_id),
          );
          const firstIncomplete = required.find((u) => incompleteIds.has(u.id));
          const resumeUnitId =
            recentState?.unit_id ??
            firstIncomplete?.id ??
            required[0]?.id ??
            null;
          return {
            ...courseDto({
              id: r.course_id,
              title: r.title ?? "Khóa học tạm ẩn",
              status: r.status ?? "hidden",
              data: r.data ?? {},
              instructor_name: r.instructor_name,
              lesson_count: r.lesson_count,
              total_duration_minutes: r.total_duration_minutes,
            }),
            enrollmentId: r.enrollment_id,
            resumeUnitId,
            required: required.length,
            completed,
            progress: required.length
              ? Math.floor((completed * 100) / required.length)
              : 0,
          };
        }),
      };
    });
  }
  private async own(
    c: PoolClient,
    actor: string,
    enrollment: string,
    unit?: string,
  ) {
    await c.query(`SELECT pg_advisory_xact_lock(hashtextextended($1,0))`, [
      "academy-enrollment:" + this.ctx.id(enrollment),
    ]);
    const e = (
      await c.query(
        `SELECT * FROM enab.academy_enrollment WHERE id=$1 AND account_id=$2`,
        [enrollment, actor],
      )
    ).rows[0];
    if (!e) throw new NotFoundException("Không có ghi danh của bạn.");
    await c.query(
      `SELECT pg_advisory_xact_lock_shared(hashtextextended($1,0))`,
      ["academy-resource:" + e.course_id],
    );
    const u = unit
      ? (
          await c.query(
            `SELECT u.id FROM enab.academy_resource u JOIN enab.academy_resource c ON c.id=u.course_id WHERE u.id=$1 AND u.course_id=$2 AND u.kind='units' AND u.status='published' AND c.status='published'`,
            [this.ctx.id(unit), e.course_id],
          )
        ).rows[0]
      : null;
    if (unit && !u)
      throw new NotFoundException("Bài học không thuộc khóa đang học.");
    return e;
  }
  state(actor: string, enrollment: string, unit: string, raw: unknown) {
    const b = validate(academyStateInput, raw);
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { method: "learning-state", enrollment, unit, ...b },
        async () => {
          const e = await this.own(c, actor, enrollment, unit);
          const old = (
            await c.query(
              `SELECT revision FROM enab.academy_learning_state WHERE enrollment_id=$1 AND unit_id=$2`,
              [e.id, unit],
            )
          ).rows[0];
          if ((old?.revision ?? 0) !== b.revision)
            throw new ConflictException(
              "Ghi chú đã đổi ở phiên khác. Tải lại trước khi lưu.",
            );
          return (
            await c.query(
              `INSERT INTO enab.academy_learning_state(enrollment_id,unit_id,note,position_seconds,revision) VALUES($1,$2,$3,$4,1) ON CONFLICT(enrollment_id,unit_id) DO UPDATE SET note=excluded.note,position_seconds=excluded.position_seconds,revision=enab.academy_learning_state.revision+1,updated_at=clock_timestamp() RETURNING unit_id,note,position_seconds,revision`,
              [e.id, unit, b.note, b.positionSeconds],
            )
          ).rows[0];
        },
      ),
    );
  }
  quiz(actor: string, enrollment: string, unit: string, raw: unknown) {
    const b = validate(academyQuizInput, raw);
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { method: "quiz", enrollment, unit, ...b },
        async () => {
          await this.own(c, actor, enrollment, unit);
          return (
            await c.query(
              `SELECT * FROM enab.academy_grade_quiz($1,$2,$3,$4)`,
              [enrollment, unit, b.revision, JSON.stringify(b.answers)],
            )
          ).rows[0];
        },
      ),
    );
  }
  workshops() {
    return this.publicRead(async (c) => ({
      items: (
        await c.query(
          `SELECT id,title,data-'joinUrl' AS data
           FROM enab.academy_resource
           WHERE kind='workshops'
             AND status='published'
             AND coalesce(data->>'cancelled', 'false') <> 'true'
             AND (data->>'startsAt')::timestamptz > clock_timestamp()
           ORDER BY (data->>'startsAt')::timestamptz ASC, id
           LIMIT 100`,
        )
      ).rows,
    }));
  }
  schedule(actor: string) {
    return this.ctx.tx(actor, async (c) => ({
      items: (
        await c.query(
          `SELECT r.id,r.workshop_id,r.status,w.title,w.data-'joinUrl' AS data,CASE WHEN r.status IN('confirmed','attended') AND w.status='published' THEN w.data->>'joinUrl' END AS join_url FROM enab.academy_registration r LEFT JOIN enab.academy_resource w ON w.id=r.workshop_id WHERE r.account_id=$1 ORDER BY (w.data->>'startsAt')::timestamptz DESC NULLS LAST,r.id`,
          [actor],
        )
      ).rows,
    }));
  }
  cancelRegistration(actor: string, id: string, raw: unknown) {
    const b = validate(nonce, raw);
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { method: "cancel-workshop", id },
        async () => {
          const hint = (
            await c.query(
              `SELECT workshop_id FROM enab.academy_registration WHERE id=$1 AND account_id=$2`,
              [this.ctx.id(id), actor],
            )
          ).rows[0];
          if (!hint) throw new NotFoundException("Không có đăng ký của bạn.");
          await c.query(
            `SELECT pg_advisory_xact_lock(hashtextextended($1,0))`,
            ["academy-resource:" + hint.workshop_id],
          );
          const r = (
            await c.query(
              `SELECT r.status,w.data FROM enab.academy_registration r LEFT JOIN enab.academy_resource w ON w.id=r.workshop_id WHERE r.id=$1 AND r.account_id=$2 FOR UPDATE OF r`,
              [id, actor],
            )
          ).rows[0];
          if (r.status === "cancelled") return { id, status: "cancelled" };
          if (
            !["confirmed", "waitlisted"].includes(r.status) ||
            !r.data ||
            Date.parse(r.data.startsAt) <= Date.now()
          )
            throw new ConflictException(
              "Buổi học đã bắt đầu; liên hệ hỗ trợ để xử lý.",
            );
          await c.query(
            `UPDATE enab.academy_registration SET status='cancelled',updated_at=clock_timestamp() WHERE id=$1`,
            [id],
          );
          await this.ctx.audit(
            c,
            actor,
            "academy_registration",
            id,
            "academy.registration.cancelled",
            { reason: "Người học hủy trước giờ bắt đầu" },
          );
          return { id, status: "cancelled" };
        },
      ),
    );
  }
  supportList(actor: string) {
    return this.ctx.tx(actor, async (c) => ({
      mentors: (
        await c.query(
          `SELECT id,title,body FROM enab.community_record WHERE kind='mentor' AND status='approved' ORDER BY title,id LIMIT 100`,
        )
      ).rows,
      requests: (
        await c.query(
          `SELECT id,title,body,status,reason,created_at FROM enab.community_record WHERE kind='mentor_request' AND author_id=$1 ORDER BY created_at DESC LIMIT 100`,
          [actor],
        )
      ).rows,
    }));
  }
  support(actor: string, raw: unknown) {
    const b = validate(
      z
        .object({
          title: z.string().trim().min(1).max(200),
          body: z.string().trim().min(10).max(8000),
          category: z.string().trim().min(1).max(100),
          channel: z.enum(["text", "online"]),
          mentorId: z.uuid().nullable(),
          requestKey: z.uuid(),
        })
        .strict(),
      raw,
    );
    return this.ctx.tx(actor, async (c) =>
      portalCommand(
        c,
        "academy_command",
        actor,
        b.requestKey,
        { method: "learning-support", ...b },
        async () => {
          if (
            b.mentorId &&
            !(
              await c.query(
                `SELECT id FROM enab.community_record WHERE id=$1 AND kind='mentor' AND status='approved'`,
                [b.mentorId],
              )
            ).rowCount
          )
            throw new ConflictException("Mentor hiện không nhận yêu cầu.");
          const r = (
            await c.query(
              `INSERT INTO enab.community_record(kind,author_id,title,body,parent_id) VALUES('mentor_request',$1,$2,$3,$4) RETURNING id,status`,
              [
                actor,
                b.title,
                "Academy · " +
                  b.category +
                  " · " +
                  (b.channel === "text"
                    ? "Trao đổi bằng văn bản"
                    : "Đề nghị hướng dẫn trực tuyến") +
                  "\n" +
                  b.body,
                b.mentorId,
              ],
            )
          ).rows[0];
          await this.ctx.notify(c, actor, "academy-support:" + r.id, {
            title: "Đã tiếp nhận yêu cầu học tập",
            message: "Theo dõi phản hồi trong Academy → Hỗ trợ học tập.",
          });
          return r;
        },
      ),
    );
  }
}
