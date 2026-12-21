"use client";
import { useEffect, useId, useRef, useState } from "react";
import {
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
import SellerBusiness from "@/features/workspace/SellerBusiness";
import SellerDelegations from "@/features/workspace/SellerDelegations";
import SellerVerification from "@/features/verification/SellerVerification";
import SellerCases from "@/features/account/SellerCases";
import { SellerOrders } from "@/features/fulfilment/Fulfilment";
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
      { id: "orders", label: "Đơn hàng & giao nhận", Icon: ClipboardList },
    ],
  },
  {
    label: "Quản trị kinh doanh",
    items: [
      { id: "finance", label: "Tài chính", Icon: Wallet },
      { id: "claims", label: "Xác minh & đồng thuận", Icon: ShieldCheck },
      { id: "onboarding", label: "Hồ sơ bán hàng", Icon: FileCheck2 },
    ],
  },
  {
    label: "Hỗ trợ & kết nối",
    items: [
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
  const chooser = useRef<HTMLDialogElement>(null),
    drawer = useRef<HTMLDialogElement>(null),
    content = useRef<HTMLElement>(null);
  const title = useId();
  const [query, setQuery] = useState(""),
    [subject, setSubject] = useState("all"),
    [pending, setPending] = useState<{
      shop: SellerShop;
      section: SellerSection;
    }>();
  const previousSection = useRef(section);
  const visible = caps.shops.filter(
    (s) =>
      (subject === "all" || s.subjectType === subject) &&
      s.name
        .toLocaleLowerCase("vi")
        .includes(query.trim().toLocaleLowerCase("vi")),
  );
  function navigate(next: SellerSection) {
    if (!shop) return;
    if (next === section) {
      drawer.current?.close();
      return;
    }
    if (content.current?.querySelector('[data-seller-unsaved="true"]')) {
      setPending({ shop, section: next });
      chooser.current?.showModal();
      return;
    }
    drawer.current?.close();
    go(sellerHref(shop.id, next));
  }
  function choose(next: SellerShop) {
    if (!caps.shops.some((s) => s.id === next.id)) return;
    if (next.id === shop?.id) {
      chooser.current?.close();
      return;
    }
    if (content.current?.querySelector('[data-seller-unsaved="true"]')) {
      setPending({ shop: next, section: "overview" });
      return;
    }
    switchTo(next);
  }
  function switchTo(next: SellerShop, nextSection: SellerSection = "overview") {
    chooser.current?.close();
    drawer.current?.close();
    go(sellerHref(next.id, nextSection));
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
      <img src="/logo.svg" alt="enab. Trang chủ" />
      <span>Seller Hub</span>
    </a>
  );
  const storeButton = (
    <button
      type="button"
      className={styles.storeTrigger}
      onClick={() => chooser.current?.showModal()}
      aria-haspopup="dialog"
    >
      <span className={styles.storeIcon}>
        <Store size={23} aria-hidden="true" />
      </span>
      <span className={styles.storeName}>
        <strong>{shop?.name ?? "Chọn gian hàng"}</strong>
        <small>
          {shop
            ? sellerSubject(shop.subjectType)
            : "Gian hàng được phép quản lý"}
        </small>
      </span>
      <ChevronDown size={18} aria-hidden="true" />
    </button>
  );
  const nav = (mobile = false) => (
    <nav
      aria-label={
        mobile ? "Điều hướng Seller Hub thu gọn" : "Điều hướng Seller Hub"
      }
      className={styles.nav}
    >
      {groups.map((g) => (
        <div className={styles.navGroup} key={g.label}>
          <p>{g.label}</p>
          {g.items.map(({ id, label, Icon }) => (
            <button
              type="button"
              key={id}
              disabled={!shop}
              aria-current={section === id ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{label}</span>
              {section === id && <ChevronRight size={16} aria-hidden="true" />}
            </button>
          ))}
        </div>
      ))}
      <div className={styles.navGroup}>
        <a href="/messages">
          <MessageCircle size={20} aria-hidden="true" />
          Tin nhắn
        </a>
        <a href="/business?view=inbox">
          <FileText size={20} aria-hidden="true" />
          Yêu cầu báo giá
        </a>
      </div>
    </nav>
  );
  return (
    <div className={styles.hub}>
      <a className="skip" href="#seller-content">
        Bỏ qua điều hướng Seller Hub
      </a>
      <aside className={styles.rail}>
        {brand}
        {storeButton}
        {nav()}
        <div className={styles.railFoot}>
          <button type="button" onClick={openAccess}>
            <Accessibility size={20} />
            Tùy chọn trợ năng
          </button>
          <a href="/">
            <ArrowLeft size={18} />
            Về Marketplace
          </a>
        </div>
      </aside>
      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <button
            type="button"
            className={`${styles.iconButton} ${styles.mobileOnly}`}
            aria-label="Mở điều hướng Seller Hub"
            onClick={() => drawer.current?.showModal()}
          >
            <Menu size={24} />
          </button>
          <nav aria-label="Đường dẫn Seller Hub" className={styles.breadcrumb}>
            <button
              type="button"
              disabled={!shop}
              onClick={() => navigate("overview")}
            >
              Seller Hub
            </button>
            <ChevronRight size={15} />
            <span>{names[section]}</span>
          </nav>
          <div className={styles.topActions}>
            <a
              className={styles.iconButton}
              href="/messages"
              aria-label="Tin nhắn"
            >
              <MessageCircle size={21} />
            </a>
            <a
              className={styles.iconButton}
              href="/notifications"
              aria-label="Thông báo"
            >
              <Bell size={21} />
            </a>
            <button
              type="button"
              className={styles.iconButton}
              aria-label="Tùy chọn trợ năng"
              onClick={openAccess}
            >
              <Accessibility size={21} />
            </button>
            <a
              className={styles.account}
              href="/account"
              aria-label="Tài khoản của tôi"
            >
              <span>
                <AccountMenuAvatar />
              </span>
              <strong>{user.displayName || "Tài khoản"}</strong>
            </a>
          </div>
        </header>
        <main
          ref={content}
          className={styles.content}
          id="seller-content"
          tabIndex={-1}
        >
          {invalid || !shop ? (
            <section className={styles.empty}>
              <ShieldCheck size={36} />
              <h1>Không thể mở gian hàng này</h1>
              <p>
                Chọn một gian hàng trong danh sách bạn được phép quản lý để tiếp
                tục.
              </p>
              <button
                type="button"
                className={styles.primary}
                onClick={() => chooser.current?.showModal()}
              >
                Chọn gian hàng
              </button>
            </section>
          ) : (
            <div key={section}>
              {section === "overview" && <SellerOverview shop={shop} go={go} />}
              {(["products", "shop", "onboarding"] as string[]).includes(
                section,
              ) && (
                <SellerManagement
                  role="seller"
                  caps={caps}
                  view={section as "products" | "shop" | "onboarding"}
                  applicationId={shop.applicationId}
                  shopId={shop.id}
                  focus={params.get("focus")}
                />
              )}
              {section === "orders" && <SellerOrders shopId={shop.id} />}
              {section === "finance" && <SellerBusiness shopId={shop.id} />}
              {section === "claims" && <SellerVerification shopId={shop.id} />}
              {section === "service" && <SellerCases shopId={shop.id} />}
              {section === "helper" && <SellerDelegations shopId={shop.id} />}
            </div>
          )}
          <footer className={styles.contentFoot}>
            <span>enab. Seller Hub</span>
            <a href="/support">Liên hệ hỗ trợ</a>
            <a href="/help">Trung tâm trợ giúp</a>
          </footer>
        </main>
      </div>
      <dialog
        ref={drawer}
        className={styles.drawer}
        aria-label="Điều hướng Seller Hub"
      >
        <div className={styles.dialogHead}>
          {brand}
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Đóng điều hướng"
            onClick={() => drawer.current?.close()}
          >
            <X />
          </button>
        </div>
        {storeButton}
        {nav(true)}
        <div className={styles.railFoot}>
          <a href="/">
            <ArrowLeft size={18} />
            Về Marketplace
          </a>
        </div>
      </dialog>
      <dialog
        ref={chooser}
        className={styles.chooser}
        aria-labelledby={title}
        onClose={() => {
          setQuery("");
          setSubject("all");
          setPending(undefined);
        }}
      >
        <div className={styles.dialogHead}>
          <div>
            <h2 id={title}>
              {pending ? "Thay đổi chưa lưu" : "Chọn gian hàng"}
            </h2>
            <p>
              {pending
                ? "Kiểm tra nội dung đang chỉnh sửa trước khi tiếp tục."
                : "Tiếp tục với gian hàng cá nhân hoặc doanh nghiệp của bạn."}
            </p>
          </div>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Đóng chọn gian hàng"
            onClick={() => chooser.current?.close()}
          >
            <X />
          </button>
        </div>
        {pending ? (
          <section className={styles.switchConfirm}>
            <h3>
              {pending.shop.id === shop?.id
                ? "Rời màn hình hiện tại?"
                : `Chuyển sang ${pending.shop.name}?`}
            </h3>
            <p>
              Màn hình hiện tại có thay đổi chưa lưu. Quay lại để lưu, hoặc
              chuyển và bỏ phần chưa lưu trên màn hình này.
            </p>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => chooser.current?.close()}
              >
                Quay lại
              </button>
              <button
                type="button"
                className={styles.primary}
                onClick={() => switchTo(pending.shop, pending.section)}
              >
                {pending.shop.id === shop?.id
                  ? "Rời màn hình"
                  : "Chuyển gian hàng"}
              </button>
            </div>
          </section>
        ) : (
          <>
            <div className={styles.shopFilters}>
              <label>
                <span className={styles.srOnly}>Tìm gian hàng</span>
                <Search size={19} />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm theo tên gian hàng"
                />
              </label>
              <label>
                <span className={styles.srOnly}>Loại chủ thể</span>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                >
                  <option value="all">Tất cả chủ thể</option>
                  <option value="individual">Cá nhân</option>
                  <option value="organization">Tổ chức / doanh nghiệp</option>
                  <option value="representative">Đại diện hợp pháp</option>
                </select>
              </label>
            </div>
            <ul className={styles.shopList}>
              {visible.map((s) => (
                <li key={s.id}>
                  <span className={styles.storeIcon}>
                    {s.subjectType === "organization" ? (
                      <Building2 size={24} />
                    ) : (
                      <Store size={24} />
                    )}
                  </span>
                  <div>
                    <strong>{s.name}</strong>
                    <p>{sellerSubject(s.subjectType)}</p>
                    <small>Mã gian hàng: {s.id}</small>
                  </div>
                  <button
                    type="button"
                    className={styles.secondary}
                    disabled={s.id === shop?.id}
                    aria-current={s.id === shop?.id ? "true" : undefined}
                    onClick={() => choose(s)}
                  >
                    {s.id === shop?.id ? (
                      <Check size={19} />
                    ) : (
                      <Store size={19} />
                    )}
                    {s.id === shop?.id ? "Đang chọn" : "Chuyển"}
                  </button>
                </li>
              ))}
            </ul>
            {!visible.length && (
              <p className={styles.noResults}>
                Không có gian hàng phù hợp. Thử tên hoặc loại chủ thể khác.
              </p>
            )}
          </>
        )}
        <div className={styles.dialogFoot}>
          <p>
            {pending
              ? "Phần đã lưu trên hệ thống vẫn được giữ lại."
              : "Chỉ hiển thị gian hàng có quyền bán còn hiệu lực."}
          </p>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => chooser.current?.close()}
          >
            Đóng
          </button>
        </div>
      </dialog>
    </div>
  );
}
