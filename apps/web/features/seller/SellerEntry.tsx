"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  FileCheck2,
  GraduationCap,
  LifeBuoy,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";
import type { Product } from "@/features/catalog/model";
import {
  currentAccount,
  sessionChanged,
  syncAccount,
  type Account,
} from "@/lib/auth/session";
import AccountMenuAvatar from "@/features/account/AccountAvatar";
import type { WorkspaceCapabilities } from "@enab/shared/workspace";
import WorkspacePage from "@/features/workspace/WorkspacePage";
import SellerDelegations from "@/features/workspace/SellerDelegations";
import { workspaceRequest } from "@/features/workspace/api";
import { SwitchAccount } from "./SellerAccountActions";
import SellerHub from "./SellerHub";
import "@/features/workspace/workspace.css";
import { sellerSection, sellerShop } from "./sellerHubModel";
import styles from "./seller-hub.module.css";
import { accountReturnTo } from "@/lib/auth/account-return";

// Resolve a restored session before deciding to send a visitor to sign-in.
// Cached/current users keep the existing scoped capability checks in SellerEntry.
function SellerSignIn({ destination }: { destination: string }) {
  const ui = useTranslation();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    setError("");
    void syncAccount()
      .then((account) => {
        if (!live || account) return;
        window.location.replace(
          "/account?" +
            new URLSearchParams({
              view: "signin",
              reason: "workspace",
              next: destination,
            }),
        );
      })
      .catch((e) => {
        if (live)
          setError(
            e instanceof Error ? e.message : "Chưa thể kiểm tra tài khoản.",
          );
      });
    return () => {
      live = false;
    };
  }, [destination, attempt]);
  return error ? (
    <section className={styles.gateCard} role="alert">
      <h1>{ui("Chưa thể kiểm tra đăng nhập")}</h1>
      <p>{error}</p>
      <button
        className={styles.primary}
        onClick={() => retry((value) => value + 1)}
      >
        {ui("Thử lại")}
      </button>
    </section>
  ) : (
    <p role="status">{ui("Đang kiểm tra tài khoản…")}</p>
  );
}

