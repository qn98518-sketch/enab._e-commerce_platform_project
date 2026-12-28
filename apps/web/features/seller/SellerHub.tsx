"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useId, useRef, useState } from "react";
import {
  Warehouse,
  Truck,
  Users,
  TrendingUp,
  Settings,
  CircleHelp,
  Accessibility,
  ArrowLeft,
  Bell,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  FileText,
  Handshake,
  LayoutDashboard,
  Menu,
  MessageCircle,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  Wallet,
  X,
} from "lucide-react";
import type { Account } from "@/lib/auth/session";
import AccountMenuAvatar from "@/features/account/AccountAvatar";
import type { WorkspaceCapabilities } from "@enab/shared/workspace";
import SellerManagement from "@/features/workspace/SellerManagement";
import SellerOperations from "./SellerOperations";
import { useSellerSimple } from "@/features/workspace/useSellerSimple";
import { sellerToolsRequest } from "@/features/workspace/api";
import { SwitchAccount } from "./SellerAccountActions";
import { onNoticeCount } from "@/features/portals/notice-count";
import SellerOverview from "./SellerOverview";
import {
  sellerHref,
  sellerSubject,
  type SellerSection,
  type SellerShop,
} from "./sellerHubModel";
import styles from "./seller-hub.module.css";

const groups = [
  {
    label: "Vận hành",
    items: [
      { id: "overview", label: "Tổng quan", Icon: LayoutDashboard },
      { id: "shop", label: "Quản lý gian hàng", Icon: Store },
      { id: "products", label: "Quản lý sản phẩm", Icon: Package },
      { id: "inventory", label: "Tồn kho & công suất", Icon: Warehouse },
      { id: "orders", label: "Quản lý đơn hàng", Icon: ClipboardList },
      { id: "shipping", label: "Giao nhận", Icon: Truck },
      { id: "customers", label: "Khách hàng", Icon: Users },
    ],
  },
  {
    label: "Quản trị kinh doanh",
    items: [
      { id: "finance", label: "Tài chính", Icon: Wallet },
      { id: "claims", label: "Xác minh & đồng thuận", Icon: ShieldCheck },
      { id: "growth", label: "Phát triển kinh doanh", Icon: TrendingUp },
      { id: "business", label: "Business B2B", Icon: Building2 },
    ],
  },
  {
    label: "Hỗ trợ & tài khoản",
    items: [
      { id: "support", label: "Hỗ trợ & trợ năng", Icon: CircleHelp },
      { id: "settings", label: "Cài đặt", Icon: Settings },
      { id: "onboarding", label: "Hồ sơ bán hàng", Icon: FileCheck2 },
      { id: "service", label: "Hậu mãi & thông báo", Icon: ShoppingBag },
      { id: "helper", label: "Ủy quyền nháp", Icon: Handshake },
    ],
  },
] as const;
const names = Object.fromEntries(
  groups.flatMap((g) => g.items.map((i) => [i.id, i.label])),
);
type Caps = WorkspaceCapabilities & { payoutConfigured: boolean };
export default function SellerHub({
  user,
  caps,
  shop,
  invalid,
  section,
  params,
  go,
  openAccess,
}: {
  user: Account;
  caps: Caps;
  shop?: SellerShop;
  invalid: boolean;
  section: SellerSection;
  params: URLSearchParams;
  go: (url: string) => void;
  openAccess: () => void;
}) {
  const ui = useTranslation();
  const chooser = useRef<HTMLDialogElement>(null),
    drawer = useRef<HTMLDialogElement>(null),
    content = useRef<HTMLElement>(null);
  const title = useId();
  const { simple, busy, setSimple } = useSellerSimple(!!shop);
  const [keyword, search] = useState(""),
    [warning, warn] = useState(""),
    [info, setInfo] = useState<{
      logo?: string;
      notices: number;
      status: string;
    }>();
  const box = useRef<HTMLInputElement>(null);
  const normalize = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replaceAll("đ", "d")
      .trim();
  const matches = groups
    .flatMap((g) => g.items.map((i) => ({ ...i })))
    .filter((i) =>
      normalize(
        i.label + " " + ui(i.label) +
          " " +
          ((
            {
              settings: "ngôn ngữ tiếng việt english language",
              growth: "mã ưu đãi thống kê",
              customers: "đánh giá mẫu trả lời",
              finance: "chi phí đối soát",
              products: "thêm sản phẩm",
              orders: "đóng gói xác nhận",
            } as Record<string, string>
          )[i.id] ?? ""),
      ).includes(normalize(keyword)),
    );
  useEffect(() => {
    if (!shop) return;
    let live = true;
    function refresh() {
      void sellerToolsRequest<NonNullable<typeof info>>(
        "/header?shopId=" + shop!.id,
      )
        .then((v) => {
          if (live) setInfo(v);
        })
        .catch(() => {
          if (live) setInfo(undefined);
        });
    }
    const stop = onNoticeCount((count) => {
      if (count !== undefined)
        setInfo((old) => old && { ...old, notices: count });
    });
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, 60000);
    function key(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        !document.querySelector("dialog[open]") &&
        !(e.target as HTMLElement)?.closest(
          "input,textarea,select,[contenteditable]",
        )
      ) {
        e.preventDefault();
        box.current?.focus();
      }
    }
    window.addEventListener("keydown", key);
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      stop();
      clearInterval(timer);
      window.removeEventListener("keydown", key);
      window.removeEventListener("focus", refresh);
    };
  }, [shop?.id, section]);
  const toggle = (
    <button
      type="button"
      disabled={busy}
      aria-pressed={simple}
      onClick={() => {
        warn("");
        void setSimple(!simple).catch(() =>
          warn("Chưa lưu được chế độ đơn giản."),
        );
      }}
    >
      <Accessibility size={18} />
      {ui("Chế độ đơn giản")} {simple && <Check size={16} />}
    </button>
  );
  const [pending, setPending] = useState<SellerSection>();
  const previousSection = useRef(section);
  function navigate(next: SellerSection) {
    search("");
    if (!shop) return;
    if (next === section) {
      drawer.current?.close();
      return;
    }
    if (content.current?.querySelector('[data-seller-unsaved="true"]')) {
      setPending(next);
      chooser.current?.showModal();
      return;
    }
    drawer.current?.close();
    go(
      sellerHref(shop.id, next) +
        (next === "shipping" ? "&queue=delivery" : ""),
    );
  }
  useEffect(() => {
    if (previousSection.current !== section) {
      previousSection.current = section;
      const h = content.current?.querySelector("h1");
      if (h) {
        h.tabIndex = -1;
        h.focus({ preventScroll: true });
      }
    }
  }, [section]);
  const brand = (
    <a className={styles.brand} href="/">
      <img src="/logo.svg" alt={ui("enab. Trang chủ")} />
      <span>Seller Hub</span>
    </a>
  );
  const storeButton = (
    <button
      type="button"
      className={styles.storeTrigger}
      aria-label={ui("Chuyển tài khoản ·") + " " + (shop?.name ?? user.displayName)}
      onClick={() => chooser.current?.showModal()}
      aria-haspopup="dialog"
    >
      <span className={styles.storeIcon}>
        {info?.logo ? (
          <img src={info.logo} alt="" />
        ) : (
          shop?.name.slice(0, 2).toUpperCase() || (
            <Store size={23} aria-hidden="true" />
          )
        )}
      </span>
      <span className={styles.storeName}>
        <strong>{shop ? ui(shop.name) : ui("Chuyển tài khoản")}</strong>
        <small>
          {shop
            ? info?.status === "active"
              ? ui("● Đang hoạt động")
              : ui(sellerSubject(shop.subjectType))
            : ui("Đăng nhập tài khoản khác")}
        </small>
      </span>
      <ChevronDown size={18} aria-hidden="true" />
    </button>
  );
  const nav = (mobile = false) => (
    <nav
      aria-label={
        mobile ? ui("Điều hướng Seller Hub thu gọn") : ui("Điều hướng Seller Hub")
      }
      className={styles.nav}
    >
      {groups.map((g) => (
        <div className={styles.navGroup} key={g.label}>
          <p>{ui(g.label)}</p>
          {g.items.map(({ id, label, Icon }) => (
            <button
              type="button"
              key={id}
              disabled={!shop}
              aria-current={section === id ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{ui(label)}</span>
              {section === id && <ChevronRight size={16} aria-hidden="true" />}
            </button>
          ))}
        </div>
      ))}
      <div className={styles.navGroup}>
        <a href="/messages">
          <MessageCircle size={20} aria-hidden="true" />
          {ui("Tin nhắn")}
        </a>
        <a href="/business?view=inbox">
          <FileText size={20} aria-hidden="true" />
          {ui("Yêu cầu báo giá")}
        </a>
      </div>
    </nav>
  );
  return (
    <div className={styles.hub} data-simple={simple}>
      <a className="skip" href="#seller-content">
        {ui("Bỏ qua điều hướng Seller Hub")}
      </a>
      <aside className={styles.rail}>
        {brand}
        {storeButton}
        {nav()}
        <div className={styles.railFoot}>
          {toggle}
          <a href="/">
            <ArrowLeft size={18} />
            {ui("Về Marketplace")}
          </a>
        </div>
      </aside>
      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <button
            type="button"
            className={`${styles.iconButton} ${styles.mobileOnly}`}
            aria-label={ui("Mở điều hướng Seller Hub")}
            onClick={() => drawer.current?.showModal()}
          >
            <Menu size={24} />
          </button>
          <nav aria-label={ui("Đường dẫn Seller Hub")} className={styles.breadcrumb}>
            <button
              type="button"
              disabled={!shop}
              onClick={() => navigate("overview")}
            >
              Seller Hub
            </button>
            <ChevronRight size={15} />
            <span>{ui(names[section])}</span>
          </nav>
          <div
            className={styles.lookup}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) search("");
            }}
          >
            <Search size={17} />
            <input
              type="search"
              ref={box}
              disabled={!shop}
              value={keyword}
              placeholder={ui("Tìm chức năng")}
              aria-label={ui("Tìm chức năng")}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") search("");
                if (e.key === "Enter" && matches[0]) navigate(matches[0].id);
              }}
            />
            <kbd>/</kbd>
            {keyword.trim() && (
              <div className={styles.popup}>
                {matches.map((i) => (
                  <button key={i.id} onClick={() => navigate(i.id)}>
                    {ui(i.label)}
                  </button>
                ))}
                {!matches.length && <p>{ui("Không tìm thấy chức năng.")}</p>}
              </div>
            )}
          </div>
          <div className={styles.topActions}>
            <a
              className={styles.iconButton}
              href="/messages"
              aria-label={ui("Tin nhắn")}
            >
              <MessageCircle size={21} />
            </a>
            <a
              className={styles.iconButton}
              href="/messages?tab=notifications"
              aria-label={
                info ? ui("Thông báo chưa đọc:") + " " + info.notices : ui("Thông báo")
              }
            >
              <Bell size={21} />
              {info && <b className={styles.counter}>{info.notices}</b>}
            </a>
            <details
              className={styles.dropdown}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget))
                  e.currentTarget.open = false;
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") e.currentTarget.open = false;
              }}
            >
              <summary
                className={styles.account}
                aria-label={ui("Tài khoản của tôi")}
              >
                <span>
                  <AccountMenuAvatar />
                </span>
                <strong>{user.displayName || ui("Tài khoản")}</strong>
                <ChevronDown size={16} />
              </summary>
              <div className={styles.popup}>
                <a href="/account">{ui("Tài khoản của tôi")}</a>
                <a href="/account?view=preferences">{ui("Cài đặt thông báo")}</a>
                <button onClick={() => chooser.current?.showModal()}>
                  {ui("Chuyển tài khoản")}
                </button>
                <a href="/">{ui("Về Marketplace")}</a>
              </div>
            </details>
          </div>
        </header>
        <main
          ref={content}
          className={styles.content}
          id="seller-content"
          tabIndex={-1}
        >
          {warning && <p role="alert">{warning}</p>}
          {invalid || !shop ? (
            <section className={styles.empty}>
              <ShieldCheck size={36} />
              <h1>{ui("Không thể mở gian hàng này")}</h1>
              <a href="/seller">{ui("Mở Seller Hub của tôi")}</a>
              <p>
                {ui("Hãy mở Seller Hub bằng hồ sơ của bạn hoặc đăng nhập tài khoản khác.")}
              </p>
              <button
                type="button"
                className={styles.primary}
                onClick={() => chooser.current?.showModal()}
              >
                {ui("Chuyển tài khoản")}
              </button>
            </section>
          ) : (
            <div key={section} className={styles.section}>
              {section === "overview" && (
                <SellerOverview
                  shop={shop}
                  go={go}
                  seller={user.displayName || shop.name}
                  simple={simple}
                  section={section}
                  params={params}
                />
              )}
              {(section==="products"||section==="shop") && (
                <SellerManagement
                  role="seller"
                  caps={caps}
                  view={section as "products" | "shop" | "onboarding"}
                  applicationId={shop.applicationId}
                  shopId={shop.id}
                  focus={params.get("focus")}
                />
              )}
              {section!=="overview"&&section!=="shop"&&section!=="products"&&<SellerOperations {...{user,caps,shop,section,params,go,openAccess,toggle,simple}} name={names[section]}/>}
            </div>
          )}
          <footer className={styles.contentFoot}>
            <span>enab. Seller Hub</span>
            <a href="/support">{ui("Liên hệ hỗ trợ")}</a>
            <a href="/help">{ui("Trung tâm trợ giúp")}</a>
          </footer>
        </main>
      </div>
      <a className={styles.helpFloat} href="/support" aria-label={ui("Hỗ trợ nhanh")}>
        <CircleHelp />
      </a>
      <dialog
        ref={drawer}
        className={styles.drawer}
        aria-label={ui("Điều hướng Seller Hub")}
      >
        <div className={styles.dialogHead}>
          {brand}
          <button
            type="button"
            className={styles.iconButton}
            aria-label={ui("Đóng điều hướng")}
            onClick={() => drawer.current?.close()}
          >
            <X />
          </button>
        </div>
        {storeButton}
        {nav(true)}
        {toggle}
        <div className={styles.railFoot}>
          <a href="/">
            <ArrowLeft size={18} />
            {ui("Về Marketplace")}
          </a>
        </div>
      </dialog>
      <dialog
        ref={chooser}
        className={styles.chooser}
        aria-labelledby={title}
        onClose={() => {
          setPending(undefined);
        }}
      >
        <div className={styles.dialogHead}>
          <div>
            <h2 id={title}>
              {pending ? ui("Thay đổi chưa lưu") : ui("Chuyển tài khoản")}
            </h2>
            <p>
              {pending
                ? ui("Kiểm tra nội dung đang chỉnh sửa trước khi tiếp tục.")
                : ui("Chọn tài khoản đã đăng nhập trên trình duyệt này.")}
            </p>
          </div>
          <button
            type="button"
            className={styles.iconButton}
            aria-label={ui("Đóng hộp thoại")}
            onClick={() => chooser.current?.close()}
          >
            <X />
          </button>
        </div>
        {pending ? (
          <section className={styles.switchConfirm}>
            <h3>{ui("Rời màn hình hiện tại?")}</h3>
            <p>
              {ui("Màn hình hiện tại có thay đổi chưa lưu. Quay lại để lưu, hoặc chuyển và bỏ phần chưa lưu trên màn hình này.")}
            </p>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => chooser.current?.close()}
              >
                {ui("Quay lại")}
              </button>
              <button
                type="button"
                className={styles.primary}
                onClick={() => {
                  chooser.current?.close();
                  drawer.current?.close();
                  if (shop)
                    go(
                      sellerHref(shop.id, pending) +
                        (pending === "shipping" ? "&queue=delivery" : ""),
                    );
                }}
              >
                {ui("Rời màn hình")}
              </button>
            </div>
          </section>
        ) : (
          <SwitchAccount user={user} shop={shop} />
        )}
        <div className={styles.dialogFoot}>
          <p>
            {pending
              ? ui("Phần đã lưu trên hệ thống vẫn được giữ lại.")
              : ui("Việc chuyển tài khoản áp dụng cho các thẻ enab đang mở.")}
          </p>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => chooser.current?.close()}
          >
            {ui("Đóng")}
          </button>
        </div>
      </dialog>
    </div>
  );
}
