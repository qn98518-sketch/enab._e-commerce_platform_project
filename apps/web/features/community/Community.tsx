"use client";
import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  Newspaper,
  Users,
  Video,
  BookOpen,
  LifeBuoy,
  CalendarDays,
  Bookmark,
  Heart,
  MessageCircle,
  ShieldCheck,
  PenLine,
  Share2,
  Flag,
  ChevronRight,
  Clock,
  Handshake,
  ArrowRight,
  Check,
  CheckCircle,
  History,
  X,
} from "lucide-react";
import {
  accountUpdated,
  type Account,
  currentAccount,
  syncAccount,
  sessionChanged,
} from "@/lib/auth/session";
import {
  academyPublic,
  formatWorkshopDateTime,
  safeCoverImage,
  type Workshop,
  type Course,
} from "@/features/academy/api";
import {
  board,
  request,
  date,
  link,
  kinds,
  status,
  payload,
  field,
  type Mine,
  type Queue,
  type BoardData,
  type Entry,
  type Live,
  type Post,
  type Story,
  type Send,
} from "./model";
import { AvatarImage } from "@/features/account/AccountAvatar";
import { useLocal } from "@/features/portals/PortalUI";
import { Composer, Review, Schedule, Verification, Support } from "./Forms";
import s from "./community.module.css";
const nav = [
  ["board", "Bảng tin", Newspaper],
  ["groups", "Nhóm hỗ trợ", Users],
  ["live", "Livestream", Video],
  ["mentors", "Mentor", Handshake],
  ["partners", "Nguồn lực", BookOpen],
  ["events", "Sự kiện", CalendarDays],
  ["stories", "Câu chuyện", PenLine],
  ["activity", "Hoạt động của tôi", History],
  ["saved", "Bài đã lưu", Bookmark],
  ["requests", "Yêu cầu hỗ trợ", LifeBuoy],
  ["verify", "Tag xác minh", ShieldCheck],
  ["review", "Kiểm duyệt", CheckCircle],
] as const;
const tabs = [
  ["all", "Dành cho bạn"],
  ["new", "Mới nhất"],
  ["following", "Đang theo dõi"],
  ["popular", "Nổi bật"],
];
const normalize = (v: string) =>
  v
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d");
const groupAvatar = (g: Entry) => {
  if (g.avatarUrl) return g.avatarUrl;
  const text = normalize(g.title);
  if (text.includes("thu cong") || text.includes("lang nghe"))
    return "/craft.jpg";
  if (text.includes("nguoi ban") || text.includes("gian hang"))
    return "/business/workshop.jpg";
  if (text.includes("hop tac xa") || text.includes("tro ly"))
    return "/story2.jpg";
  if (text.includes("ky nang so") || text.includes("tiep can"))
    return "/story3.jpg";
  return null;
};
const groupInitials = (title: string) => {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "N";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
};
const partnerVisual = (p: Entry) => {
  const text = normalize(p.title + " " + p.body);
  if (
    text.includes("hoa nhap") ||
    text.includes("trung tam") ||
    text.includes("huong nghiep")
  )
    return { category: "Trung tâm hỗ trợ", image: "/business/impact.webp" };
  if (
    text.includes("thu cong") ||
    text.includes("san xuat") ||
    text.includes("lang nghe")
  )
    return { category: "Nhóm sản xuất", image: "/business/weave.webp" };
  if (
    text.includes("ky nang so") ||
    text.includes("dao tao") ||
    text.includes("cong nghe")
  )
    return { category: "Đào tạo", image: "/business/tailor.webp" };
  return { category: "Đối tác hỗ trợ", image: "/business/fair.webp" };
};
type PostMedia = {
  kind: "image" | "video";
  src: string;
  alt: string;
};
type ParsedPost = {
  text: string;
  media: PostMedia[];
  courseHref: string | null;
  courseId: string | null;
  liveHref: string | null;
  liveId: string | null;
};
const mediaVideoExt = /\.(mp4|webm|ogg)(\?.*)?$/i;
const mediaImageExt = /\.(jpe?g|png|webp|gif|avif)(\?.*)?$/i;
function parsePostContent(raw: string): ParsedPost {
  const media: PostMedia[] = [];
  let courseHref: string | null = null;
  let courseId: string | null = null;
  let liveHref: string | null = null;
  let liveId: string | null = null;
  const kept: string[] = [];

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    const courseMatch = trimmed.match(
      /^(\/academy\?view=course&course=([a-f0-9-]{36}))$/i,
    );
    if (courseMatch) {
      courseHref = courseMatch[1];
      courseId = courseMatch[2];
      continue;
    }
    const liveMatch = trimmed.match(
      /^(\/community\?view=live(?:&id=([a-f0-9-]{36}))?)$/i,
    );
    if (liveMatch) {
      liveHref = liveMatch[1];
      liveId = liveMatch[2] ?? null;
      continue;
    }
    const mdImg = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (mdImg) {
      const safe = safeCoverImage(mdImg[2]);
      if (safe) {
        media.push({
          kind: mediaVideoExt.test(safe) ? "video" : "image",
          src: safe,
          alt: mdImg[1].trim() || "Hình ảnh bài viết",
        });
        continue;
      }
    }
    if (
      (trimmed.startsWith("/") || trimmed.startsWith("https://")) &&
      (mediaImageExt.test(trimmed) || mediaVideoExt.test(trimmed))
    ) {
      const safe = safeCoverImage(trimmed);
      if (safe) {
        media.push({
          kind: mediaVideoExt.test(safe) ? "video" : "image",
          src: safe,
          alt: "Hình ảnh bài viết",
        });
        continue;
      }
    }
    kept.push(line);
  }
  return {
    text: kept.join("\n").replace(/\n{3,}/g, "\n\n").trim(),
    media,
    courseHref,
    courseId,
    liveHref,
    liveId,
  };
}
const topicTone = (label: string) => {
  const n = normalize(label);
  if (n.includes("kinh nghiem")) return "experience";
  if (n.includes("hoc tap")) return "learning";
  if (n.includes("hoi dap")) return "qa";
  if (n.includes("su kien")) return "event";
  return "default";
};
const authorTagLabel: Record<string, string> = {
  pwd: "NKT",
  support_center: "TT hỗ trợ NKT",
};
function Body({
  text,
  truncate,
  readMoreHref,
  courses = [],
  lives = [],
}: {
  text: string;
  truncate?: number;
  readMoreHref?: string;
  courses?: Course[];
  lives?: Live[];
}) {
  const parsed = parsePostContent(text);
  const clipped =
    truncate && parsed.text.length > truncate
      ? parsed.text.slice(0, truncate).trimEnd()
      : null;
  const linkedCourse = parsed.courseId
    ? courses.find((c) => c.id === parsed.courseId)
    : undefined;
  const linkedLive = parsed.liveId
    ? lives.find((l) => l.id === parsed.liveId)
    : undefined;
  return (
    <div className={s.postContent}>
      {parsed.text && (
        <p className={s.body}>
          {clipped ? (
            <>
              {clipped}…{" "}
              {readMoreHref && <a href={readMoreHref}>Đọc tiếp</a>}
            </>
          ) : (
            parsed.text
          )}
        </p>
      )}
      {parsed.media.length > 0 && (
        <div
          className={
            parsed.media.length > 1
              ? `${s.postMedia} ${s.postMediaGrid}`
              : s.postMedia
          }
        >
          {parsed.media.map((m, idx) =>
            m.kind === "video" ? (
              <video
                key={m.src + idx}
                className={s.postMediaItem}
                src={m.src}
                controls
                playsInline
                preload="metadata"
              />
            ) : (
              <img
                key={m.src + idx}
                className={s.postMediaItem}
                src={m.src}
                alt={m.alt}
                loading="lazy"
                decoding="async"
              />
            ),
          )}
        </div>
      )}
      {(parsed.courseHref || parsed.liveHref) && (
        <div className={s.postAttachments}>
          {parsed.courseHref && (
            <a className={s.courseLink} href={parsed.courseHref}>
              <BookOpen size={17} aria-hidden="true" />
              <span>
                <strong>Học khóa liên quan</strong>
                {linkedCourse && <small>{linkedCourse.title}</small>}
              </span>
              <ArrowRight size={15} aria-hidden="true" />
            </a>
          )}
          {parsed.liveHref && (
            <a
              className={s.liveBtn}
              href={parsed.liveHref}
              title={linkedLive?.title}
            >
              <Video size={17} aria-hidden="true" />
              <span>Xem phiên livestream</span>
              <ArrowRight size={15} aria-hidden="true" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}
export default function Community({
  params,
  stories,
}: {
  params: URLSearchParams;
  stories: Story[];
}) {
  const [account, set] = useState(currentAccount);
  const actor = account?.id;
  useEffect(() => {
    let live = true;
    const change = () => {
      if (live) set(currentAccount());
    };
    window.addEventListener(sessionChanged, change);
    window.addEventListener(accountUpdated, change);
    void syncAccount().then(change).catch(change);
    return () => {
      live = false;
      window.removeEventListener(sessionChanged, change);
      window.removeEventListener(accountUpdated, change);
    };
  }, []);
  return (
    <Space
      key={(actor || "guest") + params.toString()}
      account={account}
      params={params}
      stories={stories}
    />
  );
}
function Space({
  account,
  params,
  stories,
}: {
  account: Account | null;
  params: URLSearchParams;
  stories: Story[];
}) {
  const actor = account?.id;
  const storyId = params.get("story");
  const [saved, setSaved] = useLocal<string[]>("enab-stories-v1", []);
  const story = stories.find((x) => x.id === storyId);
  const view = storyId
      ? "stories"
      : params.get("post")
        ? "post"
        : params.get("view") === "resources"
          ? "mentors"
          : params.get("view") || "board",
    id = params.get("post") || params.get("id") || "",
    tab = params.get("tab") || "all",
    q = params.get("q") || "",
    group = params.get("group") || "",
    page = Math.max(1, Number(params.get("page")) || 1);
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    const strip = menu.current;
    const active = strip?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!strip || !active || strip.scrollWidth <= strip.clientWidth) return;
    const linkBox = active.getBoundingClientRect();
    const menuBox = strip.getBoundingClientRect();
    if (linkBox.right > menuBox.right || linkBox.left < menuBox.left)
      strip.scrollLeft +=
        linkBox.left - menuBox.left - (menuBox.width - linkBox.width) / 2;
  }, [view]);
  const [data, setData] = useState<BoardData>(),
    [mine, me] = useState<Mine>(),
    [queue, review] = useState<Queue>(),
    [events, setEvents] = useState<Workshop[]>(),
    [courses, learn] = useState<Course[]>([]),
    [retry, refresh] = useState(0),
    [notice, tell] = useState(""),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false),
    [eventError, eventFail] = useState(false),
    [copy, showCopy] = useState(""),
    [connectPartner, setConnectPartner] = useState<Entry | null>(null),
    [sentPartnerIds, setSentPartnerIds] = useState<string[]>([]);
  useEffect(() => {
    if (!connectPartner) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setConnectPartner(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [connectPartner]);
  const pending = useRef(false),
    last = useRef({ body: "", key: "" });
  const filters = new URLSearchParams({ page: String(page) });
  if (view === "post") filters.set("post", id);
  if (view === "group") filters.set("group", id);
  if (view === "profile") filters.set("author", id);
  if (view === "search") filters.set("q", q);
  if (view === "saved") filters.set("sort", "saved");
  if (view === "board" && tabs.some((t) => t[0] === tab))
    filters.set("sort", tab);
  const query = filters.toString();
  useEffect(() => {
    if (
      !actor ||
      !["board", "post", "saved", "group", "profile", "search"].includes(view)
    )
      return;
    function sync() {
      if (
        !document.hidden &&
        !pending.current &&
        currentAccount()?.id === actor
      )
        refresh((v) => v + 1);
    }
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [actor, view]);
  useEffect(() => {
    const ctrl = new AbortController(),
      signal = ctrl.signal;
    const problem = (e: Error) => {
      if (!signal.aborted) fail(e.message);
    };
    fail("");
    void board(query, actor, signal)
      .then((v) => {
        if (!signal.aborted) setData(v);
      })
      .catch(problem);
    if (actor)
      void request<Mine>("/mine", { signal })
        .then((v) => {
          if (!signal.aborted) me(v);
          if (view === "review" && v.manage)
            return request<Queue>("/queue", { signal }).then((x) => {
              if (!signal.aborted) review(x);
            });
        })
        .catch(problem);
    return () => ctrl.abort();
  }, [actor, retry, query, view]);
  useEffect(() => {
    const ctrl = new AbortController();
    void academyPublic<{ items: Workshop[] }>("/workshops", ctrl.signal)
      .then((v) => setEvents(v.items))
      .catch(() => {
        if (!ctrl.signal.aborted) eventFail(true);
      });
    if (["board", "compose", "post", "group", "saved", "profile", "search"].includes(view))
      void academyPublic<{ items: Course[] }>(
        "/catalog?page=1&sort=newest",
        ctrl.signal,
      )
        .then((v) => learn(v.items))
        .catch(() => {});
    return () => ctrl.abort();
  }, [view]);
  const login =
    "/account?view=signin&next=" +
    encodeURIComponent(
      link(
        view,
        Object.fromEntries(
          [...params].filter(([k]) =>
            ["post", "id", "tab", "group"].includes(k),
          ),
        ),
      ),
    );
  const send: Send = async (path, body, msg, next) => {
    if (!actor) {
      location.assign(login);
      return false;
    }
    if (pending.current) return false;
    const signature = path + JSON.stringify(body);
    if (last.current.body !== signature)
      last.current = { body: signature, key: crypto.randomUUID() };
    pending.current = true;
    setBusy(true);
    tell("");
    fail("");
    try {
      await request(path, {
        method: "POST",
        body: JSON.stringify({ ...body, requestKey: last.current.key }),
      });
      last.current.body = "";
      tell(msg);
      if (next) location.assign(next);
      else refresh((v) => v + 1);
      return true;
    } catch (e) {
      fail((e as Error).message);
      return false;
    } finally {
      setBusy(false);
      pending.current = false;
    }
  };
  const directory = data?.directory || [],
    groups = directory.filter((x) => x.kind === "group"),
    topics = directory.filter((x) => x.kind === "topic"),
    mentors = directory.filter((x) => x.kind === "mentor"),
    partners = directory.filter((x) => x.kind === "partner"),
    upcomingEvents = (events ?? [])
      .filter(
        (w) =>
          w.data &&
          w.data.cancelled !== true &&
          Date.parse(w.data.startsAt) > Date.now(),
      )
      .sort(
        (a, b) => Date.parse(a.data.startsAt) - Date.parse(b.data.startsAt),
      );
  const item = directory.find((x) => x.id === id),
    joined = (id: string) => mine?.groups.includes(id),
    partnerRequested = (partnerId: string) =>
      sentPartnerIds.includes(partnerId) ||
      Boolean(
        mine?.records.some(
          (r) =>
            r.kind === "mentor_request" &&
            r.parent_id === partnerId &&
            ["submitted", "assigned"].includes(r.status),
        ),
      );
  const posts = data?.posts || [],
    owner = account?.displayName?.trim() || "Thành viên",
    signin = (
      <div className={s.box}>
        <h2>Tham gia cộng đồng</h2>
        <p>Đăng nhập bằng tài khoản enab để sử dụng chức năng này.</p>
        <a className={s.primary} href={login}>
          Đăng nhập
        </a>
      </div>
    );
  const loading = <p role="status">Đang tải…</p>;
  const unavailable = (
    <p className={s.box}>
      Nội dung không còn hiển thị. <a href="/community">Về bảng tin</a>
    </p>
  );
  const empty = (v: string) => <p className={s.box}>{v}</p>;
  const postLink = (id: string) => link("post", { id });
  const report = (p: Entry) => (
    <a
      className={s.reportBtn}
      href={link("report", { id: p.id })}
      title="Báo cáo vi phạm"
      aria-label={"Báo cáo " + (p.title || "bình luận")}
    >
      <Flag size={15} aria-hidden="true" />
      <span>Báo cáo</span>
    </a>
  );
  const identity = (
    <div className={s.person}>
      <AvatarImage
        src={account?.avatarUrl}
        className={s.avatar}
        fallback={owner[0].toUpperCase()}
      />
      <strong>{owner}</strong>
    </div>
  );
  const author = (p: Post, groupEntry?: Entry) => {
    const own = !!actor && actor === p.author_id;
    const name = own ? owner : p.author;
    const tags = (p.author_tags || []).filter((t) =>
      Object.hasOwn(authorTagLabel, t),
    );
    return (
      <div className={s.person}>
        <AvatarImage
          src={own ? account?.avatarUrl : p.avatarUrl}
          className={s.avatar}
          fallback={name[0]?.toUpperCase()}
        />
        <div className={s.authorMeta}>
          <div className={s.authorRow}>
            <a className={s.authorName} href={link("profile", { id: p.author_id })}>
              {name}
            </a>
            {tags.map((kind) => (
              <span
                key={kind}
                className={s.verifyTag}
                data-kind={kind}
                title={
                  kind === "pwd"
                    ? "Đã xác minh Người khuyết tật"
                    : "Đã xác minh Trung tâm hỗ trợ NKT"
                }
              >
                <ShieldCheck size={13} aria-hidden="true" />
                {authorTagLabel[kind]}
              </span>
            ))}
          </div>
          <div className={s.authorSub}>
            {groupEntry && (
              <>
                <a
                  className={s.groupChipLink}
                  href={link("group", { id: groupEntry.id })}
                >
                  <Users size={13} aria-hidden="true" />
                  {groupEntry.title}
                </a>
                <span aria-hidden="true">·</span>
              </>
            )}
            <time dateTime={p.created_at}>{date(p.created_at)}</time>
          </div>
        </div>
        {report(p)}
      </div>
    );
  };
  function card(p: Post) {
    const url = postLink(p.id);
    const groupEntry = p.group_id
      ? groups.find((g) => g.id === p.group_id)
      : undefined;
    const topicTitle =
      topics.find((t) => t.id === p.topic_id)?.title || "Thảo luận";
    return (
      <article className={`${s.box} ${s.postCard}`} key={p.id}>
        {author(p, groupEntry)}
        <div className={s.postBadges}>
          <span className={s.topicTag} data-topic={topicTone(topicTitle)}>
            {topicTitle}
          </span>
        </div>
        <h2 className={s.postTitle}>
          <a href={url}>{p.title}</a>
        </h2>
        <Body
          text={p.body}
          truncate={view !== "post" ? 420 : undefined}
          readMoreHref={view !== "post" ? url : undefined}
          courses={courses}
          lives={data?.lives}
        />
        <div className={s.tools}>
          <button
            type="button"
            disabled={busy}
            aria-pressed={p.liked}
            onClick={() =>
              send(
                "/posts/" + p.id + "/react",
                { kind: "like", on: !p.liked },
                p.liked ? "Đã bỏ thích." : "Đã thích bài viết.",
              )
            }
          >
            <Heart fill={p.liked ? "currentColor" : "none"} aria-hidden="true" />
            <span>Thích</span>
            <span className={s.toolCount}>{p.likes}</span>
          </button>
          <a href={url}>
            <MessageCircle aria-hidden="true" />
            <span>Bình luận</span>
            <span className={s.toolCount}>{p.comments}</span>
          </a>
          <button
            type="button"
            disabled={busy}
            aria-pressed={p.saved}
            onClick={() =>
              send(
                "/posts/" + p.id + "/react",
                { kind: "save", on: !p.saved },
                p.saved ? "Đã bỏ lưu." : "Đã lưu bài viết.",
              )
            }
          >
            <Bookmark fill={p.saved ? "currentColor" : "none"} aria-hidden="true" />
            <span>{p.saved ? "Đã lưu" : "Lưu bài"}</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              const v = new URL(url, location.origin).href;
              try {
                await navigator.clipboard.writeText(v);
                tell("Đã sao chép liên kết.");
              } catch {
                showCopy(v);
              }
            }}
          >
            <Share2 aria-hidden="true" />
            <span>Chia sẻ</span>
          </button>
        </div>
        {copy.endsWith(url) && (
          <input
            aria-label="Liên kết bài viết"
            readOnly
            value={copy}
            onFocus={(e) => e.target.select()}
          />
        )}
      </article>
    );
  }
  const storyCard = (story: Story) => (
    <a
      key={story.id}
      className={s.story}
      href={
        "/community?story=" +
        story.id +
        (view === "stories" && tab === "saved" ? "&tab=saved" : "")
      }
    >
      <img src={story.image} alt="" />
      <div>
        <small>{story.category} · Câu chuyện enab</small>
        <h2>{story.title}</h2>
        <p>{story.summary}</p>
        <strong>
          Đọc câu chuyện <ArrowRight size={16} />
        </strong>
      </div>
    </a>
  );
  const openGroup = (g: Entry) => (
    <article className={s.box} key={g.id}>
      <div className={s.person}>
        <AvatarImage
          src={groupAvatar(g)}
          className={s.avatar}
          fallback={groupInitials(g.title)}
        />
        <div>
          <h2>
            <a href={link("group", { id: g.id })}>{g.title}</a>
          </h2>
          {typeof g.member_count === "number" && (
            <small>{g.member_count} thành viên</small>
          )}
        </div>
        {report(g)}
      </div>
      <p className={s.body}>{g.body}</p>
      <div className={s.actions}>
        <button
          className={s.secondary}
          disabled={busy || (!!actor && !mine)}
          onClick={() =>
            send(
              "/groups/" + g.id + "/membership",
              { action: joined(g.id) ? "leave" : "join" },
              joined(g.id) ? "Đã rời nhóm." : "Đã tham gia nhóm.",
            )
          }
        >
          {joined(g.id) ? "Rời nhóm" : "Tham gia nhóm"}
        </button>
        {joined(g.id) && (
          <a className={s.primary} href={link("compose", { group: g.id })}>
            Đăng bài trong nhóm
          </a>
        )}
      </div>
    </article>
  );
  const mentor = (m: Entry) => (
    <section key={m.id} className={s.box}>
      <div className={s.person}>
        <span className={s.avatar}>{m.title[0]}</span>
        <h2>
          <a href={link("mentor", { id: m.id })}>{m.title}</a>
        </h2>
      </div>
      <p className={s.body}>{m.body}</p>
      <a className={s.secondary} href={link("request", { id: m.id })}>
        Yêu cầu hỗ trợ
      </a>
    </section>
  );
  const resource = (p: Entry) => {
    const visual = partnerVisual(p);
    const requested = partnerRequested(p.id);
    return (
      <article key={p.id} className={s.partnerCard}>
        <div className={s.partnerCoverWrap}>
          <img
            className={s.partnerCover}
            src={p.avatarUrl || visual.image}
            alt={p.title}
            loading="lazy"
          />
        </div>
        <div className={s.partnerBody}>
          <span className={s.partnerBadge}>{visual.category}</span>
          <h2 className={s.partnerName}>{p.title}</h2>
          <p className={s.partnerDesc}>{p.body}</p>
          <div className={s.partnerFooter}>
            {requested ? (
              <>
                <button
                  type="button"
                  className={s.partnerSentBtn}
                  disabled
                  aria-disabled="true"
                >
                  <Check size={16} aria-hidden="true" />
                  Đã gửi yêu cầu
                </button>
                <a className={s.partnerTrackLink} href={link("requests")}>
                  Theo dõi tại Yêu cầu hỗ trợ →
                </a>
              </>
            ) : (
              <button
                type="button"
                className={s.partnerBtn}
                onClick={() => {
                  fail("");
                  setConnectPartner(p);
                }}
              >
                Yêu cầu kết nối
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };
  const pageUrl = (n: number) => {
    const p = new URLSearchParams(params);
    p.set("page", String(n));
    return "/community?" + p;
  };
  const pages = (
    <div className={s.actions}>
      {page > 1 && (
        <a className={s.secondary} href={pageUrl(page - 1)}>
          Trang trước
        </a>
      )}
      {data?.more && (
        <a className={s.secondary} href={pageUrl(page + 1)}>
          Trang sau
        </a>
      )}
    </div>
  );
  const matches = (x: Entry) =>
    normalize(x.title + " " + x.body).includes(normalize(q));
  const compose = (
    <div className={s.composer}>
      <AvatarImage
        className={s.avatar}
        src={account?.avatarUrl}
        fallback={actor ? owner[0].toUpperCase() : <Users size={19} />}
      />
      <a href={link("compose")}>
        {actor && <strong>{owner}</strong>}Bạn muốn chia sẻ điều gì?
      </a>
      <a className={s.primary} href={link("compose")}>
        <PenLine size={16} />
        Đăng bài
      </a>
    </div>
  );
  const feedTabs = (
    <nav className={s.tabs} aria-label="Sắp xếp bảng tin">
      {tabs.map(([key, name]) => (
        <a
          key={key}
          href={link("board", { tab: key })}
          aria-current={tab === key ? "page" : undefined}
        >
          {name}
        </a>
      ))}
    </nav>
  );
  const savedStories = (
    <a className={s.secondary} href={link("stories", { tab: "saved" })}>
      Câu chuyện đã lưu trên thiết bị này <ChevronRight size={16} />
    </a>
  );
  function content() {
    if (view === "stories") {
      if (storyId) {
        if (!story) return unavailable;
        const marked = saved.includes(story.id);
        return (
          <>
            <a
              className={s.secondary}
              href={link("stories", tab === "saved" ? { tab: "saved" } : {})}
            >
              <ArrowLeft size={17} />
              {tab === "saved" ? "Câu chuyện đã lưu" : "Tất cả câu chuyện"}
            </a>
            <article className={s.box}>
              <img className={s.cover} src={story.image} alt={story.category} />
              <small>{story.category} · Câu chuyện enab</small>
              <strong>{story.summary}</strong>
              <p className={s.body}>{story.body}</p>
              <button
                className={s.secondary}
                aria-pressed={marked}
                onClick={() =>
                  setSaved((prev) =>
                    prev.includes(story.id)
                      ? prev.filter((id) => id !== story.id)
                      : [...prev, story.id],
                  )
                }
              >
                <Bookmark size={18} fill={marked ? "currentColor" : "none"} />
                {marked ? "Đã lưu trên thiết bị này" : "Lưu trên thiết bị này"}
              </button>
            </article>
          </>
        );
      }
      const local = tab === "saved";
      const visibleStories = local
        ? stories.filter((item) => saved.includes(item.id))
        : stories;
      return (
        <>
          <nav className={s.tabs} aria-label="Lọc câu chuyện">
            <a
              href={link("stories")}
              aria-current={!local ? "page" : undefined}
            >
              Tất cả
            </a>
            <a
              href={link("stories", { tab: "saved" })}
              aria-current={local ? "page" : undefined}
            >
              Trên thiết bị này ({saved.length})
            </a>
          </nav>
          {visibleStories.length
            ? visibleStories.map(storyCard)
            : empty("Bạn chưa lưu câu chuyện nào.")}
        </>
      );
    }
    if (view === "board")
      return (
        <>
          {compose}
          {feedTabs}
          {tab === "following" && !actor ? (
            signin
          ) : !data ? (
            !error && loading
          ) : posts.length ? (
            posts.map(card)
          ) : tab === "following" ? (
            <div className={s.box}>
              <p>Chưa có bài mới từ các nhóm của bạn.</p>
              <a href={link("groups")}>Khám phá nhóm hỗ trợ →</a>
            </div>
          ) : page === 1 ? (
            <>{stories.map(storyCard)}</>
          ) : (
            empty("Chưa có bài viết ở trang này.")
          )}
          {pages}
        </>
      );
    if (view === "events")
      return (
        <>
          <a className={s.secondary} href="/academy?view=schedule">
            Lịch học của tôi
          </a>
          {eventError ? (
            <a href="/academy?view=events">Xem lịch trên Academy</a>
          ) : !events ? (
            loading
          ) : !events.length ? (
            empty("Chưa có workshop sắp tới.")
          ) : (
            upcomingEvents.map((w) => (
              <article key={w.id} className={s.box}>
                <span className={s.tag}>
                  {formatWorkshopDateTime(w.data.startsAt) ||
                    date(w.data.startsAt)}
                </span>
                <h2>
                  <a href={"/academy?view=event&workshop=" + w.id}>
                    {w.title}
                  </a>
                </h2>
                <p>{w.data.description}</p>
                <p>
                  {w.data.location} · {w.data.capacity} chỗ
                </p>
                <a
                  className={s.primary}
                  href={"/academy?view=event&workshop=" + w.id}
                >
                  Đăng ký buổi học
                </a>
              </article>
            ))
          )}
        </>
      );
    if (!data) return !error && loading;
    if (view === "groups")
      return (
        <>
          <div className={s.actions}>
            <a
              className={s.secondary}
              href={link("groups", tab === "mine" ? {} : { tab: "mine" })}
            >
              {tab === "mine" ? "Tất cả nhóm" : "Nhóm đã tham gia"}
            </a>
            <a className={s.primary} href={link("compose", { tab: "group" })}>
              Đề xuất nhóm
            </a>
          </div>
          {tab === "mine" && !actor
            ? signin
            : groups.filter((g) => tab !== "mine" || joined(g.id)).length
              ? groups
                  .filter((g) => tab !== "mine" || joined(g.id))
                  .map(openGroup)
              : empty("Chưa có nhóm phù hợp. Bạn có thể đề xuất một nhóm mới.")}
        </>
      );
    if (view === "group")
      return item?.kind === "group" ? (
        <>
          {openGroup(item)}
          {posts.length
            ? posts.map(card)
            : empty("Chưa có bài viết trong nhóm.")}
          {pages}
        </>
      ) : (
        unavailable
      );
    if (view === "profile")
      return (
        <>
          {posts[0] && (
            <h2>{actor === posts[0].author_id ? owner : posts[0].author}</h2>
          )}
          {posts.length
            ? posts.map(card)
            : empty("Chưa có bài đăng công khai.")}
          {pages}
        </>
      );
    if (view === "search") {
      const results = [
        ...(["all", "post"].includes(tab) ? posts.map(card) : []),
        ...directory
          .filter(
            (x) =>
              matches(x) &&
              (tab === "all" || tab === x.kind) &&
              x.kind !== "topic",
          )
          .map((x) =>
            x.kind === "mentor"
              ? mentor(x)
              : x.kind === "group"
                ? openGroup(x)
                : resource(x),
          ),
        ...(["all", "post"].includes(tab)
          ? stories
              .filter((x) =>
                normalize(x.title + " " + x.summary).includes(normalize(q)),
              )
              .map(storyCard)
          : []),
      ];
      return (
        <>
          <nav className={s.tabs}>
            {["all", "post", "group", "mentor", "partner"].map((t) => (
              <a
                key={t}
                href={link("search", { tab: t, q })}
                aria-current={tab === t ? "page" : undefined}
              >
                {kinds[t] || "Tất cả"}
              </a>
            ))}
          </nav>
          {results.length
            ? results
            : empty("Không có kết quả. Thử từ khóa khác.")}
          {["all", "post"].includes(tab) && pages}
        </>
      );
    }
    if (view === "post") {
      const p = posts[0];
      return !p || !id ? (
        unavailable
      ) : (
        <>
          {card(p)}
          <section className={s.box}>
            <h2>Bình luận ({p.comments})</h2>
            {data.comments.map((c) => (
              <article className={s.comment} key={c.id}>
                {author(c)}
                <p className={s.body}>{c.body}</p>
              </article>
            ))}
            {!actor ? (
              signin
            ) : p.group_id && !joined(p.group_id) ? (
              <a href={link("group", { id: p.group_id })}>
                Tham gia nhóm để bình luận
              </a>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  if (
                    await send(
                      "/records",
                      payload(
                        "comment",
                        "Bình luận",
                        field(new FormData(f), "body"),
                        id,
                        p.group_id,
                      ),
                      "Đã gửi bình luận chờ duyệt.",
                    )
                  )
                    f.reset();
                }}
              >
                <label>
                  {identity}
                  Bình luận của bạn
                  <textarea name="body" required maxLength={5000} />
                </label>
                <button disabled={busy} className={s.primary}>
                  Gửi bình luận
                </button>
              </form>
            )}
          </section>
        </>
      );
    }
    if (view === "mentors")
      return (
        <>
          <a className={s.primary} href={link("request")}>
            Nhờ enab phân công Mentor
          </a>
          <form className={s.search}>
            <input type="hidden" name="view" value="mentors" />
            <input
              name="q"
              defaultValue={q}
              aria-label="Chuyên môn"
              placeholder="Lọc theo chuyên môn"
            />
            <button>Lọc</button>
          </form>
          {mentors.some(matches)
            ? mentors.filter(matches).map(mentor)
            : empty(
                "Chưa có Mentor phù hợp. Bạn vẫn có thể gửi yêu cầu để enab phân công.",
              )}
        </>
      );
    if (view === "mentor")
      return item?.kind === "mentor" ? mentor(item) : unavailable;
    if (view === "partners")
      return (
        <>
          {partners.length > 0 ? (
            <div className={s.partnerGrid}>{partners.map(resource)}</div>
          ) : (
            empty(
              "Chưa có đối tác đã xác minh nào được công bố. Bạn có thể khám phá thêm các nguồn lực bên dưới.",
            )
          )}
          <section
            className={s.extraResources}
            aria-labelledby="community-extra-resources"
          >
            <h2 id="community-extra-resources">Nguồn lực hỗ trợ</h2>
            <div className={s.extraResourceGrid}>
              <a className={s.extraResourceLink} href="/academy?view=catalog">
                <span>
                  <BookOpen size={18} aria-hidden="true" />
                  Thư viện khóa học Academy
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </a>
              <a className={s.extraResourceLink} href={link("mentors")}>
                <span>
                  <Handshake size={18} aria-hidden="true" />
                  Hỗ trợ từ Mentor
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </a>
              <a className={s.extraResourceLink} href="/help">
                <span>
                  <LifeBuoy size={18} aria-hidden="true" />
                  Trung tâm trợ giúp
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </a>
            </div>
          </section>
        </>
      );
    if (view === "live")
      return (
        <>
          <section className={s.box}>
            <h2>Lịch livestream</h2>
            <p>
              Chỉ nhận đề xuất lịch từ Host có tag còn hiệu lực. Chưa mở phát
              trực tiếp, Donate hay đấu giá.
            </p>
            {actor ? (
              <a className={s.primary} href={link("schedule")}>
                Đề xuất lịch
              </a>
            ) : (
              <a href={login}>Đăng nhập để kiểm tra quyền Host</a>
            )}
          </section>
          <nav className={s.tabs}>
            {[
              ["all", "Tất cả"],
              ["approved", "Sắp tới"],
              ["ended", "Đã kết thúc"],
              ["mine", "Của tôi"],
            ].map(([key, t]) => (
              <a
                key={key}
                aria-current={tab === key ? "page" : undefined}
                href={link("live", { tab: key })}
              >
                {t}
              </a>
            ))}
          </nav>
          {tab === "mine" && !actor
            ? signin
            : (tab === "mine"
                ? mine?.lives || []
                : data.lives.filter((l) => tab === "all" || l.status === tab)
              ).map((l) => (
                <section key={l.id} className={s.box}>
                  <h2>{l.title}</h2>
                  <strong>
                    {status[l.status]} · {date(l.starts_at)} – {date(l.ends_at)}
                  </strong>
                  <p>{l.description || l.reason}</p>
                </section>
              ))}
          {!(tab === "mine"
            ? mine?.lives.length
            : data.lives.some((l) => tab === "all" || l.status === tab)) &&
            empty("Chưa có phiên phù hợp.")}
        </>
      );
    if (view === "saved" && !actor)
      return (
        <>
          {signin}
          {savedStories}
        </>
      );
    if (!actor) return signin;
    if (!mine) return !error && loading;
    const props = { mine, send, busy };
    if (view === "schedule") return <Schedule {...props} />;
    if (view === "saved")
      return (
        <>
          {savedStories}
          {posts.length ? posts.map(card) : empty("Bạn chưa lưu bài viết nào.")}
          {pages}
        </>
      );
    if (view === "compose") {
      const kind =
        tab === "group" ||
        (mine.manage && ["topic", "partner", "mentor"].includes(tab))
          ? tab
          : "post";
      return (
        <>
          {identity}
          <Composer
            {...props}
            kind={kind}
            group={group}
            groups={groups}
            topics={topics}
            courses={courses}
            lives={data.lives}
          />
        </>
      );
    }
    if (view === "request")
      return id && item?.kind !== "mentor" ? (
        unavailable
      ) : (
        <Support mentor={item} busy={busy} />
      );
    if (view === "verify") return <Verification {...props} />;
    if (view === "review")
      return mine.manage ? (
        queue ? (
          <Review queue={queue} send={send} busy={busy} />
        ) : (
          !error && loading
        )
      ) : (
        empty("Tài khoản không có quyền kiểm duyệt.")
      );
    if (view === "report" || view === "appeal")
      return (
        <form
          className={s.box}
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            void send(
              "/records",
              payload(view, field(d, "title"), field(d, "body"), id),
              "Đã gửi.",
              link("activity"),
            );
          }}
        >
          <label>
            Lý do
            <input required name="title" maxLength={200} />
          </label>
          <label>
            Mô tả cụ thể
            <textarea name="body" required maxLength={4000} />
          </label>
          <button className={s.primary} disabled={busy}>
            Gửi xem xét
          </button>
        </form>
      );
    if (view === "activity" || view === "requests") {
      const records = mine.records.filter((r) =>
        view === "requests"
          ? r.kind === "mentor_request"
          : tab === "all" || r.kind === tab,
      );
      return (
        <>
          {view === "activity" ? (
            <>
              <nav className={s.tabs}>
                {["all", "post", "comment", "report", "group"].map((k) => (
                  <a
                    href={link("activity", { tab: k })}
                    key={k}
                    aria-current={tab === k ? "page" : undefined}
                  >
                    {kinds[k] || "Tất cả"}
                  </a>
                ))}
              </nav>
              {mine.sanctions.map((x) => (
                <div key={x.id} className={s.box}>
                  <p>
                    {x.reason} · đến {date(x.expires_at)}
                  </p>
                  <a href={link("appeal", { id: x.id })}>Kháng nghị</a>
                </div>
              ))}
            </>
          ) : (
            <a className={s.primary} href={link("request")}>
              Gửi yêu cầu mới
            </a>
          )}
          {!records.length && empty("Chưa có hoạt động phù hợp.")}
          {records.map((r) => {
            const target = r.parent_id
              ? directory.find((x) => x.id === r.parent_id)
              : undefined;
            const kindLabel =
              r.kind === "mentor_request" && target?.kind === "partner"
                ? "Kết nối đối tác"
                : kinds[r.kind];
            return (
              <article className={s.box} key={r.id}>
                {["post", "comment"].includes(r.kind) && identity}
                <small>
                  {kindLabel}
                  {target ? ` · ${target.title}` : ""} · {date(r.created_at)}
                </small>
                <span className={s.tag}>{status[r.status]}</span>
                <h2>{r.title}</h2>
                <Body text={r.body} />
                {r.reason && <p>Phản hồi · {r.reason}</p>}
                {r.status === "published" &&
                  ["post", "comment", "group"].includes(r.kind) && (
                    <a
                      href={
                        r.kind === "group"
                          ? link("group", { id: r.id })
                          : postLink(r.kind === "comment" ? r.parent_id! : r.id)
                      }
                    >
                      Xem nội dung →
                    </a>
                  )}
              </article>
            );
          })}
        </>
      );
    }
    return unavailable;
  }
  const title =
    (
      {
        stories: story?.title || "Câu chuyện",
        board: "Cộng đồng enab",
        post: "Thảo luận",
        search: "Tìm kiếm Community",
        compose: "Chia sẻ với cộng đồng",
        report: "Báo cáo vi phạm",
        group: "Nhóm hỗ trợ",
        profile: "Bài viết của thành viên",
        request: "Kết nối Mentor",
        mentor: "Hồ sơ Mentor",
        partners: "Danh bạ đối tác và nguồn lực",
        schedule: "Lên lịch livestream",
        appeal: "Kháng nghị",
      } as Record<string, string>
    )[view] ||
    nav.find((n) => n[0] === view)?.[1] ||
    "Community";
  const isPartners = view === "partners";
  return (
    <section className={isPartners ? `${s.space} ${s.spaceWide}` : s.space}>
      {isPartners && (
        <header className={s.partnersHeader}>
          <nav className={s.breadcrumb} aria-label="Đường dẫn điều hướng">
            <a href="/community">Community</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Danh bạ đối tác</span>
          </nav>
          <h1>{title}</h1>
          <p>Khám phá nguồn lực hỗ trợ hòa nhập và phát triển kỹ năng.</p>
        </header>
      )}
      <aside className={s.left}>
        <strong>Community</strong>
        <nav ref={menu} aria-label="Điều hướng Community">
          {nav
            .filter(([v]) => v !== "review" || mine?.manage)
            .map(([v, t, Icon]) => (
              <a
                href={link(v)}
                aria-current={view === v ? "page" : undefined}
                key={v}
              >
                <Icon size={18} />
                {t}
              </a>
            ))}
        </nav>
      </aside>
      <div className={s.stack}>
        {!isPartners && (
          <header>
            <h1>{title}</h1>
            {view === "stories" && !storyId && (
              <p>
                Khám phá câu chuyện của những người làm nghề trong cộng đồng
                enab.
              </p>
            )}
            {view === "board" && <p>Kết nối, chia sẻ và cùng phát triển.</p>}
          </header>
        )}
        {error && (
          <p className={s.warning} role="alert">
            {error}{" "}
            <button onClick={() => refresh((v) => v + 1)}>Thử lại</button>
          </p>
        )}
        {notice && (
          <p className={s.notice} role="status">
            {notice}
            {isPartners && (
              <>
                {" "}
                <a href={link("requests")}>Xem tại Yêu cầu hỗ trợ →</a>
              </>
            )}
          </p>
        )}
        {content()}
      </div>
      {!isPartners && <aside className={s.rail}>
        <section className={s.box} aria-labelledby="community-featured-groups">
          <div className={s.heading}>
            <Users size={20} aria-hidden="true" />
            <h2 id="community-featured-groups">Nhóm nổi bật</h2>
          </div>
          {groups.length > 0 ? (
            <ul className={s.groupList}>
              {groups.slice(0, 3).map((g) => {
                const isMember = !!joined(g.id);
                const members =
                  typeof g.member_count === "number" ? g.member_count : 0;
                return (
                  <li key={g.id} className={s.groupItem}>
                    <a
                      className={s.groupAvatarLink}
                      href={link("group", { id: g.id })}
                      aria-hidden="true"
                      tabIndex={-1}
                    >
                      <AvatarImage
                        src={groupAvatar(g)}
                        className={s.groupAvatar}
                        fallback={groupInitials(g.title)}
                      />
                    </a>
                    <div className={s.groupInfo}>
                      <a
                        className={s.groupTitle}
                        href={link("group", { id: g.id })}
                      >
                        {g.title}
                      </a>
                      <div className={s.groupBottom}>
                        <small>{members} thành viên</small>
                        {isMember ? (
                          <span
                            className={s.joinedBadge}
                            aria-label={`Đã tham gia nhóm ${g.title}`}
                          >
                            <Check size={13} aria-hidden="true" />
                            Đã tham gia
                          </span>
                        ) : (
                          <button
                            type="button"
                            className={s.joinBtn}
                            disabled={busy || (!!actor && !mine)}
                            aria-label={`Tham gia nhóm ${g.title}`}
                            onClick={() =>
                              send(
                                "/groups/" + g.id + "/membership",
                                { action: "join" },
                                `Đã tham gia nhóm "${g.title}".`,
                              )
                            }
                          >
                            Tham gia
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>Đề xuất một nhóm để kết nối những người cùng quan tâm.</p>
          )}
          <a className={s.jump} href={link("groups")}>
            Khám phá nhóm
            <ChevronRight size={16} aria-hidden="true" />
          </a>
        </section>
        <section className={s.promo} aria-labelledby="community-mentor-resources">
          <span className={s.promoEyebrow}>Mentor & nguồn lực</span>
          <div className={s.promoHead}>
            <Handshake size={24} aria-hidden="true" />
            <h2 id="community-mentor-resources">Bạn cần người hướng dẫn?</h2>
          </div>
          <p>Chia sẻ câu hỏi để enab kết nối bạn với Mentor phù hợp.</p>
          <a className={s.promoCta} href={link("mentors")}>
            Tìm Mentor <ArrowRight size={16} aria-hidden="true" />
          </a>
          <a className={s.promoLink} href={link("partners")}>
            Danh bạ đối tác <ChevronRight size={16} aria-hidden="true" />
          </a>
        </section>
        <section className={s.box} aria-labelledby="community-upcoming-events">
          <div className={s.heading}>
            <CalendarDays size={19} aria-hidden="true" />
            <h2 id="community-upcoming-events">Sự kiện sắp tới</h2>
          </div>
          {upcomingEvents.length > 0 ? (
            <div className={s.eventList}>
              {upcomingEvents.slice(0, 2).map((w) => {
                const detailUrl = "/academy?view=event&workshop=" + w.id;
                const cover =
                  safeCoverImage(w.data.coverImage) ?? "/business/workshop.jpg";
                const schedule =
                  formatWorkshopDateTime(w.data.startsAt) ||
                  date(w.data.startsAt);
                return (
                  <article key={w.id} className={s.eventCard}>
                    <a className={s.eventCoverLink} href={detailUrl}>
                      <img
                        className={s.eventCover}
                        src={cover}
                        alt={w.title}
                        loading="lazy"
                      />
                    </a>
                    <div className={s.eventBody}>
                      <small className={s.eventTime}>
                        <Clock size={13} aria-hidden="true" />
                        <span>{schedule}</span>
                      </small>
                      <h3 className={s.eventTitle}>
                        <a href={detailUrl}>{w.title}</a>
                      </h3>
                      <a className={s.eventCta} href={detailUrl}>
                        Đăng ký buổi học
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : events !== undefined || eventError ? (
            <p>Chưa có sự kiện sắp diễn ra.</p>
          ) : null}
          <a className={s.jump} href="/academy?view=events">
            Lịch Academy <ChevronRight size={16} aria-hidden="true" />
          </a>
        </section>
        {!!courses.length && (
          <section className={s.box}>
            <h2>Học cùng Academy</h2>
            {courses.slice(0, 3).map((c) => (
              <a key={c.id} href={"/academy?view=course&course=" + c.id}>
                {c.title}
              </a>
            ))}
          </section>
        )}
      </aside>}
      {connectPartner && (
        <div
          className={s.modalBackdrop}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConnectPartner(null);
          }}
        >
          <div
            className={s.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="partner-connect-title"
          >
            <div className={s.modalHead}>
              <div>
                <span className={s.partnerBadge}>
                  {partnerVisual(connectPartner).category}
                </span>
                <h2 id="partner-connect-title">
                  {actor
                    ? `Yêu cầu kết nối · ${connectPartner.title}`
                    : "Đăng nhập để yêu cầu kết nối"}
                </h2>
              </div>
              <button
                type="button"
                className={s.modalClose}
                aria-label="Đóng hộp thoại"
                onClick={() => setConnectPartner(null)}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            {!actor ? (
              <div className={s.modalBody}>
                <p>
                  Vui lòng đăng nhập tài khoản enab trước khi gửi yêu cầu kết
                  nối với <strong>{connectPartner.title}</strong>. Bạn có thể
                  theo dõi phản hồi tại mục Yêu cầu hỗ trợ.
                </p>
                <div className={s.modalActions}>
                  <button
                    type="button"
                    className={s.secondary}
                    onClick={() => setConnectPartner(null)}
                  >
                    Đóng
                  </button>
                  <a className={s.primary} href={login}>
                    Đăng nhập ngay
                  </a>
                </div>
              </div>
            ) : partnerRequested(connectPartner.id) ? (
              <div className={s.modalBody}>
                <p>
                  Bạn đã gửi yêu cầu kết nối tới{" "}
                  <strong>{connectPartner.title}</strong> và yêu cầu đang được
                  xử lý.
                </p>
                <div className={s.modalActions}>
                  <button
                    type="button"
                    className={s.secondary}
                    onClick={() => setConnectPartner(null)}
                  >
                    Đóng
                  </button>
                  <a className={s.primary} href={link("requests")}>
                    Theo dõi tại Yêu cầu hỗ trợ
                  </a>
                </div>
              </div>
            ) : (
              <form
                className={s.modalForm}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  const d = new FormData(f);
                  const ok = await send(
                    "/records",
                    payload(
                      "mentor_request",
                      field(d, "title"),
                      field(d, "body"),
                      connectPartner.id,
                    ),
                    `Đã gửi yêu cầu kết nối tới "${connectPartner.title}".`,
                  );
                  if (ok) {
                    setSentPartnerIds((prev) =>
                      prev.includes(connectPartner.id)
                        ? prev
                        : [...prev, connectPartner.id],
                    );
                    setConnectPartner(null);
                  }
                }}
              >
                <p className={s.modalIntro}>{connectPartner.body}</p>
                <label>
                  Nhu cầu hỗ trợ
                  <input
                    name="title"
                    required
                    maxLength={200}
                    placeholder="Ví dụ: Kết nối đào tạo kỹ năng bán hàng và đóng gói"
                  />
                </label>
                <label>
                  Nội dung chi tiết
                  <textarea
                    name="body"
                    required
                    minLength={10}
                    maxLength={4000}
                    rows={5}
                    placeholder="Chia sẻ ngắn gọn về nhu cầu hỗ trợ, tình trạng hiện tại và cách liên hệ phù hợp..."
                  />
                </label>
                {error && (
                  <p className={s.warning} role="alert">
                    {error}
                  </p>
                )}
                <div className={s.modalActions}>
                  <button
                    type="button"
                    className={s.secondary}
                    disabled={busy}
                    onClick={() => setConnectPartner(null)}
                  >
                    Hủy
                  </button>
                  <button type="submit" className={s.primary} disabled={busy}>
                    {busy ? "Đang gửi…" : "Gửi yêu cầu kết nối"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
