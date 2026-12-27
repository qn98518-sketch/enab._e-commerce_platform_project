"use client";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  ExternalLink,
  GraduationCap,
  Info,
  Laptop,
  LifeBuoy,
  Megaphone,
  PackageCheck,
  ShoppingCart,
  Users,
} from "lucide-react";
import { useLanguage, useTranslation } from "@/features/language/LanguageProvider";
import {
  currentAccount,
  sessionChanged,
  syncAccount,
} from "@/lib/auth/session";
import {
  academyMedia,
  academyPendingTranscriptNotice,
} from "@enab/shared/academy";
import {
  academyPublic,
  academyRequest,
  formatDuration,
  formatWorkshopDateTime,
  levelLabel,
  progressOf,
  safeCoverImage,
  safeLink,
  workshopFormatLabel,
  type Course,
  type Detail,
  type Unit,
  type State,
  type Workshop,
  type Registration,
} from "./api";
import styles from "./academy.module.css";
type Go = (path: string) => void;
const href = (view: string, extra: Record<string, string> = {}) =>
  "/academy?" + new URLSearchParams({ view, ...extra });
function Link({
  to,
  go,
  children,
  className,
}: {
  to: string;
  go: Go;
  children: ReactNode;
  className?: string;
}) {
  return (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
          e.preventDefault();
          go(to);
        }
      }}
    >
      {children}
    </a>
  );
}
function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className={styles.empty}>
      <BookOpen size={32} />
      <div>
        <h2>{title}</h2>
        <p>
          {children ??
            "Học liệu đã xét duyệt sẽ xuất hiện tại đây khi được công bố."}
        </p>
      </div>
    </section>
  );
}
function useData<T>(
  load: (signal: AbortSignal) => Promise<T>,
  deps: unknown[],
) {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    setData(null);
    setError("");
    const t = setTimeout(() => {
      void load(ac.signal)
        .then((v) => {
          if (!ac.signal.aborted) setData(v);
        })
        .catch((e) => {
          if (!ac.signal.aborted)
            setError(e.message || "Chưa tải được dữ liệu.");
        })
        .finally(() => {
          if (!ac.signal.aborted) setLoading(false);
        });
    }, 180);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [...deps, retry]);
  return { data, error, loading, reload: () => setRetry((n) => n + 1) };
}
function FetchState({
  state,
}: {
  state: { loading: boolean; error: string; reload: () => void };
}) {
  return state.loading ? (
    <div className={styles.skeleton} role="status">
      <span />
      Đang tải học liệu…
    </div>
  ) : state.error ? (
    <div className={styles.error} role="alert">
      <p>{state.error}</p>
      <button onClick={state.reload}>Thử lại</button>
    </div>
  ) : null;
}
function useCommand() {
  const keys = useRef(new Map<string, string>());
  return async <T,>(
    path: string,
    body: Record<string, unknown> = {},
    method = "POST",
  ) => {
    const input = JSON.stringify({ path, body, method });
    let k = keys.current.get(input);
    if (!k) {
      k = crypto.randomUUID();
      keys.current.set(input, k);
    }
    return academyRequest<T>(path, {
      method,
      body: JSON.stringify({ ...body, requestKey: k }),
    });
  };
}
export default function Academy({
  replace,
  go,
  params,
}: {
  go: Go;
  replace: Go;
  params: URLSearchParams;
}) {
  const [identity, setIdentity] = useState<string | null | undefined>(
      () => currentAccount()?.id,
    ),
    [authError, setAuthError] = useState("");
  useEffect(() => {
    let live = true;
    const changed = () => {
      if (live) setIdentity(currentAccount()?.id ?? null);
    };
    window.addEventListener(sessionChanged, changed);
    void syncAccount()
      .then((a) => {
        if (live) setIdentity(a?.id ?? null);
      })
      .catch(() => {
        if (live) {
          setIdentity(null);
          setAuthError("Chưa kiểm tra được phiên đăng nhập.");
        }
      });
    return () => {
      live = false;
      window.removeEventListener(sessionChanged, changed);
    };
  }, []);
  const v = params.get("view") ?? "home";
  const course = params.get("course") ?? params.get("id");
  const login = () =>
    go("/account?view=signin&next=" + encodeURIComponent("/academy?" + params));
  const privateView = [
    "my",
    "progress",
    "learn",
    "lesson",
    "schedule",
    "support",
  ].includes(v);
  return (
    <section className={styles.root} aria-label="Academy">
      {authError && (
        <p className={styles.error} role="alert">
          {authError}
        </p>
      )}
      {privateView && !identity ? (
        <section className={styles.empty}>
          <GraduationCap size={36} />
          <div>
            <h1>
              {identity === undefined
                ? "Đang kiểm tra phiên…"
                : "Đăng nhập để tiếp tục học"}
            </h1>
            <p>
              Khóa học, tiến độ và ghi chú được lưu riêng trong tài khoản enab
              của bạn.
            </p>
            {identity !== undefined && (
              <button className={styles.primary} onClick={login}>
                Đăng nhập
              </button>
            )}
          </div>
        </section>
      ) : (
        <AcademyContent
          replace={replace}
          key={(identity ?? "guest") + ":" + (course ?? "") + ":" + v}
          go={go}
          view={v}
          course={course}
          params={params}
          actor={identity ?? null}
          checking={identity === undefined}
          login={login}
        />
      )}
    </section>
  );
}
function AcademyContent({
  replace,
  go,
  view,
  course,
  params,
  actor,
  checking,
  login,
}: {
  go: Go;
  replace: Go;
  view: string;
  course: string | null;
  params: URLSearchParams;
  actor: string | null;
  checking: boolean;
  login: () => void;
}) {
  if (
    ["course", "learn", "lesson", "transcript", "practice"].includes(view) &&
    course
  )
    return (
      <CourseView
        id={course}
        go={go}
        actor={actor}
        checking={checking}
        login={login}
        learning={["learn", "lesson", "transcript", "practice"].includes(view)}
        unitId={params.get("unit") ?? params.get("lesson")}
      />
    );
  if (["my", "progress"].includes(view)) return <MyCourses go={go} />;
  if (view === "event" && params.get("workshop"))
    return (
      <WorkshopDetail
        id={params.get("workshop")!}
        go={go}
        actor={actor}
        login={login}
      />
    );
  if (["events", "sessions", "schedule"].includes(view))
    return (
      <Workshops
        go={go}
        actor={actor}
        login={login}
        scheduleOnly={view === "schedule"}
      />
    );
  if (view === "support") return <Support />;
  return (
    <Catalog
      go={go}
      replace={replace}
      actor={actor}
      home={view === "home"}
      params={params}
    />
  );
}
function defaultCourseCover(level?: string) {
  if (level === "beginner") return "/business/tailor.webp";
  if (level === "intermediate") return "/business/paper.webp";
  if (level === "advanced") return "/story3.jpg";
  return "/business/impact.webp";
}
function mergeEnrollment(catalog: Course[], enrolled: Course[]): Course[] {
  if (!enrolled.length) return catalog;
  const byId = new Map(enrolled.map((c) => [c.id, c]));
  return catalog.map((course) => {
    const mine = byId.get(course.id);
    if (!mine) return course;
    return {
      ...course,
      enrollmentId: mine.enrollmentId,
      resumeUnitId: mine.resumeUnitId,
      progress: mine.progress,
      completed: mine.completed,
      required: mine.required,
    };
  });
}
function recommendForYou(catalog: Course[], enrolled: Course[]): Course[] {
  const merged = mergeEnrollment(catalog, enrolled);
  if (!merged.length) return [];
  if (!enrolled.length) {
    return [...merged]
      .sort((a, b) => {
        const fa = a.featured ? 0 : 1;
        const fb = b.featured ? 0 : 1;
        if (fa !== fb) return fa - fb;
        const ra = a.featuredRank ?? 999;
        const rb = b.featuredRank ?? 999;
        return ra - rb;
      })
      .slice(0, 4);
  }
  const preferredCategories = new Set(
    enrolled
      .map((c) => c.data.category)
      .filter((cat) => cat && cat !== "Chưa phân loại"),
  );
  const completedLevels = new Set(
    enrolled
      .filter((c) => (c.progress ?? 0) >= 100)
      .map((c) => c.data.level),
  );
  const nextLevel = completedLevels.has("intermediate")
    ? "advanced"
    : completedLevels.has("beginner")
      ? "intermediate"
      : "beginner";

  const scoreOf = (c: Course) => {
    let score = 0;
    const isEnrolled = typeof c.progress === "number";
    const isCompleted = isEnrolled && (c.progress ?? 0) >= 100;
    if (isEnrolled && !isCompleted) score += 6;
    if (preferredCategories.has(c.data.category)) score += 4;
    if (c.data.level === nextLevel) score += 2;
    if (c.featured) score += 3;
    if (!isCompleted) score += 1;
    return score;
  };
  return [...merged]
    .sort((a, b) => {
      const diff = scoreOf(b) - scoreOf(a);
      if (diff !== 0) return diff;
      return (a.featuredRank ?? 999) - (b.featuredRank ?? 999);
    })
    .slice(0, 4);
}
function CourseCard({ course, go }: { course: Course; go: Go }) {
  const image =
    safeCoverImage(course.data.coverImage) ??
    defaultCourseCover(course.data.level);
  const enrolled = typeof course.progress === "number";
  const progress = enrolled
    ? Math.max(0, Math.min(100, Math.round(course.progress ?? 0)))
    : null;
  const completed = progress !== null && progress >= 100;
  const lessons = course.lessonCount ?? course.required ?? 0;
  const detailHref = href("course", { course: course.id });
  const learnParams: Record<string, string> = { course: course.id };
  if (!completed && course.resumeUnitId) learnParams.unit = course.resumeUnitId;
  const actionHref =
    enrolled && course.status === "published"
      ? href("learn", learnParams)
      : detailHref;
  const actionLabel = !enrolled
    ? "Xem khóa học"
    : completed
      ? "Xem lại khóa học"
      : "Tiếp tục học";

  return (
    <article className={styles.courseCard}>
      <Link to={detailHref} go={go} className={styles.cover}>
        <img src={image} alt={course.title} loading="lazy" />
      </Link>
      <div className={styles.cardCopy}>
        <div className={styles.cardBadges}>
          <span className={styles.pill}>
            {levelLabel[course.data.level] ?? "Khóa học"}
          </span>
          {course.isFree !== false && (
            <span className={styles.freePill}>Miễn phí</span>
          )}
          {completed && (
            <span className={styles.donePill}>
              <CheckCircle2 size={13} aria-hidden="true" />
              Đã hoàn thành
            </span>
          )}
        </div>
        <Link to={detailHref} go={go} className={styles.cardTitleLink}>
          <h3 className={styles.cardTitle} title={course.title}>
            {course.title}
          </h3>
        </Link>
        <p className={styles.cardInstructor}>
          {course.instructorName || "Hệ thống enab"}
        </p>
        <p className={styles.cardMeta}>
          {lessons} bài học · {formatDuration(course.totalDurationMinutes)}
        </p>
        {progress !== null && (
          <div className={styles.cardProgress}>
            <div
              className={styles.progressTrack}
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Đã hoàn thành ${progress}%`}
            >
              <div
                className={styles.progressFill}
                style={{ width: `${progress}%` }}
              />
            </div>
            <span
              className={
                completed ? styles.progressLabelDone : styles.progressLabel
              }
            >
              {completed ? "Đã hoàn thành 100%" : `Đã hoàn thành ${progress}%`}
            </span>
          </div>
        )}
        <button
          type="button"
          className={styles.cardAction}
          onClick={() => go(actionHref)}
        >
          {actionLabel}
        </button>
      </div>
    </article>
  );
}
const skills = [
  { name: "Thương mại điện tử", icon: ShoppingCart },
  { name: "Vận hành", icon: PackageCheck },
  { name: "Marketing", icon: Megaphone },
  { name: "Tài chính cơ bản", icon: Calculator },
  { name: "Kỹ năng số", icon: Laptop },
];

function SkillCards({
  go,
  counts,
  loading,
}: {
  go: Go;
  counts?: Record<string, number>;
  loading: boolean;
}) {
  const { language, t: ui } = useLanguage();
  return (
    <section className={styles.section} aria-labelledby="academy-skills">
      <h2 id="academy-skills">{ui("Khám phá theo kỹ năng")}</h2>
      <div className={styles.skills} aria-busy={loading}>
        {skills.map(({ name, icon: Icon }) => {
          const count = counts?.[name] ?? 0;
          const unit = language === "vi" ? "khóa học" : count === 1 ? "course" : "courses";
          return (
            <Link
              key={name}
              className={styles.skill}
              to={href("courses", { category: name })}
              go={go}
            >
              <span className={styles.skillIcon} aria-hidden="true">
                <Icon size={24} />
              </span>
              <h3>{ui(name)}</h3>
              <span className={styles.skillCount}>
                {counts ? count + " " + unit : loading ? "…" : ui("Chưa có dữ liệu")}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function Catalog({
  replace,
  go,
  actor,
  home,
  params,
}: {
  go: Go;
  replace: Go;
  actor: string | null;
  home: boolean;
  params: URLSearchParams;
}) {
  const ui = useTranslation();
  const q = params.get("q") ?? "";
  const category = params.get("category") ?? "";
  const level = params.get("level") ?? "";
  const sort = params.get("sort") ?? "newest";
  const requested = Number(params.get("page"));
  const page =
    !home && Number.isInteger(requested) && requested > 0 && requested <= 10000
      ? requested
      : 1;
  const qs = new URLSearchParams({
    q,
    category,
    level,
    sort,
    page: String(page),
  }).toString();
  const state = useData<{
    items: Course[];
    total: number;
    categories: string[];
    categoryCounts: Record<string, number>;
  }>((s) => academyPublic("/catalog?" + qs, s), [qs]);
  const mine = useData<{ items: Course[] }>(
    (s) =>
      actor
        ? academyRequest("/mine", { signal: s })
        : Promise.resolve({ items: [] }),
    [actor],
  );
  const workshops = useData<{ items: Workshop[] }>(
    (s) =>
      home ? academyPublic("/workshops", s) : Promise.resolve({ items: [] }),
    [home],
  );
  const mySchedule = useData<{ items: Registration[] }>(
    (s) =>
      home && actor
        ? academyRequest("/schedule", { signal: s })
        : Promise.resolve({ items: [] }),
    [home, actor],
  );
  const upcomingWorkshops = (workshops.data?.items ?? [])
    .filter(
      (w) =>
        w.data &&
        w.data.cancelled !== true &&
        Date.parse(w.data.startsAt) > Date.now(),
    )
    .sort((a, b) => Date.parse(a.data.startsAt) - Date.parse(b.data.startsAt))
    .slice(0, 3);
  function update(
    field: "category" | "level" | "sort" | "page",
    value: string,
  ) {
    const next = new URLSearchParams(params);
    next.set("view", "courses");
    next.delete("page");
    if (value) next.set(field, value);
    else next.delete(field);
    replace("/academy?" + next);
  }
  return (
    <>
      {home ? (
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <span className={styles.eyebrow}>ENAB. ACADEMY · LEARN</span>
            <h1>
              {ui("Học kỹ năng mới.")}
              <br />
              {ui("Mở rộng cơ hội.")}
            </h1>
            <p>
              {ui(
                "Phát triển kỹ năng số, bán hàng và kinh doanh cùng enab. Học theo nhịp độ của bạn, có hỗ trợ khi cần.",
              )}
            </p>
            <div className={styles.heroActions}>
              <Link className={styles.explore} to={href("courses")} go={go}>
                {ui("Khám phá khóa học")}
              </Link>
              <Link className={styles.myCourses} to={href("my")} go={go}>
                {ui("Khóa học của tôi")}
              </Link>
            </div>
          </div>
          <div className={styles.heroArt}>
            <img
              src="/business/impact.webp"
              alt={ui("Nhóm thợ đan giỏ tại xưởng")}
              fetchPriority="high"
            />
            <span>{ui("Ảnh minh họa")}</span>
          </div>
        </section>
      ) : (
        <header className={styles.heading}>
          <h1>Khám phá khóa học</h1>
          <p>Chọn nội dung phù hợp với kỹ năng và nhu cầu của bạn.</p>
        </header>
      )}
      {home && (
        <SkillCards go={go} counts={state.data?.categoryCounts} loading={state.loading} />
      )}
      {home &&
        actor &&
        !!mine.data?.items.some((c) => (c.progress ?? 0) < 100) && (
          <section className={styles.section}>
            <div className={styles.sectionTop}>
              <h2>Tiếp tục học</h2>
              <Link to={href("my")} go={go}>
                Xem tất cả <ArrowRight size={18} />
              </Link>
            </div>
            <div className={styles.grid}>
              {mine.data.items
                .filter(
                  (c) => c.status === "published" && (c.progress ?? 0) < 100,
                )
                .slice(0, 3)
                .map((c) => (
                  <CourseCard key={c.id} course={c} go={go} />
                ))}
            </div>
          </section>
        )}
      {!home && (
        <section className={styles.filters} aria-label="Bộ lọc khóa học">
          <label>
            {ui("Chủ đề")}
            <select
              value={category}
              onChange={(e) => update("category", e.target.value)}
            >
              <option value="">{ui("Tất cả chủ đề")}</option>
              {skills.map(({ name }) => (
                <option key={name} value={name}>{ui(name)}</option>
              ))}
              {state.data?.categories?.filter((c) => !skills.some(({ name }) => name === c))
                .map((c) => (
                  <option key={c} value={c}>{ui(c)}</option>
                ))}
            </select>
          </label>
          <label>
            Trình độ
            <select
              value={level}
              onChange={(e) => update("level", e.target.value)}
            >
              <option value="">Tất cả trình độ</option>
              {Object.entries(levelLabel).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sắp xếp
            <select
              value={sort}
              onChange={(e) => update("sort", e.target.value)}
            >
              <option value="newest">Mới cập nhật</option>
              <option value="title">Tên khóa học</option>
            </select>
          </label>
          <button onClick={() => replace(href("courses"))}>Xóa bộ lọc</button>
        </section>
      )}
      <section className={styles.section}>
        <div className={styles.sectionTop}>
          <h2>
            {home
              ? "Khóa học dành cho bạn"
              : q
                ? `Kết quả cho “${q}”`
                : "Danh sách khóa học"}
          </h2>
          {home ? (
            <Link to={href("courses")} go={go}>
              Tất cả khóa học
            </Link>
          ) : (
            <span aria-live="polite">
              {state.data ? state.data.total + " khóa học" : ""}
            </span>
          )}
        </div>
        <FetchState state={state} />
        {state.data &&
          (state.data.items.length ? (
            <div className={home ? styles.forYouGrid : styles.grid}>
              {(home
                ? recommendForYou(state.data.items, mine.data?.items ?? [])
                : mergeEnrollment(state.data.items, mine.data?.items ?? [])
              ).map((c) => (
                <CourseCard course={c} key={c.id} go={go} />
              ))}
            </div>
          ) : (
            <Empty
              title={
                q || category || level
                  ? "Không tìm thấy khóa học phù hợp"
                  : "Chưa có khóa học được công bố"
              }
            >
              {q || category || level
                ? "Thử từ khóa hoặc bộ lọc khác."
                : "Nội dung cần hoàn tất xét duyệt trước khi mở cho học viên."}
            </Empty>
          ))}
        {!home && !!state.data && state.data.total > 12 && (
          <nav className={styles.pagination} aria-label="Phân trang khóa học">
            <button
              disabled={page === 1 || state.loading}
              onClick={() => update("page", String(page - 1))}
            >
              Trang trước
            </button>
            <span>
              Trang {page}/{Math.ceil(state.data.total / 12)}
            </span>
            <button
              disabled={page * 12 >= state.data.total || state.loading}
              onClick={() => update("page", String(page + 1))}
            >
              Trang sau
            </button>
          </nav>
        )}
      </section>
      {home && (
        <section className={styles.section}>
          <div className={styles.sectionTop}>
            <h2>Buổi học và workshop sắp tới</h2>
            <Link to={href("schedule")} go={go}>
              Xem lịch <ArrowRight size={18} />
            </Link>
          </div>
          <FetchState state={workshops} />
          {workshops.data &&
            (upcomingWorkshops.length ? (
              <div className={styles.grid}>
                {upcomingWorkshops.map((w) => {
                  const reg = mySchedule.data?.items.find(
                    (r) =>
                      r.workshop_id === w.id &&
                      ["confirmed", "waitlisted", "attended"].includes(
                        r.status,
                      ),
                  );
                  return (
                    <WorkshopCard
                      key={w.id}
                      workshop={w}
                      registration={reg}
                      go={go}
                    />
                  );
                })}
              </div>
            ) : (
              <Empty title="Chưa có buổi học hoặc workshop sắp diễn ra" />
            ))}
        </section>
      )}
      {home ? (
        <div className={styles.supportGroup}>
          <section
            className={styles.supportBand}
            aria-labelledby="academy-support-heading"
          >
            <div className={styles.supportContent}>
              <LifeBuoy
                size={36}
                className={styles.supportIcon}
                aria-hidden="true"
              />
              <div className={styles.supportText}>
                <h2 id="academy-support-heading">{ui("Học có hỗ trợ")}</h2>
                <p>
                  {ui(
                    "Gửi câu hỏi, tìm mentor và theo dõi phản hồi trong cùng tài khoản enab.",
                  )}
                </p>
              </div>
            </div>
            <Link
              to="/community?view=mentors"
              go={go}
              className={styles.supportAction}
            >
              {ui("Tìm mentor")} <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </section>
          <div className={styles.supportInfo} role="note">
            <Info
              size={20}
              className={styles.supportInfoIcon}
              aria-hidden="true"
            />
            <p>
              {ui(
                "Học tập không phải điều kiện bắt buộc để mở gian hàng. Các khóa đang mở không thu phí trực tuyến.",
              )}
            </p>
          </div>
        </div>
      ) : (
        <p className={styles.muted}>
          Học tập không phải điều kiện bắt buộc để mở gian hàng. Các khóa đang mở
          không thu phí trực tuyến.
        </p>
      )}
    </>
  );
}
function MyCourses({ go }: { go: Go }) {
  const [tab, setTab] = useState("all");
  const state = useData<{ items: Course[] }>(
    (s) => academyRequest("/mine", { signal: s }),
    [],
  );
  const items =
    state.data?.items.filter(
      (c) =>
        tab === "all" ||
        (tab === "complete"
          ? (c.progress ?? 0) === 100
          : (c.progress ?? 0) < 100),
    ) ?? [];
  return (
    <>
      <header className={styles.heading}>
        <h1>Khóa học của tôi</h1>
        <p>
          Tiến độ được tính từ nội dung bắt buộc và kết quả bài thực hành trên
          máy chủ.
        </p>
      </header>
      <div
        className={styles.tabs}
        role="group"
        aria-label="Lọc khóa học cá nhân"
      >
        {[
          ["all", "Tất cả"],
          ["learning", "Đang học"],
          ["complete", "Đã hoàn thành"],
        ].map(([v, l]) => (
          <button key={v} aria-pressed={tab === v} onClick={() => setTab(v)}>
            {l}
          </button>
        ))}
      </div>
      <FetchState state={state} />
      {state.data &&
        (items.length ? (
          <div className={styles.grid}>
            {items.map((c) => (
              <CourseCard key={c.id} course={c} go={go} />
            ))}
          </div>
        ) : (
          <Empty title="Chưa có khóa học trong mục này">
            <Link to={href("courses")} go={go}>
              Khám phá khóa học <ArrowRight size={16} />
            </Link>
          </Empty>
        ))}
    </>
  );
}
function CourseView({
  id,
  go,
  actor,
  checking,
  login,
  learning,
  unitId,
}: {
  id: string;
  go: Go;
  actor: string | null;
  checking: boolean;
  login: () => void;
  learning: boolean;
  unitId: string | null;
}) {
  const state = useData<Detail>(
    (s) =>
      actor
        ? academyRequest("/learn/" + id, { signal: s })
        : academyPublic("/courses/" + id, s).then((v: any) => ({
            ...v,
            enrollment: null,
            completed: [],
            states: [],
            submissions: [],
            certificate: null,
          })),
    [id, actor],
  );
  const command = useCommand();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const d = state.data;
  async function enroll() {
    if (!actor) {
      login();
      return;
    }
    setBusy(true);
    setError("");
    try {
      await command("/courses/" + id + "/enroll");
      state.reload();
      go(href("learn", { course: id }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const [selection, setSelection] = useState(unitId);
  useEffect(() => setSelection(unitId), [unitId]);
  const units = d?.units.filter((u) => u.data.kind !== "chapter") ?? [];
  const unit =
    units.find((u) => u.id === selection) ??
    units.find((u) => !d?.completed.includes(u.id)) ??
    units[0];
  useEffect(() => {
    if (d && unit && (!selection || !units.some((u) => u.id === selection)))
      setSelection(unit.id);
  }, [d, unit?.id, selection]);
  const p = d ? progressOf(d) : null;
  return (
    <>
      <FetchState state={state} />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {d && (
        <>
          <header className={styles.heading}>
            <Link to={href("courses")} go={go} className={styles.back}>
              <ArrowLeft size={18} /> Tất cả khóa học
            </Link>
            <h1>{d.course.title}</h1>
            <p>
              {levelLabel[d.course.data.level]} · {d.course.data.category}
            </p>
          </header>
          {learning && d.enrollment && unit ? (
            <div className={styles.learning}>
              <Lesson
                key={unit.id}
                detail={d}
                unit={unit}
                go={go}
                refresh={state.reload}
              />
              <aside className={styles.outline}>
                <h2>Nội dung khóa học</h2>
                <progress
                  max={100}
                  value={p?.percent ?? 0}
                  aria-label="Tiến độ khóa học"
                />
                <p>
                  {p?.completed}/{p?.total} nội dung bắt buộc · {p?.percent}%
                </p>
                {d.units.map((u) =>
                  u.data.kind === "chapter" ? (
                    <h3 key={u.id}>{u.title}</h3>
                  ) : (
                    <Link
                      key={u.id}
                      to={href("learn", { course: id, unit: u.id })}
                      go={go}
                      className={
                        u.id === unit.id ? styles.currentUnit : undefined
                      }
                    >
                      {d.completed.includes(u.id) ||
                      d.submissions.some(
                        (s) =>
                          s.unit_id === u.id &&
                          s.status === "graded" &&
                          s.score !== null &&
                          s.score >=
                            Math.max(
                              d.enrollment?.passing_score ?? 0,
                              u.data.passingScore ?? 0,
                            ),
                      ) ? (
                        <CheckCircle2 size={18} />
                      ) : (
                        <BookOpen size={18} />
                      )}
                      <span>
                        {u.title}
                        <small>
                          {u.data.durationMinutes > 0
                            ? u.data.durationMinutes + " phút"
                            : ""}
                          {u.data.required ? " · Bắt buộc" : ""}
                        </small>
                      </span>
                    </Link>
                  ),
                )}
                <Link to={href("my")} go={go}>
                  Về khóa học của tôi
                </Link>
              </aside>
            </div>
          ) : (
            <div className={styles.detailGrid}>
              <div className={styles.stack}>
                <section className={styles.panel}>
                  <h2>Giới thiệu khóa học</h2>
                  <p className={styles.pre}>{d.course.data.description}</p>
                  {!!d.course.data.outcomes?.length && (
                    <>
                      <h3>Bạn sẽ học được gì?</h3>
                      <ul>
                        {d.course.data.outcomes.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    </>
                  )}
                  {d.instructor && (
                    <div className={styles.teacher}>
                      <Users size={28} />
                      <div>
                        <h3>{d.instructor.name}</h3>
                        <p>{d.instructor.expertise}</p>
                      </div>
                    </div>
                  )}
                </section>
                <section className={styles.panel}>
                  <h2>Chương trình học</h2>
                  {d.units.length ? (
                    d.units.map((u) => (
                      <div className={styles.program} key={u.id}>
                        {u.data.kind === "chapter" ? (
                          <h3>{u.title}</h3>
                        ) : (
                          <>
                            <BookOpen size={18} />
                            <span>{u.title}</span>
                            <small>
                              {u.data.durationMinutes > 0
                                ? u.data.durationMinutes + " phút"
                                : ""}
                            </small>
                          </>
                        )}
                      </div>
                    ))
                  ) : (
                    <p>Chương trình chưa được công bố.</p>
                  )}
                </section>
              </div>
              <aside className={styles.panel}>
                <GraduationCap size={44} />
                <h2>Học theo nhịp độ riêng</h2>
                <p>
                  {units.length} nội dung · {levelLabel[d.course.data.level]}
                </p>
                <p>Không thu phí trực tuyến.</p>
                {d.units.some((u) => u.data.transcriptPending) && (
                  <p className={styles.notice} role="note">
                    {academyPendingTranscriptNotice}
                  </p>
                )}
                {d.enrollment ? (
                  <>
                    <progress
                      max={100}
                      value={p?.percent ?? 0}
                      aria-label="Tiến độ khóa học"
                    />
                    <p>{p?.percent}% hoàn thành</p>
                    <Link
                      className={styles.primary}
                      to={href("learn", {
                        course: id,
                        ...(unit ? { unit: unit.id } : {}),
                      })}
                      go={go}
                    >
                      Tiếp tục học <ArrowRight size={20} />
                    </Link>
                  </>
                ) : (
                  <button
                    className={styles.primary}
                    disabled={busy || !units.length || checking}
                    onClick={() => void enroll()}
                  >
                    {checking
                      ? "Đang kiểm tra phiên…"
                      : busy
                        ? "Đang ghi danh…"
                        : "Tham gia khóa học"}
                  </button>
                )}
                <p className={styles.muted}>
                  Có tài khoản enab để ghi danh và lưu tiến độ. Không bắt buộc
                  học để bán hàng.
                </p>
                <Link to={href("support")} go={go}>
                  Hỗ trợ chuyên gia <ArrowRight size={18} />
                </Link>
              </aside>
            </div>
          )}
          {d.certificate && (
            <section className={styles.notice}>
              <GraduationCap size={28} />
              <div>
                <h2>
                  {d.certificate.status === "issued"
                    ? "Chứng nhận đã được cấp"
                    : "Chứng nhận đã thu hồi"}
                </h2>
                <p>
                  Ngày cấp:{" "}
                  {new Date(d.certificate.created_at).toLocaleDateString(
                    "vi-VN",
                  )}{" "}
                  · Mã {d.certificate.id}
                </p>
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}
function Lesson({
  detail: d,
  unit: u,
  go,
  refresh,
}: {
  detail: Detail;
  unit: Unit;
  go: Go;
  refresh: () => void;
}) {
  const existing = d.states.find((x) => x.unit_id === u.id);
  const [note, setNote] = useState(existing?.note ?? ""),
    [saved, setSaved] = useState<State | null>(existing ?? null),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [tab, setTab] = useState("lesson");
  const command = useCommand(),
    video = useRef<HTMLVideoElement>(null),
    position = useRef(existing?.position_seconds ?? 0);
  const media = academyMedia(u.data.resourceUrl);
  const enrollment = d.enrollment!.id;
  const submitted = d.submissions.find((s) => s.unit_id === u.id);
  const done = d.completed.includes(u.id);
  const units = d.units.filter((x) => x.data.kind !== "chapter"),
    index = units.findIndex((x) => x.id === u.id);
  const dirty = note !== (saved?.note ?? "");
  useEffect(() => {
    if (!dirty) return;
    const guard = (e: MouseEvent) => {
      const a = (e.target as Element)?.closest?.(
        "a[href]",
      ) as HTMLAnchorElement | null;
      if (
        a &&
        a.target !== "_blank" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey
      ) {
        e.preventDefault();
        e.stopPropagation();
        setTab("notes");
        setError(
          "Ghi chú chưa được lưu. Hãy lưu hoặc hoàn tác ghi chú trước khi chuyển trang.",
        );
      }
    };
    document.addEventListener("click", guard, true);
    return () => document.removeEventListener("click", guard, true);
  }, [dirty]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function save() {
    const value = await command<State>(
      "/enrollments/" + enrollment + "/units/" + u.id + "/state",
      {
        revision: saved?.revision ?? 0,
        note,
        positionSeconds: position.current,
      },
      "PATCH",
    );
    setSaved(value);
    setMessage("Đã lưu ghi chú và vị trí xem được hỗ trợ.");
    return value;
  }
  async function act(work: () => Promise<unknown>, reload = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (reload && dirty) await save();
      await work();
      if (reload) refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function move(target: Unit) {
    await act(async () => {
      if (dirty || media?.provider === "file") await save();
      go(href("learn", { course: d.course.id, unit: target.id }));
    });
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await act(async () => {
      if (u.data.questions?.length) {
        await command(
          "/enrollments/" + enrollment + "/units/" + u.id + "/quiz",
          {
            revision: u.revision,
            answers: Object.fromEntries(
              u.data.questions.map((q) => [q.id, Number(f.get(q.id))]),
            ),
          },
        );
      } else
        await command(
          "/enrollments/" + enrollment + "/units/" + u.id + "/submit",
          { body: String(f.get("body") ?? "") },
        );
    }, true);
  }
  return (
    <article className={styles.stack}>
      {u.data.transcriptPending && (
        <p className={styles.notice} role="note">
          {academyPendingTranscriptNotice}
        </p>
      )}
      <div className={styles.tabs} role="group" aria-label="Nội dung bài học">
        <button
          aria-pressed={tab === "lesson"}
          onClick={() => setTab("lesson")}
        >
          Bài học
        </button>
        <button aria-pressed={tab === "text"} onClick={() => setTab("text")}>
          Bản chữ & tài liệu
        </button>
        <button aria-pressed={tab === "notes"} onClick={() => setTab("notes")}>
          Ghi chú của tôi
        </button>
      </div>
      {tab === "lesson" && (
        <>
          {media?.provider === "drive" ? (
            <div className={styles.video}>
              <iframe
                src={media.url}
                title={"Video: " + u.title}
                allow="fullscreen"
                allowFullScreen
                referrerPolicy="no-referrer"
                sandbox="allow-scripts allow-same-origin allow-presentation"
              />
            </div>
          ) : media?.provider === "file" ? (
            <div className={styles.video}>
              <video
                ref={video}
                controls
                playsInline
                preload="metadata"
                onLoadedMetadata={() => {
                  if (
                    video.current &&
                    position.current < video.current.duration
                  )
                    video.current.currentTime = position.current;
                }}
                onTimeUpdate={() => {
                  position.current = video.current?.currentTime ?? 0;
                }}
              >
                <source src={media.url} />
                {safeLink(u.data.captionsUrl) && (
                  <track
                    kind="captions"
                    srcLang="vi"
                    label="Tiếng Việt"
                    src={safeLink(u.data.captionsUrl)!}
                  />
                )}
              </video>
              <label className={styles.speed}>
                Tốc độ phát
                <select
                  defaultValue="1"
                  onChange={(e) => {
                    if (video.current)
                      video.current.playbackRate = Number(e.target.value);
                  }}
                >
                  {[0.75, 1, 1.25, 1.5, 2].map((n) => (
                    <option key={n} value={n}>
                      {n}×
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
          {media && (
            <p className={styles.provider}>
              Điều khiển phát, âm lượng và toàn màn hình trong trình phát.{" "}
              {media.provider === "drive"
                ? "Tốc độ và phụ đề phụ thuộc tính năng Google Drive; enab không đọc được vị trí phát trong khung Drive."
                : ""}{" "}
              <a
                href={media.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Mở video gốc <ExternalLink size={14} />
              </a>
            </p>
          )}
          <section className={styles.panel}>
            <span className={styles.pill}>
              Bài {index + 1}/{units.length}
            </span>
            <h2>{u.title}</h2>
            <p className={styles.pre}>{u.data.body}</p>
            {["exercise", "question"].includes(u.data.kind) ? (
              submitted ? (
                <div className={styles.notice}>
                  <div>
                    <h3>
                      {submitted.status === "graded"
                        ? "Đã có kết quả"
                        : "Đã nộp · Chờ chấm"}
                    </h3>
                    {submitted.score !== null && (
                      <p>
                        Điểm: {submitted.score}/100 · Điểm đạt:{" "}
                        {Math.max(
                          d.enrollment?.passing_score ?? 0,
                          u.data.passingScore ?? 0,
                        )}
                      </p>
                    )}
                    <p className={styles.pre}>
                      {submitted.feedback ?? "Người chấm sẽ phản hồi tại đây."}
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => void submit(e)} className={styles.form}>
                  <h3>Bài thực hành</h3>
                  {u.data.questions?.length ? (
                    u.data.questions.map((q, i) => (
                      <fieldset key={q.id}>
                        <legend>
                          {i + 1}. {q.prompt}
                        </legend>
                        {q.options.map((option, j) => (
                          <label className={styles.radio} key={j}>
                            <input
                              required
                              type="radio"
                              name={q.id}
                              value={j}
                            />
                            {option}
                          </label>
                        ))}
                      </fieldset>
                    ))
                  ) : (
                    <label>
                      Nội dung bài làm
                      <textarea
                        required
                        name="body"
                        minLength={1}
                        maxLength={10000}
                        rows={7}
                      />
                    </label>
                  )}
                  <button className={styles.primary} disabled={busy}>
                    Nộp bài thực hành
                  </button>
                </form>
              )
            ) : (
              ["lesson", "material"].includes(u.data.kind) && (
                <button
                  className={styles.primary}
                  disabled={busy || done}
                  onClick={() =>
                    void act(async () => {
                      if (dirty) await save();
                      await command(
                        "/enrollments/" +
                          enrollment +
                          "/units/" +
                          u.id +
                          "/complete",
                      );
                    }, true)
                  }
                >
                  <CheckCircle2 size={18} />
                  {done ? "Đã hoàn thành" : "Đánh dấu đã học"}
                </button>
              )
            )}
          </section>
        </>
      )}
      {tab === "text" && (
        <section className={styles.panel}>
          <h2>Bản chữ và tài liệu</h2>
          <p className={styles.pre}>
            {u.data.transcript ||
              (u.data.transcriptPending
                ? academyPendingTranscriptNotice
                : "Bài học chưa có bản chữ riêng.")}
          </p>
          {u.data.kind === "material" && safeLink(u.data.resourceUrl) && (
            <a
              className={styles.secondary}
              href={safeLink(u.data.resourceUrl)!}
              target="_blank"
              rel="noopener noreferrer"
            >
              Mở tài liệu gốc <ExternalLink size={18} />
            </a>
          )}
          {safeLink(u.data.captionsUrl) && (
            <a
              href={safeLink(u.data.captionsUrl)!}
              target="_blank"
              rel="noopener noreferrer"
            >
              Mở tệp phụ đề tiếng Việt
            </a>
          )}
        </section>
      )}
      {tab === "notes" && (
        <section className={styles.panel}>
          <h2>Ghi chú riêng của tôi</h2>
          <p>
            Chỉ bạn được xem ghi chú này. Lưu trước khi chuyển bài hoặc thoát
            trang.
          </p>
          <label className={styles.field}>
            Nội dung ghi chú
            <textarea
              maxLength={10000}
              rows={9}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <button
            className={styles.primary}
            disabled={busy}
            onClick={() => void act(save)}
          >
            Lưu ghi chú{media?.provider === "file" ? " và vị trí xem" : ""}
          </button>
        </section>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className={styles.notice} role="status">
          {message}
        </p>
      )}
      <nav className={styles.lessonNav} aria-label="Chuyển bài học">
        <button
          disabled={busy || index <= 0}
          onClick={() => void move(units[index - 1])}
        >
          <ArrowLeft size={18} /> Bài trước
        </button>
        <button
          disabled={busy || index >= units.length - 1}
          onClick={() => void move(units[index + 1])}
        >
          Bài tiếp theo <ArrowRight size={18} />
        </button>
      </nav>
      <div className={styles.actions}>
        <Link to={href("support")} go={go}>
          Hỏi mentor về bài học
        </Link>
        <Link to="/seller" go={go}>
          Mở Seller Hub để thực hành <ExternalLink size={16} />
        </Link>
      </div>
    </article>
  );
}
function WorkshopCard({
  workshop,
  registration,
  go,
}: {
  workshop: Workshop;
  registration?: Registration;
  go: Go;
}) {
  const image =
    safeCoverImage(workshop.data.coverImage) ?? "/business/workshop.jpg";
  const detailHref = href("event", { workshop: workshop.id });
  const registered =
    !!registration &&
    ["confirmed", "waitlisted", "attended"].includes(registration.status);

  return (
    <article className={styles.workshopCard}>
      <Link to={detailHref} go={go} className={styles.cover}>
        <img src={image} alt={workshop.title} loading="lazy" />
      </Link>
      <div className={styles.cardCopy}>
        <div className={styles.cardBadges}>
          <span className={styles.pill}>
            {workshopFormatLabel(workshop.data)}
          </span>
          {registered && (
            <span className={styles.donePill}>
              <CheckCircle2 size={13} aria-hidden="true" />
              Đã đăng ký
            </span>
          )}
        </div>
        <Link to={detailHref} go={go} className={styles.cardTitleLink}>
          <h3 className={styles.cardTitle} title={workshop.title}>
            {workshop.title}
          </h3>
        </Link>
        <p className={styles.workshopMeta}>
          <CalendarDays size={15} aria-hidden="true" />
          <span>{formatWorkshopDateTime(workshop.data.startsAt)}</span>
        </p>
        <p className={styles.workshopMeta}>
          <Users size={15} aria-hidden="true" />
          <span>{workshop.data.organizer || "Đội ngũ enab"}</span>
        </p>
        <button
          type="button"
          className={
            registered
              ? styles.workshopAction + " " + styles.workshopRegistered
              : styles.workshopAction
          }
          onClick={() => go(detailHref)}
        >
          {registered ? "Đã đăng ký · Xem chi tiết" : "Xem và đăng ký"}
        </button>
      </div>
    </article>
  );
}
function WorkshopDetail({
  id,
  go,
  actor,
  login,
}: {
  id: string;
  go: Go;
  actor: string | null;
  login: () => void;
}) {
  const list = useData<{ items: Workshop[] }>(
    (s) => academyPublic("/workshops", s),
    [id],
  );
  const mine = useData<{ items: Registration[] }>(
    (s) =>
      actor
        ? academyRequest("/schedule", { signal: s })
        : Promise.resolve({ items: [] }),
    [actor, id],
  );
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const command = useCommand();

  const reg = mine.data?.items.find((r) => r.workshop_id === id);
  const activeReg =
    reg && ["confirmed", "waitlisted", "attended"].includes(reg.status)
      ? reg
      : undefined;
  const fromPublic = list.data?.items.find((w) => w.id === id);
  const workshop: Workshop | null =
    fromPublic ??
    (reg?.data
      ? { id: reg.workshop_id, title: reg.title ?? "Buổi học", data: reg.data }
      : null);

  async function register() {
    if (!actor) {
      login();
      return;
    }
    if (activeReg) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await command("/workshops/" + id + "/register");
      setMessage("Đã đăng ký tham gia buổi học thành công.");
      mine.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!activeReg) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await command("/registrations/" + activeReg.id + "/cancel");
      setMessage("Đã hủy đăng ký buổi học.");
      mine.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const label: Record<string, string> = {
    confirmed: "Đã đăng ký",
    waitlisted: "Danh sách chờ",
    cancelled: "Đã hủy",
    attended: "Đã tham dự",
  };
  const upcoming = workshop
    ? Date.parse(workshop.data.startsAt) > Date.now() &&
      workshop.data.cancelled !== true
    : false;

  return (
    <>
      <Link to={href("events")} go={go} className={styles.back}>
        <ArrowLeft size={18} /> Quay lại danh sách workshop
      </Link>
      <FetchState state={list} />
      {!list.loading && !list.error && !workshop && (
        <Empty title="Không tìm thấy buổi học hoặc workshop này">
          <Link to={href("events")} go={go}>
            Xem các buổi học sắp diễn ra <ArrowRight size={16} />
          </Link>
        </Empty>
      )}
      {workshop && (
        <div className={styles.detailGrid}>
          <div className={styles.stack}>
            <section className={styles.panel}>
              <div className={styles.workshopDetailCover}>
                <img
                  src={
                    safeCoverImage(workshop.data.coverImage) ??
                    "/business/workshop.jpg"
                  }
                  alt={workshop.title}
                />
              </div>
              <div className={styles.cardBadges}>
                <span className={styles.pill}>
                  {workshopFormatLabel(workshop.data)}
                </span>
                {activeReg && (
                  <span className={styles.donePill}>
                    <CheckCircle2 size={14} aria-hidden="true" />
                    {label[activeReg.status] ?? "Đã đăng ký"}
                  </span>
                )}
              </div>
              <h1>{workshop.title}</h1>
              <p className={styles.pre}>{workshop.data.description}</p>
            </section>
          </div>
          <aside className={styles.panel}>
            <h2>Thông tin buổi học</h2>
            <p className={styles.workshopMeta}>
              <CalendarDays size={16} aria-hidden="true" />
              <span>{formatWorkshopDateTime(workshop.data.startsAt)}</span>
            </p>
            <p className={styles.workshopMeta}>
              <Clock3 size={16} aria-hidden="true" />
              <span>
                Kết thúc: {formatWorkshopDateTime(workshop.data.endsAt)}
              </span>
            </p>
            <p className={styles.workshopMeta}>
              <Users size={16} aria-hidden="true" />
              <span>
                Đơn vị tổ chức: {workshop.data.organizer || "Đội ngũ enab"}
              </span>
            </p>
            <p className={styles.muted}>
              {workshop.data.location} · {workshop.data.capacity} chỗ
            </p>
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className={styles.notice} role="status">
                {message}
              </p>
            )}
            {activeReg ? (
              <>
                <span className={styles.donePill}>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  {label[activeReg.status] ?? "Đã đăng ký"}
                </span>
                {activeReg.join_url && safeLink(activeReg.join_url) && (
                  <a
                    className={styles.primary}
                    href={safeLink(activeReg.join_url)!}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Mở buổi học trực tuyến <ExternalLink size={18} />
                  </a>
                )}
                <Link to={href("schedule")} go={go} className={styles.secondary}>
                  Xem lịch học của tôi <ArrowRight size={18} />
                </Link>
                {["confirmed", "waitlisted"].includes(activeReg.status) &&
                  upcoming && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void cancel()}
                    >
                      {busy ? "Đang xử lý…" : "Hủy đăng ký"}
                    </button>
                  )}
              </>
            ) : (
              <button
                type="button"
                className={styles.primary}
                disabled={busy || !upcoming}
                onClick={() => void register()}
              >
                {busy
                  ? "Đang đăng ký…"
                  : upcoming
                    ? "Đăng ký tham gia"
                    : "Buổi học đã diễn ra"}
              </button>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
function Workshops({
  go,
  actor,
  login,
  scheduleOnly,
}: {
  go: Go;
  actor: string | null;
  login: () => void;
  scheduleOnly: boolean;
}) {
  const list = useData<{ items: Workshop[] }>(
      (s) => academyPublic("/workshops", s),
      [],
    ),
    mine = useData<{ items: Registration[] }>(
      (s) =>
        actor
          ? academyRequest("/schedule", { signal: s })
          : Promise.resolve({ items: [] }),
      [actor],
    );
  const [error, setError] = useState(""),
    [busy, setBusy] = useState("");
  const command = useCommand();
  async function act(w: Workshop, r?: Registration) {
    if (!actor) {
      login();
      return;
    }
    setBusy(w.id);
    setError("");
    try {
      await command(
        r
          ? "/registrations/" + r.id + "/cancel"
          : "/workshops/" + w.id + "/register",
      );
      mine.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  const upcomingList = (list.data?.items ?? [])
    .filter(
      (w) =>
        w.data &&
        w.data.cancelled !== true &&
        Date.parse(w.data.startsAt) > Date.now(),
    )
    .sort((a, b) => Date.parse(a.data.startsAt) - Date.parse(b.data.startsAt));
  const items = scheduleOnly
    ? (mine.data?.items.map((r) => ({
        id: r.workshop_id,
        title: r.title ?? "Buổi học tạm ẩn",
        data: r.data,
      })) ?? [])
    : upcomingList;
  const label: Record<string, string> = {
    confirmed: "Đã đăng ký",
    waitlisted: "Danh sách chờ",
    cancelled: "Đã hủy",
    attended: "Đã tham dự",
  };
  return (
    <>
      <header className={styles.heading}>
        <h1>{scheduleOnly ? "Lịch học của tôi" : "Buổi học & workshop"}</h1>
        <p>
          Ghi danh theo số chỗ thực tế; yêu cầu vượt sức chứa được đưa vào danh
          sách chờ.
        </p>
        <Link to={href(scheduleOnly ? "events" : "schedule")} go={go}>
          {scheduleOnly ? "Khám phá workshop" : "Xem lịch học của tôi"}{" "}
          <ArrowRight size={18} />
        </Link>
      </header>
      <FetchState state={scheduleOnly ? mine : list} />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.grid}>
        {scheduleOnly
          ? items.map((w) => {
              const r = mine.data?.items.find((x) => x.workshop_id === w.id);
              return (
                <article className={styles.panel} key={w.id}>
                  <CalendarDays size={32} />
                  <h2>{w.title}</h2>
                  {w.data && (
                    <>
                      <p>{w.data.description}</p>
                      <p className={styles.workshopMeta}>
                        <Clock3 size={16} aria-hidden="true" />
                        <span>{formatWorkshopDateTime(w.data.startsAt)}</span>
                      </p>
                      <p className={styles.muted}>
                        {w.data.location} · {w.data.capacity} chỗ
                      </p>
                    </>
                  )}
                  {r && (
                    <span className={styles.pill}>
                      {label[r.status] ?? r.status}
                    </span>
                  )}
                  {w.data &&
                    r &&
                    ["confirmed", "waitlisted"].includes(r.status) &&
                    Date.parse(w.data.startsAt) > Date.now() && (
                      <button
                        className={styles.secondary}
                        disabled={!!busy}
                        onClick={() => void act(w as Workshop, r)}
                      >
                        Hủy đăng ký
                      </button>
                    )}
                  {r?.join_url && safeLink(r.join_url) && (
                    <a
                      className={styles.primary}
                      href={safeLink(r.join_url)!}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Mở buổi học trực tuyến <ExternalLink size={18} />
                    </a>
                  )}
                </article>
              );
            })
          : upcomingList.map((w) => {
              const reg = mine.data?.items.find(
                (r) =>
                  r.workshop_id === w.id &&
                  ["confirmed", "waitlisted", "attended"].includes(r.status),
              );
              return (
                <WorkshopCard
                  key={w.id}
                  workshop={w}
                  registration={reg}
                  go={go}
                />
              );
            })}
      </div>
      {!(scheduleOnly ? mine.loading : list.loading) &&
        !(scheduleOnly ? mine.error : list.error) &&
        !items.length && (
          <Empty
            title={
              scheduleOnly
                ? "Bạn chưa đăng ký buổi học nào"
                : "Chưa có buổi học hoặc workshop sắp diễn ra"
            }
          />
        )}
    </>
  );
}
function Support() {
  const state = useData<{
    mentors: { id: string; title: string; body: string }[];
    requests: {
      id: string;
      title: string;
      status: string;
      reason: string | null;
      created_at: string;
    }[];
  }>((s) => academyRequest("/support", { signal: s }), []);
  const command = useCommand();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    setBusy(true);
    setError("");
    try {
      await command("/support", {
        title: String(f.get("title")),
        body: String(f.get("body")),
        category: String(f.get("category")),
        channel: String(f.get("channel")),
        mentorId: String(f.get("mentorId")) || null,
      });
      setMessage(
        "Đã gửi yêu cầu học tập. Bạn có thể theo dõi tại danh sách bên dưới.",
      );
      form.reset();
      state.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const labels: Record<string, string> = {
    submitted: "Đã tiếp nhận",
    assigned: "Đang xử lý",
    resolved: "Đã phản hồi",
    rejected: "Không tiếp nhận",
  };
  return (
    <>
      <header className={styles.heading}>
        <h1>Hỗ trợ chuyên gia</h1>
        <p>
          Chọn mentor hoặc để enab phân công. Yêu cầu được xử lý trong hệ thống
          Community chung.
        </p>
      </header>
      <div className={styles.detailGrid}>
        <form
          className={styles.panel + " " + styles.form}
          onSubmit={(e) => void send(e)}
        >
          <label>
            Nhu cầu hỗ trợ
            <input required name="title" maxLength={200} />
          </label>
          <label>
            Nhóm kỹ năng
            <select name="category">
              {[
                "Thương mại điện tử",
                "Marketing",
                "Vận hành",
                "Kỹ năng số",
                "Khác",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Hình thức
            <select name="channel">
              <option value="text">Trao đổi bằng văn bản</option>
              <option value="online">Đề nghị hướng dẫn trực tuyến</option>
            </select>
          </label>
          <label>
            Mentor
            <select name="mentorId">
              <option value="">Để enab phân công</option>
              {state.data?.mentors.map((m) => (
                <option value={m.id} key={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Mô tả vấn đề
            <textarea
              required
              minLength={10}
              maxLength={8000}
              name="body"
              rows={6}
            />
          </label>
          <button className={styles.primary} disabled={busy}>
            {busy ? "Đang gửi…" : "Gửi yêu cầu hỗ trợ"}
          </button>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          {message && <p role="status">{message}</p>}
        </form>
        <aside className={styles.panel}>
          <h2>Theo dõi yêu cầu</h2>
          <FetchState state={state} />
          {state.data?.requests.length
            ? state.data.requests.map((r) => (
                <article className={styles.request} key={r.id}>
                  <h3>{r.title}</h3>
                  <span className={styles.pill}>
                    {labels[r.status] ?? r.status}
                  </span>
                  <p>{new Date(r.created_at).toLocaleString("vi-VN")}</p>
                  {r.reason && <p className={styles.pre}>{r.reason}</p>}
                </article>
              ))
            : state.data && <p>Bạn chưa gửi yêu cầu hỗ trợ học tập.</p>}
        </aside>
      </div>
    </>
  );
}