type Capabilities = WorkspaceCapabilities & { payoutConfigured: boolean };
export default function SellerEntry({
  start,
  params,
  go,
  replace,
  openAccess,
}: {
  start?: string | null;
  params: URLSearchParams;
  publish: (p: Product) => Promise<void>;
  go: (path: string) => void;
  replace: (path: string) => void;
  openAccess: () => void;
}) {
  const ui = useTranslation();
  const switcher = useRef<HTMLDialogElement>(null);
  const [user, setUser] = useState<Account | null>(),
    [snapshot, setSnapshot] = useState<{ actor: string; caps: Capabilities }>(),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const refresh = () => {
      const next = currentAccount();
      setUser(next);
      setSnapshot((previous) =>
        previous?.actor === next?.id ? previous : undefined,
      );
      setError("");
      setRetry((value) => value + 1);
    };
    refresh();
    window.addEventListener(sessionChanged, refresh);
    return () => window.removeEventListener(sessionChanged, refresh);
  }, []);
  useEffect(() => {
    if (!user) return;
    let live = true;
    const actor = user.id;
    void workspaceRequest<Capabilities>("/capabilities")
      .then((caps) => {
        if (live && currentAccount()?.id === actor)
          setSnapshot({ actor, caps });
      })
      .catch((e) => {
        if (live && currentAccount()?.id === actor) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [user?.id, retry]);
  const caps =
    snapshot?.actor === user?.id && currentAccount()?.id === user?.id
      ? snapshot?.caps
      : undefined;
  const requested = params.get("shopId");
  const { shop, invalid } = sellerShop(caps?.shops ?? [], requested);
  const incoming =
    params.get("section") === "helper" &&
    (params.get("incoming") === "1" || params.has("invite"));
  useEffect(() => {
    if (shop && requested === null && !incoming) {
      const next = new URLSearchParams(params);
      next.set("shopId", shop.id);
      next.set(
        "section",
        start === "onboarding" ? "overview" : sellerSection(start),
      );
      replace("/seller?" + next.toString());
    }
  }, [shop?.id, requested, incoming, start, replace]);
  const gate = (children: React.ReactNode, wide = false) => (
    <div className={styles.gate}>
      <header className={styles.gateHeader}>
        <div className={styles.gateHeaderInner}>
          <div className={styles.gateBrandGroup}>
            <a className={styles.gateLogo} href="/">
              <img src="/logo.svg" alt={ui("enab. Trang chủ")} />
            </a>
            <span className={styles.gateDivider} aria-hidden="true" />
            <span className={styles.gateBadge}>Seller Hub</span>
          </div>
          <nav className={styles.gateNavGroup} aria-label={ui("Điều hướng nhanh")}>
            <a className={styles.gateBackBtn} href="/">
              <ArrowLeft size={16} aria-hidden="true" />
              <span>{ui("Quay lại Marketplace")}</span>
            </a>
            <a className={styles.gateHelpLink} href="/help">
              <CircleHelp size={16} aria-hidden="true" />
              <span>{ui("Trợ giúp")}</span>
            </a>
            {user && (
              <button
                type="button"
                className={styles.gateAccountBtn}
                onClick={() => switcher.current?.showModal()}
                aria-haspopup="dialog"
                aria-label={ui("Chuyển tài khoản")}
              >
                <span className={styles.gateAccountAvatar}>
                  <AccountMenuAvatar />
                </span>
                <span className={styles.gateAccountName}>
                  {user.displayName || user.email}
                </span>
                <ChevronDown size={15} aria-hidden="true" />
              </button>
            )}
          </nav>
        </div>
      </header>
      <main className={wide ? styles.gateMainWide : styles.gateMain}>
        {children}
      </main>
      {user && (
        <dialog
          ref={switcher}
          className={styles.chooser}
          aria-label={ui("Chuyển tài khoản")}
        >
          <div className={styles.dialogHead}>
            <h2>{ui("Chuyển tài khoản")}</h2>
            <button
              type="button"
              className={styles.secondary}
              onClick={() => switcher.current?.close()}
            >
              {ui("Đóng")}
            </button>
          </div>
          <SwitchAccount user={user} />
        </dialog>
      )}
    </div>
  );
  if (incoming) return gate(<SellerDelegations />);
  if (user === undefined)
    return gate(<p role="status">{ui("Đang kiểm tra tài khoản…")}</p>);
  if (!user)
    return gate(
      <SellerSignIn
        destination={
          accountReturnTo(
            "/seller" +
              (start === "onboarding" && !params.has("section")
                ? "?" +
                  new URLSearchParams({
                    ...Object.fromEntries(params),
                    section: "onboarding",
                  })
                : params.size
                  ? "?" + params.toString()
                  : ""),
          ) ??
          (start === "onboarding" ? "/seller?section=onboarding" : "/seller")
        }
      />,
    );
  if (error)
    return gate(
      <section className={styles.gateCard} role="alert">
        <h1>{ui("Chưa tải được Seller Hub")}</h1>
        <p>{error}</p>
        <div className={styles.gateCardActions}>
          <button
            className={styles.primary}
            onClick={() => {
              setError("");
              setRetry((v) => v + 1);
            }}
          >
            {ui("Thử lại")}
          </button>
          <a className={styles.secondary} href="/">
            <ArrowLeft size={16} aria-hidden="true" />
            {ui("Quay lại Marketplace")}
          </a>
        </div>
      </section>,
    );
  if (!caps || (shop && requested === null))
    return gate(<p role="status">{ui("Đang mở gian hàng của bạn…")}</p>);
  if (!caps.shops.length && !invalid)
    return gate(
      <div className={styles.gateOnboarding}>
        <nav aria-label={ui("Đường dẫn")} className={styles.gateBreadcrumb}>
          <a href="/">Marketplace</a>
          <ChevronRight size={14} aria-hidden="true" />
          <span>Seller Hub</span>
          <ChevronRight size={14} aria-hidden="true" />
          <span aria-current="page">{ui("Hồ sơ bán hàng")}</span>
        </nav>
        <section className={styles.gateHero}>
          <div className={styles.gateHeroCopy}>
            <span className={styles.gateHeroEyebrow}>{ui("Kênh người bán enab.")}</span>
            <h1>{ui("Hồ sơ bán hàng")}</h1>
            <p>
              {ui("Hoàn thiện hồ sơ đăng ký để mở gian hàng hòa nhập. Bản nháp và kết quả xét duyệt được lưu riêng theo tài khoản của bạn.")}
            </p>
          </div>
          <div className={styles.gateHeroActions}>
            <a className={styles.gateHeroPrimary} href="/">
              <ArrowLeft size={16} aria-hidden="true" />
              {ui("Quay lại Marketplace")}
            </a>
          </div>
        </section>
        <div className={styles.gateGrid}>
          <div className={styles.gateMainCol}>
            <WorkspacePage mode="seller" params={params} hideUtilityNav />
          </div>
          <aside className={styles.gateSideCol} aria-label={ui("Thông tin & tiện ích")}>
            <section className={styles.gateSideCard}>
              <div className={styles.gateSideAccount}>
                <span className={styles.gateSideAvatar}>
                  <AccountMenuAvatar />
                </span>
                <div className={styles.gateSideAccountMeta}>
                  <strong>{user.displayName || ui("Tài khoản enab.")}</strong>
                  <span>{user.email}</span>
                </div>
              </div>
              <button
                type="button"
                className={styles.gateSideBtn}
                onClick={() => switcher.current?.showModal()}
              >
                <ArrowLeftRight size={16} aria-hidden="true" />
                {ui("Chuyển tài khoản")}
              </button>
            </section>
            <section className={styles.gateSideCard}>
              <h2>
                <FileCheck2 size={17} aria-hidden="true" />
                {ui("Quy trình mở gian hàng")}
              </h2>
              <ol className={styles.gateSteps}>
                <li>
                  <span>1</span>
                  <div>
                    <strong>{ui("Khai báo & tải tài liệu")}</strong>
                    <p>{ui("Chọn đúng chủ thể, nhập liên hệ và tải giấy tờ xác minh.")}</p>
                  </div>
                </li>
                <li>
                  <span>2</span>
                  <div>
                    <strong>{ui("Xét duyệt hồ sơ")}</strong>
                    <p>{ui("Đội ngũ enab. kiểm tra và phản hồi trực tiếp ngay tại đây.")}</p>
                  </div>
                </li>
                <li>
                  <span>3</span>
                  <div>
                    <strong>{ui("Vận hành Seller Hub")}</strong>
                    <p>{ui("Mở gian hàng, đăng sản phẩm và nhận đơn hàng đầu tiên.")}</p>
                  </div>
                </li>
              </ol>
            </section>
            <section className={styles.gateSideCard}>
              <h2>{ui("Tiện ích & hỗ trợ")}</h2>
              <nav className={styles.gateQuickLinks} aria-label={ui("Tiện ích tài khoản")}>
                <a href="/">
                  <Store size={16} aria-hidden="true" />
                  <span>{ui("Quay lại Marketplace")}</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </a>
                <a href="/academy">
                  <GraduationCap size={16} aria-hidden="true" />
                  <span>{ui("Học kỹ năng bán (Academy)")}</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </a>
                <a href="/community?view=mentors">
                  <Users size={16} aria-hidden="true" />
                  <span>{ui("Tìm Mentor hỗ trợ")}</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </a>
                <a href="/help">
                  <CircleHelp size={16} aria-hidden="true" />
                  <span>{ui("Trung tâm trợ giúp")}</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </a>
                <a href="/trust">
                  <ShieldCheck size={16} aria-hidden="true" />
                  <span>{ui("Hiểu các xác minh")}</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </a>
                {caps.supportManage && (
                  <a href="/support?queue=1">
                    <LifeBuoy size={16} aria-hidden="true" />
                    <span>{ui("Xử lý hỗ trợ")}</span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </a>
                )}
                {caps.contentManage && (
                  <>
                    <a href="/policies/admin">
                      <FileCheck2 size={16} aria-hidden="true" />
                      <span>{ui("Quản lý chính sách")}</span>
                      <ChevronRight size={15} aria-hidden="true" />
                    </a>
                    <a href="/help/admin">
                      <CircleHelp size={16} aria-hidden="true" />
                      <span>{ui("Quản lý trợ giúp")}</span>
                      <ChevronRight size={15} aria-hidden="true" />
                    </a>
                  </>
                )}
                {(caps.applicationReview || caps.listingReview) && (
                  <a href="/review">
                    <ShieldCheck size={16} aria-hidden="true" />
                    <span>{ui("Xét duyệt bán hàng")}</span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </a>
                )}
              </nav>
            </section>
          </aside>
        </div>
      </div>,
      true,
    );
  return (
    <SellerHub
      key={user.id + ":" + (shop?.id ?? "invalid")}
      {...{ user, caps, shop, invalid, go, openAccess }}
      section={
        shop && start === "onboarding" ? "overview" : sellerSection(start)
      }
      params={params}
    />
  );
}
