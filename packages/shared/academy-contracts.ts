import { z } from "zod";
const text = (max = 200) => z.string().trim().min(1).max(max);
const url = z.url().refine((v) => {
  const u = new URL(v);
  return u.protocol === "https:" && !u.username && !u.password;
}, "Cần URL HTTPS công khai.");
const coverMedia = z.union([
  url,
  z
    .string()
    .trim()
    .regex(/^\/(?!\/)[^\s\\]{1,500}$/, "Cần URL HTTPS hoặc đường dẫn ảnh hợp lệ."),
]);
export const academyInstructor = z
  .object({
    name: text(160),
    expertise: text(2000),
    accountId: z.uuid(),
    type: z.enum(["person", "organization"]).default("person"),
    sourceRef: z.string().trim().min(1).max(200).optional(),
    consentUntil: z.iso.datetime({ offset: true }).nullable(),
  })
  .strict()
  .superRefine((v, c) => {
    if (v.type === "person" && !v.consentUntil)
      c.addIssue({
        code: "custom",
        path: ["consentUntil"],
        message: "Hồ sơ giảng viên cá nhân cần thời hạn đồng thuận.",
      });
  });
export const academyCourse = z
  .object({
    title: text(),
    sourceRef: z.string().trim().min(1).max(200).optional(),
    description: text(10000),
    instructorId: z.uuid(),
    category: text(100),
    level: z.enum(["beginner", "intermediate", "advanced"]),
    passingScore: z.number().int().min(0).max(100),
    certificateEnabled: z.boolean(),
    coverImage: coverMedia.nullable().optional(),
    outcomes: z.array(text(500)).max(20).optional(),
  })
  .strict();
export const academyUnit = z
  .object({
    courseId: z.uuid(),
    sourceRef: z.string().trim().min(1).max(200).optional(),
    parentId: z.uuid().nullable(),
    kind: z.enum(["chapter", "lesson", "material", "exercise", "question"]),
    title: text(),
    body: text(20000),
    order: z.number().int().min(0).max(10000),
    required: z.boolean(),
    durationMinutes: z.number().int().min(0).max(1440),
    resourceUrl: url.nullable(),
    transcript: z.string().trim().max(20000),
    transcriptPending: z.boolean().default(false),
    alt: z.string().trim().max(500),
    passingScore: z.number().int().min(0).max(100).nullable(),
    captionsUrl: url.nullable().optional(),
    sourceUrl: url.nullable().optional(),
    quiz: z
      .array(
        z
          .object({
            id: z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/),
            prompt: text(2000),
            options: z.array(text(1000)).min(2).max(6),
            correctIndex: z.number().int().min(0).max(5),
          })
          .strict(),
      )
      .max(30)
      .optional(),
  })
  .strict()
  .superRefine((v, c) => {
    if (
      v.quiz?.length &&
      (!["exercise", "question"].includes(v.kind) ||
        new Set(v.quiz.map((q) => q.id)).size !== v.quiz.length ||
        v.quiz.some((q) => q.correctIndex >= q.options.length))
    )
      c.addIssue({
        code: "custom",
        path: ["quiz"],
        message: "Câu hỏi/đáp án không hợp lệ hoặc mã câu hỏi trùng.",
      });
    if (v.kind === "chapter" && v.parentId)
      c.addIssue({
        code: "custom",
        path: ["parentId"],
        message: "Chương thuộc trực tiếp khóa học, không lồng chương.",
      });
    if (
      v.resourceUrl &&
      v.kind === "lesson" &&
      !v.transcript &&
      !v.transcriptPending
    )
      c.addIssue({
        code: "custom",
        path: ["transcript"],
        message: "Bài có media cần transcript.",
      });
    if (
      v.transcriptPending &&
      (v.kind !== "lesson" ||
        !academyMedia(v.resourceUrl) ||
        v.transcript ||
        v.captionsUrl)
    )
      c.addIssue({
        code: "custom",
        path: ["transcriptPending"],
        message:
          "Chỉ mở tạm video được hỗ trợ khi chưa có bản chữ/phụ đề; cần bỏ đánh dấu khi đã bổ sung.",
      });
    if (v.kind === "exercise" && v.passingScore === null)
      c.addIssue({
        code: "custom",
        path: ["passingScore"],
        message: "Cần điểm đạt.",
      });
  });
