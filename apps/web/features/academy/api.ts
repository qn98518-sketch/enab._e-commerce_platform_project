import { privateRequest } from "@/lib/api/private-request";
export const academyRequest = <T>(path: string, init: RequestInit = {}) =>
  privateRequest<T>(path, init, "academy");
export async function academyPublic<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T> {
  const base = process.env.NEXT_PUBLIC_API_BASE;
  if (!base) throw new Error("Dịch vụ học tập chưa được cấu hình.");
  const r = await fetch(base.replace(/\/$/, "") + "/academy/public" + path, {
    signal: signal ?? AbortSignal.timeout(20000),
    cache: "no-store",
  });
  const v = await r.json().catch(() => ({}));
  if (!r.ok)
    throw new Error(
      typeof v.message === "string" ? v.message : "Chưa tải được học liệu.",
    );
  return v as T;
}
export type Course = {
  id: string;
  title: string;
  status: string;
  data: {
    description: string;
    category: string;
    level: string;
    certificateEnabled: boolean;
    coverImage?: string | null;
    outcomes?: string[];
  };
  instructorName?: string | null;
  lessonCount?: number;
  totalDurationMinutes?: number;
  isFree?: boolean;
  featured?: boolean;
  featuredRank?: number | null;
  enrollmentId?: string;
  resumeUnitId?: string | null;
  progress?: number;
  completed?: number;
  required?: number;
};
export type Unit = {
  id: string;
  title: string;
  parentId: string | null;
  revision: number;
  data: {
    kind: string;
    order: number;
    required: boolean;
    durationMinutes: number;
    body?: string;
    resourceUrl?: string | null;
    transcript?: string;
    transcriptPending?: boolean;
    captionsUrl?: string | null;
    passingScore?: number | null;
    questions?: { id: string; prompt: string; options: string[] }[];
  };
};
export type State = {
  unit_id: string;
  note: string;
  position_seconds: number;
  revision: number;
};
export type Submission = {
  id: string;
  unit_id: string;
  body: string;
  status: string;
  score: number | null;
  feedback: string | null;
  revision: number;
  created_at: string;
};
export type Detail = {
  course: Course;
  instructor: { name: string; expertise: string } | null;
  units: Unit[];
  enrollment: {
    id: string;
    required_units: { id: string; kind: string; passingScore: number | null }[];
    passing_score: number;
  } | null;
  completed: string[];
  submissions: Submission[];
  states: State[];
  certificate: { id: string; status: string; created_at: string } | null;
};
export type Workshop = {
  id: string;
  title: string;
  data: {
    description: string;
    startsAt: string;
    endsAt: string;
    capacity: number;
    location: string;
    format?: "online" | "offline" | "hybrid";
    organizer?: string | null;
    coverImage?: string | null;
    cancelled?: boolean;
    courseId: string | null;
  };
};
export type Registration = {
  id: string;
  workshop_id: string;
  status: string;
  title: string | null;
  data: Workshop["data"] | null;
  join_url: string | null;
};
export const levelLabel: Record<string, string> = {
  beginner: "Cơ bản",
  intermediate: "Trung cấp",
  advanced: "Nâng cao",
};
export function safeLink(raw: string | null | undefined) {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && !u.username && !u.password
      ? u.href
      : null;
  } catch {
    return null;
  }
}
export function safeCoverImage(raw: string | null | undefined) {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\/(?!\/)[^\s\\]{1,500}$/.test(trimmed)) return trimmed;
  return safeLink(trimmed);
}
export function formatDuration(minutes?: number) {
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0)
    return "Tự học linh hoạt";
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded} phút`;
  const hours = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return rem ? `${hours} giờ ${String(rem).padStart(2, "0")} phút` : `${hours} giờ`;
}
export function workshopFormatLabel(w: Workshop["data"]) {
  if (w.format === "online") return "Trực tuyến";
  if (w.format === "offline") return "Trực tiếp";
  if (w.format === "hybrid") return "Kết hợp";
  const loc = (w.location ?? "").toLowerCase();
  if (loc.includes("kết hợp")) return "Kết hợp";
  if (
    loc.includes("trực tuyến") ||
    loc.includes("online") ||
    loc.includes("zoom") ||
    loc.includes("meet")
  )
    return "Trực tuyến";
  return "Trực tiếp";
}
export function formatWorkshopDateTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const time = new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
  const day = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
  return `${time} · ${day}`;
}
export function progressOf(d: Detail) {
  const required = d.enrollment?.required_units ?? [];
  const completed = required.filter((u) =>
    ["exercise", "question"].includes(u.kind)
      ? d.submissions.some(
          (s) =>
            s.unit_id === u.id &&
            s.status === "graded" &&
            s.score !== null &&
            s.score >=
              Math.max(d.enrollment?.passing_score ?? 0, u.passingScore ?? 0),
        )
      : d.completed.includes(u.id),
  ).length;
  return {
    total: required.length,
    completed,
    percent: required.length
      ? Math.floor((completed * 100) / required.length)
      : 0,
  };
}
