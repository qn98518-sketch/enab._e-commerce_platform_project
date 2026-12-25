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
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  ExternalLink,
  GraduationCap,
  LifeBuoy,
  Search,
  Users,
} from "lucide-react";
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
  levelLabel,
  progressOf,
  safeLink,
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
  go,
  params,
}: {
  go: Go;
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
      <nav className={styles.crumb} aria-label="Đường dẫn">
        <Link to="/" go={go}>
          Trang chủ
        </Link>
        <ChevronRight size={16} />
        <span aria-current="page">Academy</span>
      </nav>
      <nav className={styles.nav} aria-label="Điều hướng Academy">
        {[
          ["home", "Tổng quan"],
          ["courses", "Khám phá khóa học"],
          ["my", "Khóa học của tôi"],
          ["events", "Buổi học & workshop"],
          ["support", "Hỗ trợ học tập"],
        ].map(([key, title]) => (
          <Link
            key={key}
            to={href(key)}
            go={go}
            className={v === key ? styles.active : undefined}
          >
            {title}
          </Link>
        ))}
      </nav>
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
  go,
  view,
  course,
  params,
  actor,
  checking,
  login,
}: {
  go: Go;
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
    <Catalog go={go} actor={actor} home={view === "home"} params={params} />
  );
}
function CourseCard({ course, go }: { course: Course; go: Go }) {
  const image = safeLink(course.data.coverImage);
  return (
    <Link
      to={href(
        typeof course.progress === "number" && course.status === "published"
          ? "learn"
          : "course",
        { course: course.id },
      )}
      go={go}
      className={styles.courseCard}
    >
      <div className={styles.cover}>
        {image ? (
          <img src={image} alt="" loading="lazy" />
        ) : (
          <BookOpen size={52} />
        )}
        <span className={styles.pill}>
          {levelLabel[course.data.level] ?? "Khóa học"}
        </span>
      </div>
      <div className={styles.cardCopy}>
        <small>{course.data.category || "Học kỹ năng cùng enab"}</small>
        <h3>{course.title}</h3>
        <p>{course.data.description}</p>
        {typeof course.progress === "number" && (
          <>
            <progress
              max={100}
              value={course.progress}
              aria-label={"Hoàn thành " + course.progress + "%"}
            />
            <small>
              {course.completed}/{course.required} nội dung bắt buộc ·{" "}
              {course.progress}%
            </small>
          </>
        )}
        <span className={styles.cardBottom}>
          {typeof course.progress === "number"
            ? "Tiếp tục học"
            : "Xem khóa học"}
          <ArrowRight size={20} />
        </span>
      </div>
    </Link>
  );
}
function Catalog({
  go,
  actor,
  home,
  params,
}: {
  go: Go;
  actor: string | null;
  home: boolean;
  params: URLSearchParams;
}) {
  const [q, setQ] = useState(params.get("q") ?? ""),
    [category, setCategory] = useState(params.get("category") ?? ""),
    [level, setLevel] = useState(params.get("level") ?? ""),
    [sort, setSort] = useState(params.get("sort") ?? "newest"),
    [page, setPage] = useState(1);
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
  const update = (fn: () => void) => {
    fn();
    setPage(1);
  };
  useEffect(() => {
    if (!home)
      window.history.replaceState(
        window.history.state,
        "",
        href("courses", { q, category, level, sort }),
      );
  }, [q, category, level, sort, home]);
  return (
    <>
      {home ? (
        <section className={styles.hero}>
          <div>
            <span>enab. Academy</span>
            <h1>
              Học kỹ năng mới.
              <br />
              Mở rộng cơ hội.
            </h1>
            <p>
              Học theo nhịp độ của bạn, thực hành từng bước và tìm sự hỗ trợ khi
              cần.
            </p>
            <div className={styles.actions}>
              <Link className={styles.amber} to={href("courses")} go={go}>
                Khám phá khóa học <ArrowRight size={20} />
              </Link>
              <Link className={styles.heroLink} to={href("my")} go={go}>
                Khóa học của tôi
              </Link>
            </div>
          </div>
          <div className={styles.heroArt} aria-hidden="true">
            <GraduationCap />
            <span>
              Học hỏi.
              <br />
              Thực hành.
              <br />
              Phát triển.
            </span>
          </div>
        </section>
      ) : (
        <header className={styles.heading}>
          <h1>Khám phá khóa học</h1>
          <p>Chọn nội dung phù hợp với kỹ năng và nhu cầu của bạn.</p>
        </header>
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
          <label className={styles.search}>
            Tìm kiếm
            <span>
              <Search size={18} />
              <input
                type="search"
                value={q}
                onChange={(e) => update(() => setQ(e.target.value))}
                placeholder="Tên hoặc nội dung khóa học"
              />
            </span>
          </label>
          <label>
            Chủ đề
            <select
              value={category}
              onChange={(e) => update(() => setCategory(e.target.value))}
            >
              <option value="">Tất cả chủ đề</option>
              {state.data?.categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Trình độ
            <select
              value={level}
              onChange={(e) => update(() => setLevel(e.target.value))}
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
              onChange={(e) => update(() => setSort(e.target.value))}
            >
              <option value="newest">Mới cập nhật</option>
              <option value="title">Tên khóa học</option>
            </select>
          </label>
          <button
            onClick={() => {
              setQ("");
              setCategory("");
              setLevel("");
              setSort("newest");
              setPage(1);
            }}
          >
            Xóa bộ lọc
          </button>
        </section>
      )}
      <section className={styles.section}>
        <div className={styles.sectionTop}>
          <h2>{home ? "Khóa học đang mở" : "Danh sách khóa học"}</h2>
          <span aria-live="polite">
            {state.data ? state.data.total + " khóa học" : ""}
          </span>
        </div>
        <FetchState state={state} />
        {state.data &&
          (state.data.items.length ? (
            <div className={styles.grid}>
              {state.data.items.map((c) => (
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
              onClick={() => setPage((p) => p - 1)}
            >
              Trang trước
            </button>
            <span>
              Trang {page}/{Math.ceil(state.data.total / 12)}
            </span>
            <button
              disabled={page * 12 >= state.data.total || state.loading}
              onClick={() => setPage((p) => p + 1)}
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
            <Link to={href("events")} go={go}>
              Xem lịch <ArrowRight size={18} />
            </Link>
          </div>
          <FetchState state={workshops} />
          {workshops.data &&
            (workshops.data.items.length ? (
              <div className={styles.grid}>
                {workshops.data.items.slice(0, 3).map((w) => (
                  <article className={styles.panel} key={w.id}>
                    <CalendarDays size={30} />
                    <h3>{w.title}</h3>
                    <p>{new Date(w.data.startsAt).toLocaleString("vi-VN")}</p>
                    <p>{w.data.location}</p>
                    <Link to={href("events")} go={go}>
                      Xem thông tin buổi học <ArrowRight size={18} />
                    </Link>
                  </article>
                ))}
              </div>
            ) : (
              <Empty title="Chưa có workshop sắp diễn ra" />
            ))}
        </section>
      )}
      {home && (
        <section className={styles.supportBand}>
          <LifeBuoy size={36} />
          <div>
            <h2>Học có hỗ trợ</h2>
            <p>
              Gửi câu hỏi, tìm mentor và theo dõi phản hồi trong cùng tài khoản
              enab.
            </p>
          </div>
          <Link to={href("support")} go={go} className={styles.secondary}>
            Tìm sự hỗ trợ <ArrowRight size={20} />
          </Link>
        </section>
      )}
      <p className={styles.muted}>
        Học tập không phải điều kiện bắt buộc để mở gian hàng. Các khóa đang mở
        không thu phí trực tuyến.
      </p>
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
                  Hỗ trợ học tập <ArrowRight size={18} />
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
  const items = scheduleOnly
    ? (mine.data?.items.map((r) => ({
        id: r.workshop_id,
        title: r.title ?? "Buổi học tạm ẩn",
        data: r.data,
      })) ?? [])
    : (list.data?.items ?? []);
  const label: Record<string, string> = {
    confirmed: "Đã xác nhận",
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
        {items.map((w) => {
          const r = mine.data?.items.find((r) => r.workshop_id === w.id);
          return (
            <article className={styles.panel} key={w.id}>
              <CalendarDays size={32} />
              <h2>{w.title}</h2>
              {w.data && (
                <>
                  <p>{w.data.description}</p>
                  <p>
                    <Clock3 size={16} />{" "}
                    {new Date(w.data.startsAt).toLocaleString("vi-VN")}
                  </p>
                  <p>
                    {w.data.location} · {w.data.capacity} chỗ
                  </p>
                </>
              )}
              {r && (
                <span className={styles.pill}>
                  {label[r.status] ?? r.status}
                </span>
              )}
              {w.data && (!r || r.status === "cancelled") ? (
                <button
                  className={styles.primary}
                  disabled={!!busy || Date.parse(w.data.startsAt) <= Date.now()}
                  onClick={() => void act(w as Workshop)}
                >
                  Đăng ký tham gia
                </button>
              ) : w.data &&
                r &&
                ["confirmed", "waitlisted"].includes(r.status) &&
                Date.parse(w.data.startsAt) > Date.now() ? (
                <button
                  className={styles.secondary}
                  disabled={!!busy}
                  onClick={() => void act(w as Workshop, r)}
                >
                  Hủy đăng ký
                </button>
              ) : null}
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
        })}
      </div>
      {!(scheduleOnly ? mine.loading : list.loading) &&
        !(scheduleOnly ? mine.error : list.error) &&
        !items.length && <Empty title="Chưa có buổi học trong mục này" />}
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
        <h1>Hỗ trợ học tập</h1>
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
