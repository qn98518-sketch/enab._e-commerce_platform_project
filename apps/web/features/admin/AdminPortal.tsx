"use client";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import {
  Accessibility,
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  adminGroups,
  adminScreens,
  type CaseRow,
  type AdminAccess,
  type AdminList,
  type AdminScreen,
  type AdminSummary,
} from "@enab/shared/admin";
import { currentAccount, sessionChanged, signOut } from "@/lib/auth/session";
import AccountMenuAvatar from "@/features/account/AccountAvatar";
import { assessmentSummary } from "./b2b-summary";
import {
  decimalAmount,
  adminTime,
  categorySummary,
  showRelatedScreens,
  validRules,
} from "./presentation";
import { adminRequest, csvCell } from "./api";
import styles from "./admin.module.css";
const CasePanel = dynamic(() => import("./CasePanel").then((m) => m.CasePanel));
const Practice = dynamic(() => import("./Practice"));
const CmsAdmin = dynamic(() => import("./CmsAdmin"));

const CategoryForm = dynamic(() => import("./CategoryForm"));
const AdminCreate = dynamic(() => import("./AdminCreate"));
const AdminWorkflow = dynamic(() => import("./AdminWorkflow"));
const AcademyAdmin = dynamic(() => import("./AcademyAdmin"));
const WorkspacePage = dynamic(
  () => import("@/features/workspace/WorkspacePage"),
);
const VerificationReview = dynamic(
  () => import("@/features/verification/VerificationReview"),
);
const SellerFinance = dynamic(
  () => import("@/features/workspace/SellerFinance"),
);
const Fulfilment = dynamic(() =>
  import("@/features/fulfilment/Fulfilment").then(
    (m) => m.ManualFulfilmentReview,
  ),
);
const icons: Record<string, typeof Users> = {
  identity: Users,
  catalog: Store,
  b2b: Building2,
  orders: ClipboardList,
  finance: Wallet,
  cms: FileText,
  support: Users,
  academy: BookOpen,
  community: Users,
  impact: LayoutDashboard,
  system: Settings,
};
import {
  adminHref,
  adminSection,
  recordLinks,
  relatedScreens,
} from "./navigation";
import { accountReturnTo } from "@/lib/auth/account-return";
export { adminHref } from "./navigation";
const labelStatus: Record<string, string> = {
  scheduled: "Chờ xác nhận",
  recalled: "Đã thu hồi",
  checked: "Đã kiểm tra",
  withdrawn: "Đã rút",
  declined: "Đã từ chối",
  accepted: "Đã nhận lời",
  processed: "Đã xử lý",
  eligible: "Đủ điều kiện",
  incomplete: "Chưa hoàn thành",
  disabled: "Chưa áp dụng",
  failed: "Thất bại",
  created: "Đã tạo",
  packed: "Đã đóng gói",
  returned: "Đã hoàn hàng",
  failed_delivery: "Giao không thành công",
  succeeded: "Thành công",
  read: "Đã đọc",
  unread: "Chưa đọc",
  draft: "Bản nháp",
  approved: "Đã duyệt",
  published: "Đã công bố",
  hidden: "Đang ẩn",
  rejected: "Từ chối",
  assigned: "Đang xử lý",
  resolved: "Đã xử lý",
  graded: "Đã chấm",
  issued: "Đã cấp",
  pilot: "Pilot",
  restricted: "Hạn chế",
  unpaid: "Chưa thanh toán",
  sent: "Đã gửi",
  superseded: "Được thay thế",
  revision_requested: "Yêu cầu sửa",
  open: "Đang mở",
  waitlisted: "Chờ chỗ",
  attended: "Đã tham dự",
  new: "Mới",
  ended: "Đã kết thúc",
  live: "Đang hoạt động",
  public: "Đang hiển thị",
  paused: "Tạm dừng",
  producing: "Đang sản xuất",
  handed_over: "Đã bàn giao",
  disputed: "Tranh chấp",
  active: "Hoạt động",
  locked: "Tạm khóa",
  suspended: "Tạm khóa",
  closed: "Đã đóng",
  pending: "Chờ xử lý",
  submitted: "Chờ duyệt",
  needs_info: "Cần bổ sung",
  confirmed: "Đã xác nhận",
  processing: "Đang chuẩn bị",
  shipping: "Đang giao",
  delivered: "Đã giao",
  completed: "Hoàn tất",
  cancelled: "Đã hủy",
  revoked: "Đã thu hồi",
  expired: "Hết hạn",
  true: "Có",
  false: "Không",
};
function display(v: unknown, key = "", detail = false) {
  const assessment = assessmentSummary(key, v, detail);
  if (assessment) return assessment;
  if (key === "rules") return categorySummary(v, detail);
  if (typeof v === "boolean") return v ? "Có" : "Không";
  if (v === null || v === undefined || v === "") return "—";
  if (["status", "before_status", "after_status"].includes(key))
    return labelStatus[String(v)] ?? String(v);
  if (/(_at|_on)$/.test(key) || key === "confirm_by" || key === "handover_by")
    return adminTime(String(v));
  if (["price", "total", "unit_price", "line_total"].includes(key))
    return decimalAmount(v) + (key === "total" ? "" : " đ");
  if (["amount", "paid", "refunded", "net", "order_total"].includes(key))
    return decimalAmount(v);
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}
function Notice({
  children,
  retry,
}: {
  children: ReactNode;
  retry?: () => void;
}) {
  return (
    <div className={styles.notice} role="alert">
      <span>{children}</span>
      {retry && <button onClick={retry}>Thử lại</button>}
    </div>
  );
}
export default function AdminPortal({
  params,
  openAccessibility,
}: {
  params: URLSearchParams;
  openAccessibility: () => void;
}) {
  const section = adminSection(params.get("section")) ?? "unknown";
  const returnPath =
    accountReturnTo("/admin" + (params.size ? "?" + params : "")) ?? "/admin";
  const [actor, setActor] = useState<string | null | undefined>(),
    [access, setAccess] = useState<AdminAccess>(),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [menu, setMenu] = useState(false),
    [find, setFind] = useState(""),
    [searching, setSearching] = useState(false),
    [logoutBusy, setLogoutBusy] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null),
    dialog = useRef<HTMLDialogElement>(null),
    menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const refresh = () => {
      setActor(currentAccount()?.id ?? null);
      setRetry((attempt) => attempt + 1);
      setAccess(undefined);
      setError("");
    };
    refresh();
    window.addEventListener(sessionChanged, refresh);
    return () => window.removeEventListener(sessionChanged, refresh);
  }, []);
  useEffect(() => {
    if (!actor) return;
    const ac = new AbortController();
    setAccess(undefined);
    setError("");
    void adminRequest<AdminAccess>("/access", { signal: ac.signal })
      .then((v) => {
        if (!ac.signal.aborted) setAccess(v);
      })
      .catch((e) => {
        if (!ac.signal.aborted) setError(e.message);
      });
    return () => ac.abort();
  }, [actor, retry]);
  useEffect(() => {
    setMenu(false);
  }, [section]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearching(true);
      }
      if (e.key === "Escape" && menu) {
        setMenu(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [menu]);
  useEffect(() => {
    if (searching) {
      dialog.current?.showModal();
      searchRef.current?.focus();
    } else dialog.current?.close();
  }, [searching]);
  const summary = useSummary(access, section === "dashboard");
  const visible = adminScreens.filter((s) => access?.screens.includes(s.id)),
    active = visible.filter((s) => s.adapter !== "planned"),
    screen = visible.find((s) => s.id === section),
    selected = adminScreens.find((s) => s.id === section);
  const title =
    section === "dashboard"
      ? "Tổng quan vận hành"
      : section === "guide"
        ? "Sơ đồ chức năng"
        : (selected?.title ?? "Không tìm thấy màn hình");
  const matching = active.filter((s) =>
    (s.title + " " + s.id + " " + s.requirements.join(" "))
      .toLocaleLowerCase("vi")
      .includes(find.toLocaleLowerCase("vi")),
  );
  async function logout() {
    setLogoutBusy(true);
    try {
      await signOut();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLogoutBusy(false);
    }
  }
  if (actor === undefined)
    return (
      <div className={styles.access} role="status">
        Đang kiểm tra phiên quản trị…
      </div>
    );
  if (!actor)
    return (
      <div className={styles.access} role="main">
        <img src="/logo.svg" alt="enab." width="120" />
        <h1>Đăng nhập quản trị</h1>
        <p>Dùng tài khoản enab đã được cấp quyền theo nhiệm vụ.</p>
        <a
          className="cta"
          href={"/account?view=signin&next=" + encodeURIComponent(returnPath)}
        >
          Đăng nhập
        </a>
        <a href="/">Về Marketplace</a>
      </div>
    );
  if (error && !access)
    return (
      <div className={styles.access} role="main">
        <h1>Admin Portal</h1>
        <Notice retry={() => setRetry((n) => n + 1)}>{error}</Notice>
        <a href="/">Về Marketplace</a>
      </div>
    );
  if (!access)
    return (
      <div className={styles.access} role="status">
        Đang tải phạm vi truy cập…
      </div>
    );
  if (!access.screens.length)
    return (
      <div className={styles.access} role="main">
        <h1>Chưa có quyền quản trị</h1>
        <p>
          Tài khoản hiện tại chưa được cấp quyền vận hành. Liên hệ người phụ
          trách để được phân công.
        </p>
        <a href="/account">Tài khoản của tôi</a>
        <a href="/">Về Marketplace</a>
      </div>
    );
  return (
    <div className={styles.portal} key={actor}>
      <header className={styles.header}>
        <button
          ref={menuButton}
          className={styles.iconButton}
          aria-label={menu ? "Đóng menu quản trị" : "Mở menu quản trị"}
          aria-expanded={menu}
          aria-controls="admin-sidebar"
          onClick={() => setMenu((v) => !v)}
        >
          <Menu />
        </button>
        <a href="/admin" className={styles.brand}>
          <img src="/logo.svg" alt="enab." />
          <span>
            Admin
            <br />
            Portal
          </span>
        </a>
        <button
          className={styles.searchButton}
          aria-label="Tìm chức năng quản trị"
          aria-keyshortcuts="Control+k Meta+k"
          onClick={() => setSearching(true)}
        >
          <Search size={18} />
          <span>Tìm màn hình, mã chức năng…</span>
          <kbd>Ctrl K</kbd>
        </button>
        <div className={styles.headerActions}>
          <button onClick={openAccessibility} aria-label="Trợ năng">
            <Accessibility size={20} />
            <span>Trợ năng</span>
          </button>
          <a href="/notifications" aria-label="Thông báo">
            <Bell size={20} />
          </a>
          <div className={styles.account}>
            <AccountMenuAvatar />
            <span>
              {access.actor.displayName}
              <small>Quyền theo nhiệm vụ</small>
            </span>
          </div>
          <button
            disabled={logoutBusy}
            onClick={() => void logout()}
            aria-label="Đăng xuất"
          >
            <LogOut size={20} />
          </button>
        </div>
      </header>
      {menu && (
        <button
          className={styles.backdrop}
          aria-label="Đóng menu quản trị"
          onClick={() => {
            setMenu(false);
            menuButton.current?.focus();
          }}
        />
      )}
      <aside
        id="admin-sidebar"
        className={`${styles.sidebar} ${menu ? styles.sidebarOpen : ""}`}
      >
        <nav aria-label="Điều hướng quản trị">
          <p className={styles.navLabel}>Không gian làm việc</p>
          <a
            href="/admin"
            aria-current={section === "dashboard" ? "page" : undefined}
          >
            <LayoutDashboard size={20} />
            Tổng quan
          </a>
          <a
            href="/admin?section=guide"
            aria-current={section === "guide" ? "page" : undefined}
          >
            <Search size={20} />
            Sơ đồ chức năng
          </a>
          <p className={styles.navLabel}>Quản lý nghiệp vụ</p>
          {adminGroups.map((g) => {
            const screens = active.filter((s) => s.group === g.id);
            if (!screens.length) return null;
            const Icon = icons[g.id] ?? Settings;
            return (
              <details
                key={g.id}
                open={screens.some((s) => s.id === section) || undefined}
              >
                <summary>
                  <Icon size={19} />
                  {g.label}
                  <ChevronDown size={16} />
                </summary>
                <div>
                  {screens.map((s) => (
                    <a
                      key={s.id}
                      href={adminHref(s.id)}
                      aria-current={s.id === section ? "page" : undefined}
                    >
                      {s.title}
                      {summary.data?.queues
                        .filter((q) => q.screen === s.id && q.pending > 0)
                        .map((q) => (
                          <span
                            key={q.screen}
                            className={styles.pending}
                            aria-label={q.pending + " cần xử lý"}
                          >
                            {q.pending}
                          </span>
                        ))}
                    </a>
                  ))}
                </div>
              </details>
            );
          })}
          <a href="/">
            <ArrowLeft size={18} />
            Về Marketplace
          </a>
        </nav>
      </aside>
      <div className={styles.content} role="main" data-admin-content>
        <nav className={styles.crumb} aria-label="Đường dẫn">
          <a href="/admin">Quản trị</a>
          <ChevronRight size={15} />
          <span aria-current="page">{title}</span>
        </nav>
        <div className={styles.pageHead}>
          <div>
            <h1>{title}</h1>
            <p>
              {screen?.desc ??
                "Theo dõi công việc và vận hành trong phạm vi được phân quyền."}
            </p>
          </div>
          <a href="/admin?section=guide" className={styles.outline}>
            <LayoutDashboard size={18} />
            Sơ đồ chức năng
          </a>
        </div>
        {error && <Notice>{error}</Notice>}
        {section === "dashboard" ? (
          <Dashboard {...summary} />
        ) : section === "guide" ? (
          <Guide screens={visible} />
        ) : !screen ? (
          <Notice>
            Bạn không có quyền truy cập màn này hoặc đường dẫn không tồn tại.
          </Notice>
        ) : (
          <>
            {screen.warning && (
              <p className={styles.notice}>{screen.warning}</p>
            )}
            <AdminScreenBody
              refresh={summary.reload}
              visible={active}
              key={section + ":" + params.toString()}
              screen={screen}
              params={params}
              permissions={access.permissions}
            />
            {showRelatedScreens &&
              relatedScreens(screen, active).length > 0 && (
                <nav className={styles.links} aria-label="Màn liên quan">
                  <strong>Màn liên quan</strong>
                  {relatedScreens(screen, active).map((s) => (
                    <a key={s.id} href={adminHref(s.id)}>
                      {s.title}
                    </a>
                  ))}
                </nav>
              )}
          </>
        )}
        <footer className={styles.footer}>
          <span>enab. Admin Portal</span>
          <span>Dữ liệu hiển thị theo quyền của tài khoản.</span>
        </footer>
      </div>
      <dialog
        className={styles.dialog}
        ref={dialog}
        aria-labelledby="admin-search-title"
        onCancel={() => setSearching(false)}
        onKeyDownCapture={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            setSearching(false);
          }
        }}
        onClose={() => setSearching(false)}
      >
        <div className={styles.dialogHead}>
          <h2 id="admin-search-title">Tìm chức năng quản trị</h2>
          <button
            aria-label="Đóng tìm kiếm"
            onClick={() => setSearching(false)}
          >
            <X />
          </button>
        </div>
        <label className={styles.field}>
          Tên màn hình hoặc mã ADM
          <input
            ref={searchRef}
            value={find}
            onChange={(e) => setFind(e.target.value)}
            type="search"
          />
        </label>
        <div className={styles.searchResults}>
          {matching.length ? (
            matching.map((s) => (
              <a
                key={s.id}
                href={adminHref(s.id)}
                onClick={() => setSearching(false)}
              >
                <span>
                  {s.title}
                  <small>{s.requirements.join(" · ")}</small>
                </span>
                <ArrowRight size={18} />
              </a>
            ))
          ) : (
            <p>Không có chức năng phù hợp trong phạm vi truy cập.</p>
          )}
        </div>
      </dialog>
    </div>
  );
}
function useSummary(access: AdminAccess | undefined, dashboard: boolean) {
  const [data, setData] = useState<AdminSummary>(),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!access?.screens.length) {
      setData(undefined);
      setError("");
      return;
    }
    const ac = new AbortController();
    setError("");
    void adminRequest<AdminSummary>("/summary", { signal: ac.signal })
      .then((v) => {
        if (!ac.signal.aborted) setData(v);
      })
      .catch((e) => {
        if (!ac.signal.aborted) setError(e.message);
      });
    return () => ac.abort();
  }, [retry, access]);
  const previousDashboard = useRef(dashboard);
  useEffect(() => {
    if (dashboard && !previousDashboard.current && access)
      setRetry((n) => n + 1);
    previousDashboard.current = dashboard;
  }, [dashboard, access]);
  useEffect(() => {
    if (!access?.screens.length) return;
    const refresh = () => {
      if (!document.hidden) setRetry((n) => n + 1);
    };
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [access]);
  return { data, error, reload: () => setRetry((n) => n + 1) };
}
function Dashboard({ data, error, reload }: ReturnType<typeof useSummary>) {
  return (
    <>
      <section className={styles.welcome}>
        <h2>Chào mừng đến Admin Portal</h2>
        <p>Ưu tiên công việc cần xử lý và mở đúng hàng đợi được phân công.</p>
      </section>
      {error ? (
        <Notice retry={reload}>{error}</Notice>
      ) : !data ? (
        <p role="status">Đang tải hàng đợi…</p>
      ) : data.queues.length ? (
        <>
          <div className={styles.metrics}>
            {data.queues.map((q) => (
              <a
                href={adminHref(q.screen)}
                key={q.screen}
                className={styles.card}
              >
                <span>{q.label}</span>
                <strong>
                  {q.pending.toLocaleString("vi-VN")}
                  <small> / {q.total.toLocaleString("vi-VN")}</small>
                </strong>
                <span>
                  Cần xử lý / tổng hồ sơ
                  <ArrowRight size={18} />
                </span>
              </a>
            ))}
          </div>
          <section className={styles.card}>
            <h2>Hàng đợi cần xử lý</h2>
            {data.queues.filter((q) => q.pending > 0).length ? (
              data.queues
                .filter((q) => q.pending > 0)
                .map((q) => (
                  <a
                    className={styles.queueRow}
                    key={q.screen}
                    href={adminHref(q.screen)}
                  >
                    <span>{q.label}</span>
                    <strong>{q.pending}</strong>
                    <span className={styles.outline}>
                      Xử lý
                      <ArrowRight size={18} />
                    </span>
                  </a>
                ))
            ) : (
              <p>Không có hồ sơ cần xử lý trong các hàng đợi của bạn.</p>
            )}
            <p className={styles.muted}>Cập nhật {adminTime(data.at)}</p>
          </section>
        </>
      ) : (
        <section className={styles.card}>
          <h2>Không gian quản trị của bạn</h2>
          <p>
            Các màn được cấp quyền nằm trong menu. Chưa có hàng đợi cần tổng hợp
            cho nhóm quyền này.
          </p>
        </section>
      )}
    </>
  );
}
function Guide({ screens }: { screens: AdminScreen[] }) {
  return (
    <div className={styles.guide}>
      {adminGroups.map((g) => {
        const items = screens.filter((s) => s.group === g.id);
        return items.length ? (
          <section key={g.id} className={styles.card}>
            <h2>{g.label}</h2>
            {items.map((s) => (
              <a href={adminHref(s.id)} key={s.id}>
                {s.title}{" "}
                {s.adapter === "planned" && <small>Chưa triển khai</small>}
                <ChevronRight size={17} />
              </a>
            ))}
          </section>
        ) : null;
      })}
    </div>
  );
}
function AdminScreenBody({
  refresh,
  visible,
  screen,
  params,
  permissions,
}: {
  refresh: () => void;
  visible: AdminScreen[];
  screen: AdminScreen;
  params: URLSearchParams;
  permissions: string[];
}) {
  const a = screen.adapter;
  if (a === "cms")
    return (
      <CmsAdmin
        screen={screen}
        canManage={permissions.includes("admin.cms.manage")}
      />
    );
  if (a === "academy")
    return (
      <AcademyAdmin
        screen={screen}
        canManage={permissions.includes("admin.academy.manage")}
      />
    );
  if (a === "applications" || a === "products")
    return (
      <div className={styles.legacy}>
        <WorkspacePage mode="review" onReviewed={refresh} params={params} />
      </div>
    );
  if (a === "verification")
    return (
      <div className={styles.legacy}>
        <VerificationReview />
      </div>
    );
  if (a === "finance")
    return (
      <div className={styles.legacy}>
        <SellerFinance review />
      </div>
    );
  if (a === "fulfilment")
    return (
      <div className={styles.legacy}>
        <Fulfilment />
      </div>
    );
  if (a === "support")
    return (
      <div className={styles.legacy}>
        <WorkspacePage mode="support-admin" params={params} />
      </div>
    );
  if (a === "policies")
    return (
      <div className={styles.legacy}>
        <WorkspacePage mode="policy-admin" />
        <WorkspacePage mode="help-admin" />
      </div>
    );
  if (a === "table")
    return (
      <AdminDataTable
        refresh={refresh}
        visible={visible}
        params={params}
        screen={screen}
        permissions={permissions}
      />
    );
  if (a === "lab" || a === "preview")
    return <Practice key={screen.id} screen={screen} visible={visible} />;
  return <Notice>Không tìm thấy chức năng quản trị.</Notice>;
}
function AdminDataTable({
  screen,
  permissions,
  visible,
  params,
  refresh,
}: {
  refresh: () => void;
  visible: AdminScreen[];
  params: URLSearchParams;
  screen: AdminScreen;
  permissions: string[];
}) {
  const [q, setQ] = useState(""),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState(""),
    [page, setPage] = useState(1),
    [data, setData] = useState<AdminList>(),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [loading, setLoading] = useState(false),
    [row, setRow] = useState<Record<string, unknown>>(),
    [action, setAction] = useState(""),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false);
  const ref = params.get("ref"),
    productId = params.get("productId");
  const links = row ? recordLinks(screen.id, row, visible) : [];
  const modal = useRef<HTMLDialogElement>(null),
    request = useRef({ input: "", key: "" });
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(q);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [q]);
  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    setError("");
    void adminRequest<AdminList>(
      "/tables/" +
        screen.id +
        "?" +
        new URLSearchParams({
          q: query,
          status,
          page: String(page),
          ...(ref ? { ref } : {}),
          ...(productId ? { productId } : {}),
        }),
      { signal: ac.signal },
    )
      .then((v) => {
        if (!ac.signal.aborted) {
          setData(v);
          if (page > 1 && !v.items.length)
            setPage(Math.max(1, Math.ceil(v.total / v.size)));
        }
      })
      .catch((e) => {
        if (!ac.signal.aborted) {
          setData(undefined);
          setError(e.message);
        }
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [screen.id, query, status, page, retry, ref, productId]);
  useEffect(() => {
    if (row) modal.current?.showModal();
    else modal.current?.close();
  }, [row]);
  function exportCsv() {
    if (!data) return;
    const csv =
      "\ufeff" +
      [
        data.columns.map((c) => csvCell(c.label)).join(","),
        ...data.items.map((r) =>
          data.columns
            .map((c) =>
              csvCell(
                c.key === "rules"
                  ? categorySummary(r[c.key], true)
                  : (assessmentSummary(c.key, r[c.key]) ?? r[c.key]),
              ),
            )
            .join(","),
        ),
      ].join("\r\n");
    const u = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = u;
    a.download = screen.id + "-trang-" + page + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  }
  async function decision(e: FormEvent) {
    e.preventDefault();
    if (!row || busy) return;
    setBusy(true);
    setError("");
    const input = JSON.stringify({
      id: row.id,
      action,
      expectedStatus: row.status,
      reason,
    });
    if (request.current.input !== input)
      request.current = { input, key: crypto.randomUUID() };
    try {
      await adminRequest("/accounts/" + row.id + "/status", {
        method: "POST",
        body: JSON.stringify({
          action,
          expectedStatus: row.status,
          reason,
          requestKey: request.current.key,
        }),
      });
      setRow(undefined);
      setRetry((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <CasePanel
        screen={screen.id}
        permissions={permissions}
        done={() => {
          refresh();
          setRetry((n) => n + 1);
        }}
      />
      <AdminCreate
        screen={screen.id}
        permissions={permissions}
        done={() => setRetry((n) => n + 1)}
      />
      <section className={styles.card}>
        {(ref || productId) && (
          <div className={styles.links}>
            <strong>Đang lọc theo mã liên kết</strong>
            <span>{ref || productId}</span>
            <a href={adminHref(screen.id)}>Xem tất cả</a>
          </div>
        )}
        <div className={styles.filters}>
          <label className={styles.field}>
            Tìm kiếm
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Nhập mã hoặc tên…"
            />
          </label>
          <label className={styles.field}>
            Trạng thái
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả trạng thái</option>
              {data?.statuses.map((s) => (
                <option key={s} value={s}>
                  {labelStatus[s] ?? s}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => {
              setQ("");
              setQuery("");
              setStatus("");
              setPage(1);
            }}
          >
            Xóa bộ lọc
          </button>
          {screen.id !== "permissions" && (
            <button
              onClick={exportCsv}
              disabled={!data?.items.length || loading}
            >
              Xuất trang CSV
            </button>
          )}
        </div>
      </section>
      {error && <Notice retry={() => setRetry((n) => n + 1)}>{error}</Notice>}
      <section className={styles.card} aria-busy={loading}>
        <div className={styles.tableTitle}>
          <h2>{screen.title}</h2>
          <span aria-live="polite">
            {loading
              ? "Đang tải…"
              : data
                ? data.total.toLocaleString("vi-VN") + " bản ghi"
                : ""}
          </span>
        </div>
        {data && data.items.length ? (
          <>
            <div
              className={styles.tableScroll}
              tabIndex={0}
              role="region"
              aria-label={"Danh sách " + screen.title}
            >
              <table>
                <thead>
                  <tr>
                    {data.columns.map((c) => (
                      <th key={c.key} scope="col">
                        {c.label}
                      </th>
                    ))}
                    <th scope="col">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((r) => (
                    <tr key={String(r.id)}>
                      {data.columns.map((c) => (
                        <td key={c.key}>
                          {c.key === "status" ? (
                            <span
                              className={styles.badge}
                              data-status={String(r[c.key])}
                            >
                              {display(r[c.key], c.key)}
                            </span>
                          ) : typeof r[c.key] === "string" &&
                            /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(
                              String(r[c.key]),
                            ) ? (
                            <span
                              className={styles.identifier}
                              title={String(r[c.key])}
                            >
                              {String(r[c.key]).slice(0, 8)}…
                              {String(r[c.key]).slice(-4)}
                            </span>
                          ) : (
                            display(r[c.key], c.key)
                          )}
                        </td>
                      ))}
                      <td>
                        <button
                          onClick={() => {
                            setRow(r);
                            setAction("");
                            setReason("");
                          }}
                        >
                          Chi tiết
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className={styles.pagination} aria-label="Phân trang">
              <span>
                Trang {page} / {Math.max(1, Math.ceil(data.total / data.size))}
              </span>
              <button
                disabled={page <= 1 || loading}
                aria-label="Trang trước"
                onClick={() => setPage((p) => p - 1)}
              >
                <ArrowLeft size={18} />
              </button>
              <button
                disabled={page * data.size >= data.total || loading}
                aria-label="Trang sau"
                onClick={() => setPage((p) => p + 1)}
              >
                <ArrowRight size={18} />
              </button>
            </nav>
          </>
        ) : !loading && !error ? (
          <div className={styles.empty}>
            <Search size={32} />
            <h3>Chưa có kết quả phù hợp</h3>
            <p>Thử thay đổi điều kiện tìm kiếm hoặc xóa bộ lọc.</p>
            <button
              onClick={() => {
                setQ("");
                setQuery("");
                setStatus("");
                setPage(1);
              }}
            >
              Xóa bộ lọc
            </button>
          </div>
        ) : loading ? (
          <p role="status">Đang tải dữ liệu…</p>
        ) : null}
      </section>
      <dialog
        className={styles.dialog}
        ref={modal}
        onClose={() => setRow(undefined)}
        onCancel={(e) => {
          if (busy) e.preventDefault();
          else setRow(undefined);
        }}
        aria-labelledby="admin-detail-title"
      >
        <div className={styles.dialogHead}>
          <h2 id="admin-detail-title">
            Chi tiết {screen.title.toLocaleLowerCase("vi")}
          </h2>
          <button
            aria-label="Đóng chi tiết"
            disabled={busy}
            onClick={() => setRow(undefined)}
          >
            <X />
          </button>
        </div>
        {row && (
          <>
            <dl className={styles.details}>
              {data?.columns.map((c) => (
                <div key={c.key}>
                  <dt>{c.label}</dt>
                  <dd>{display(row[c.key], c.key, true)}</dd>
                </div>
              ))}
            </dl>
            <fieldset disabled={busy} className={styles.actionGroup}>
              {screen.id === "taxonomy" &&
                permissions.includes("admin.catalog.manage") &&
                (validRules(row.rules) ? (
                  <details>
                    <summary>Chỉnh sửa danh mục</summary>
                    <CategoryForm
                      row={row}
                      busyChanged={setBusy}
                      done={() => {
                        refresh();
                        setRow(undefined);
                        setRetry((n) => n + 1);
                      }}
                    />
                  </details>
                ) : (
                  <p role="alert">
                    Không thể sửa khi chưa đọc được cấu hình danh mục.
                  </p>
                ))}
              {links.length > 0 && !busy && (
                <nav className={styles.links} aria-label="Hồ sơ liên quan">
                  <strong>Cùng hồ sơ</strong>
                  {links.map((link) => (
                    <a
                      key={link.href}
                      href={link.href}
                      onClick={() => setRow(undefined)}
                    >
                      {link.title}
                    </a>
                  ))}
                </nav>
              )}
              {screen.id === "buyers" &&
                permissions.includes("account.manage") &&
                row.id !== currentAccount()?.id &&
                ["active", "locked"].includes(String(row.status)) && (
                  <form
                    onSubmit={(e) => void decision(e)}
                    className={styles.command}
                  >
                    <h3>Cập nhật trạng thái truy cập</h3>
                    <label className={styles.field}>
                      Thao tác
                      <select
                        required
                        value={action}
                        onChange={(e) => setAction(e.target.value)}
                      >
                        <option value="">Chọn thao tác</option>
                        <option
                          value={row.status === "active" ? "lock" : "activate"}
                        >
                          {row.status === "active"
                            ? "Tạm khóa tài khoản"
                            : "Kích hoạt tài khoản"}
                        </option>
                      </select>
                    </label>
                    <label className={styles.field}>
                      Lý do xử lý
                      <textarea
                        required
                        minLength={10}
                        maxLength={1000}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                      />
                    </label>
                    {error && <Notice>{error}</Notice>}
                    <button className="cta" disabled={busy}>
                      {busy ? "Đang lưu…" : "Xác nhận thay đổi"}
                    </button>
                  </form>
                )}
              <CasePanel
                screen={screen.id}
                row={row as CaseRow}
                permissions={permissions}
                busyChanged={setBusy}
                done={() => {
                  refresh();
                  setRow(undefined);
                  setRetry((n) => n + 1);
                }}
              />
              <AdminWorkflow
                screen={
                  ["b2b-assessments", "capability-review"].includes(screen.id)
                    ? "b2b-app"
                    : screen.id
                }
                row={row}
                permissions={permissions}
                busyChanged={setBusy}
                done={() => {
                  refresh();
                  setRow(undefined);
                  setRetry((n) => n + 1);
                }}
              />
            </fieldset>
          </>
        )}
      </dialog>
    </>
  );
}
