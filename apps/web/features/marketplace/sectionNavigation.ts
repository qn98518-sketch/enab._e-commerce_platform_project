// Keep header links and the compact menu on the same set of routes.
const academyLinks = [
  ["Khóa học", "/academy?view=courses"],
  ["Khóa học của tôi", "/academy?view=my"],
  ["Buổi học & workshop", "/academy?view=events"],
  ["Lịch học", "/academy?view=schedule"],
  ["Hỗ trợ chuyên gia", "/academy?view=support"],
] as const;

const communityLinks = [
  ["Bảng tin", "/community"],
  ["Nhóm hỗ trợ", "/community?view=groups"],
  ["Livestream", "/community?view=live"],
  ["Mentor", "/community?view=mentors"],
  ["Nguồn lực", "/community?view=partners"],
  ["Sự kiện", "/community?view=events"],
  ["Câu chuyện", "/community?view=stories"],
] as const;

export function sectionMenu(path: string, params: URLSearchParams) {
  const view = params.get("view") ?? "";
  if (path === "/academy") {
    const current = [
      "my",
      "progress",
      "learn",
      "lesson",
      "transcript",
      "practice",
    ].includes(view)
      ? "my"
      : ["events", "sessions"].includes(view)
        ? "events"
        : ["schedule", "support"].includes(view)
          ? view
          : "courses";
    return {
      name: "Điều hướng Academy",
      links: academyLinks,
      active: "/academy?view=" + current,
      placeholder: "Tìm khóa học, kỹ năng, giảng viên...",
      maxLength: 200,
    };
  }
  if (path === "/community") {
    const aliases: Record<string, string> = {
      group: "groups",
      mentor: "mentors",
      resources: "partners",
      schedule: "live",
      post: "board",
      compose: "board",
    };
    const current = params.has("story")
      ? "stories"
      : params.has("post")
        ? "board"
        : Object.hasOwn(aliases, view)
          ? aliases[view]
          : view || "board";
    return {
      name: "Điều hướng Community",
      links: communityLinks,
      active: current === "board" ? "/community" : "/community?view=" + current,
      placeholder: "Tìm bài viết, nhóm, Mentor...",
      maxLength: 120,
    };
  }
  return null;
}

export function sectionSearch(
  path: string,
  query: string,
  params: URLSearchParams,
) {
  const q = query.trim();
  if (path === "/academy") {
    const next = new URLSearchParams({ view: "courses" });
    if (q) next.set("q", q.slice(0, 200));
    if (["courses", "catalog"].includes(params.get("view") ?? "")) {
      for (const key of ["category", "level", "sort"]) {
        const filter = params.get(key);
        if (filter) next.set(key, filter);
      }
    }
    return "/academy?" + next;
  }
  if (path === "/community")
    return q
      ? "/community?" +
          new URLSearchParams({ view: "search", q: q.slice(0, 120) })
      : "/community";
  return null;
}