export const academyWorkshop = z
  .object({
    title: text(),
    sourceRef: z.string().trim().min(1).max(200).optional(),
    description: text(10000),
    courseId: z.uuid().nullable(),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    capacity: z.number().int().min(1).max(100000),
    location: text(500),
    format: z.enum(["online", "offline", "hybrid"]).optional(),
    organizer: text(160).optional(),
    coverImage: coverMedia.nullable().optional(),
    cancelled: z.boolean().optional(),
    joinUrl: url.nullable(),
  })
  .strict()
  .refine(
    (v) => Date.parse(v.endsAt) > Date.parse(v.startsAt),
    "Giờ kết thúc phải sau giờ bắt đầu.",
  );
export const academyLifecycle = z
  .object({
    action: z.enum([
      "submit",
      "approve",
      "supplement",
      "reject",
      "publish",
      "hide",
    ]),
    revision: z.number().int().min(0),
    reason: text(1000),
    requestKey: z.uuid(),
  })
  .strict();
export const academySave = z
  .object({
    revision: z.number().int().min(0).optional(),
    requestKey: z.uuid(),
    data: z.unknown(),
  })
  .strict();
export const academyEvidence = z
  .object({ requestKey: z.uuid(), body: text(10000) })
  .strict();
export const academyGrade = z
  .object({
    revision: z.number().int().min(0),
    score: z.number().int().min(0).max(100),
    feedback: text(4000),
    requestKey: z.uuid(),
  })
  .strict();
export const academyFeedback = z
  .object({
    score: z.number().int().min(1).max(5),
    body: text(4000),
    requestKey: z.uuid(),
  })
  .strict();
export const academyTransition: Record<string, Record<string, string>> = {
  draft: { submit: "submitted" },
  needs_info: { submit: "submitted" },
  submitted: {
    approve: "approved",
    supplement: "needs_info",
    reject: "rejected",
  },
  approved: { publish: "published" },
  published: { hide: "hidden" },
  hidden: { submit: "submitted", publish: "published" },
};
export const academyEntities = [
  "instructors",
  "courses",
  "units",
  "workshops",
] as const;
export type AcademyEntity = (typeof academyEntities)[number];
export type AcademyRow = {
  id: string;
  revision: number;
  status: string;
  created_by: string;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
  data: Record<string, unknown>;
};

export const academyBrowse = z
  .object({
    q: z.string().trim().max(200).default(""),
    category: z.string().trim().max(100).default(""),
    level: z.enum(["", "beginner", "intermediate", "advanced"]).default(""),
    sort: z.enum(["newest", "title"]).default("newest"),
    page: z.coerce.number().int().min(1).max(10000).default(1),
  })
  .strict();
export const academyStateInput = z
  .object({
    revision: z.number().int().min(0),
    note: z.string().max(10000),
    positionSeconds: z.number().finite().min(0).max(86400),
    requestKey: z.uuid(),
  })
  .strict();
export const academyQuizInput = z
  .object({
    revision: z.number().int().min(0),
    answers: z.record(
      z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/),
      z.number().int().min(0).max(5),
    ),
    requestKey: z.uuid(),
  })
  .strict();
export function academyMedia(
  raw: string | null | undefined,
): { provider: "drive" | "file"; url: string; externalUrl: string } | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    if (u.hostname === "drive.google.com") {
      const m = u.pathname.match(
        /^\/file\/d\/([a-zA-Z0-9_-]{20,100})(?:\/(?:view|preview))?\/?$/,
      );
      if (!m || [...u.searchParams.keys()].some((k) => k !== "usp"))
        return null;
      return {
        provider: "drive",
        url: "https://drive.google.com/file/d/" + m[1] + "/preview",
        externalUrl: "https://drive.google.com/file/d/" + m[1] + "/view",
      };
    }
    if (/\.(mp4|webm|ogg)$/i.test(u.pathname))
      return { provider: "file", url: u.href, externalUrl: u.href };
    return null;
  } catch {
    return null;
  }
}

export const academyPendingTranscriptNotice =
  "Video hiện chưa có bản chữ/phụ đề. Hệ thống enab sẽ bổ sung sau.";

export const academyManagementQuery = z.object({
  q: z.string().trim().max(120).default(""),
  status: z.string().trim().max(40).default(""),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  size: z.coerce.number().int().min(1).max(100).default(12),
}).strict();
