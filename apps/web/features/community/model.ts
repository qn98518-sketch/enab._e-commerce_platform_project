import { privateRequest } from "@/lib/api/private-request";
export type Entry = {
  id: string;
  kind: string;
  title: string;
  body: string;
  created_at: string;
  status: string;
  reason?: string;
  parent_id?: string;
  revision: number;
  own?: boolean;
  assigned?: boolean;
  member_count?: number;
  avatarUrl?: string | null;
};
export type Post = Entry & {
  author: string;
  avatarUrl: string | null;
  author_id: string;
  author_tags?: string[];
  group_id: string;
  topic_id: string;
  likes: number;
  liked: boolean;
  saved: boolean;
  comments: number;
};
export type Live = Entry & {
  description: string;
  starts_at: string;
  ends_at: string;
};
export type Tag = Entry & {
  valid_until: string;
  consent_until: string;
  evidence_ref?: string;
};
export type BoardData = {
  directory: Entry[];
  posts: Post[];
  comments: Post[];
  more: boolean;
  lives: Live[];
};
export type Mine = {
  groups: string[];
  records: Entry[];
  tags: Tag[];
  applications: { id: string; organization_name: string }[];
  lives: Live[];
  manage: boolean;
  sanctions: {
    id: string;
    reason: string;
    scope: string;
    expires_at: string;
  }[];
};
export type Queue = { records: Entry[]; tags: Tag[]; lives: Live[] };
export type Story = {
  id: string;
  image: string;
  title: string;
  category: string;
  summary: string;
  body: string;
};
export const request = <T>(path: string, init: RequestInit = {}) =>
  privateRequest<T>(path, init, "community");
export const link = (view: string, values: Record<string, string> = {}) =>
  "/community?" + new URLSearchParams({ view, ...values });
export const date = (v: string) =>
  new Date(v).toLocaleString("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  });
export const status: Record<string, string> = {
  submitted: "Chờ duyệt",
  published: "Đã đăng",
  assigned: "Đang xử lý",
  resolved: "Đã xử lý",
  hidden: "Đã ẩn",
  rejected: "Từ chối",
  approved: "Đã duyệt",
  needs_info: "Cần bổ sung",
  revoked: "Đã thu hồi",
  live: "Đang phát",
  ended: "Đã kết thúc",
  paused: "Tạm dừng",
  cancelled: "Đã hủy",
};
export const kinds: Record<string, string> = {
  post: "Bài viết",
  group: "Nhóm",
  comment: "Bình luận",
  mentor_request: "Yêu cầu hỗ trợ",
  topic: "Chủ đề",
  report: "Báo cáo",
  appeal: "Kháng nghị",
  mentor: "Mentor",
  partner: "Đối tác",
  pwd: "Người khuyết tật",
  support_center: "Trung tâm hỗ trợ NKT",
};
export function payload(
  kind: string,
  title: string,
  body: string,
  parentId: string | null = null,
  groupId: string | null = null,
  topicId: string | null = null,
) {
  return {
    kind,
    title,
    body,
    parentId,
    groupId,
    topicId,
    targetAccountId: null,
  };
}
export type Send = (
  path: string,
  body: Record<string, unknown>,
  notice: string,
  next?: string,
) => Promise<boolean>;
export const field = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim();
export async function board(
  query: string,
  actor: string | undefined,
  signal: AbortSignal,
) {
  if (actor) return request<BoardData>("/board?" + query, { signal });
  const base = process.env.NEXT_PUBLIC_API_BASE;
  if (!base) throw Error("Chưa cấu hình Community.");
  const r = await fetch(
    base.replace(/\/$/, "") + "/community/public/board?" + query,
    { signal, cache: "no-store" },
  );
  if (!r.ok) throw Error("Chưa tải được bảng tin. Vui lòng thử lại.");
  return (await r.json()) as BoardData;
}
