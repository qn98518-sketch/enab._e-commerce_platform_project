"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useState } from "react";
import type { Product } from "@/features/catalog/model";
import { currentAccount, sessionChanged } from "@/lib/auth/session";
import type { WorkspaceCapabilities } from "@enab/shared/workspace";
import SellerManagement from "./SellerManagement";
import { SupportTickets } from "./SupportTickets";
import { History, Wallet } from "./BuyerLibrary";
import { WorkspacePolicyAdmin } from "./Policies";
import HelpAdmin from "./HelpAdmin";
import { workspaceRequest } from "./api";
import "./workspace.css";
type Caps = WorkspaceCapabilities & {
  payoutConfigured: boolean;
  reviewShops: { id: string; name: string }[];
};
export default function WorkspacePage({
  mode,
  onReviewed,
  params = new URLSearchParams(),
  products = [],
  hideUtilityNav = false,
}: {
  mode: string;
  onReviewed?: () => void;
  params?: URLSearchParams;
  products?: Product[];
  hideUtilityNav?: boolean;
}) {
  const ui = useTranslation();
  const [actor, setActor] = useState<string | null | undefined>(),
    [caps, setCaps] = useState<Caps>(),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const refresh = () => {
      setActor(currentAccount()?.id ?? null);
      setCaps(undefined);
      setError("");
    };
    refresh();
    window.addEventListener(sessionChanged, refresh);
    return () => window.removeEventListener(sessionChanged, refresh);
  }, []);
  useEffect(() => {
    if (!actor) return;
    let active = true;
    void workspaceRequest<Caps>("/capabilities")
      .then((c) => {
        if (active) setCaps(c);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [actor, retry]);
  if (actor === undefined)
    return (
      <p role="status" className="shell">
        {ui("Đang kiểm tra tài khoản…")}
      </p>
    );
  if (!actor)
    return (
      <section className="shell lam-workspace">
        <div className="surface review-card ws-guest-card">
          <h1>{ui("Đăng nhập để tiếp tục")}</h1>
          <p>
            Đăng nhập tài khoản enab. để gửi yêu cầu hỗ trợ và theo dõi tiến độ
            xử lý.
          </p>
          <a
            className="cta"
            href={
              "/account?view=signin&next=" +
              encodeURIComponent(location.pathname + location.search)
            }
          >
            {ui("Đăng nhập")}
          </a>
        </div>
      </section>
    );
  if (error)
    return (
      <section className="shell lam-workspace" role="alert">
        {error}{" "}
        <button
          onClick={() => {
            setError("");
            setRetry((n) => n + 1);
          }}
        >
          {ui("Thử lại")}
        </button>
      </section>
    );
  if (!caps)
    return (
      <p className="shell" role="status">
        Đang tải quyền và dữ liệu…
      </p>
    );
  const staff = mode === "support-admin",
    review = mode === "review",
    section = params.get("section"),
    inPortal = review && !!onReviewed && !!section,
    productQueue = section === "product-review";
  return (
    <div key={actor} className="lam-workspace">
      {!hideUtilityNav && !params.has("section") && (
        <nav className="shell review-actions" aria-label="Tiện ích tài khoản">
          <a href="/support">{ui("Phiếu hỗ trợ")}</a>
          <a href="/history">Đã xem</a>
          <a href="/wallet">Ví ưu đãi</a>
          {caps.supportManage && <a href="/support?queue=1">Xử lý hỗ trợ</a>}
          {caps.contentManage && (
            <>
              <a href="/policies/admin">Quản lý chính sách</a>
              <a href="/help/admin">Quản lý trợ giúp</a>
            </>
          )}
          {(caps.applicationReview || caps.listingReview) && (
            <a href="/review">Xét duyệt bán hàng</a>
          )}
        </nav>
      )}
      {mode === "history" ? (
        <History products={products} />
      ) : mode === "wallet" ? (
        <Wallet />
      ) : mode === "policy-admin" ? (
        <WorkspacePolicyAdmin allowed={caps.contentManage} />
      ) : mode === "help-admin" ? (
        <HelpAdmin allowed={caps.contentManage} />
      ) : mode === "support" || staff ? (
        !staff || caps.supportManage ? (
          <SupportTickets role={staff ? "reviewer" : "buyer"} params={params} />
        ) : (
          <p role="alert">Bạn không có quyền xử lý hỗ trợ.</p>
        )
      ) : review && !caps.applicationReview && !caps.listingReview ? (
        <p role="alert">Bạn không có quyền xét duyệt.</p>
      ) : (
        <>
          {review && caps.applicationReview && (
            <label className="shell">
              Gian hàng cần kiểm tra{" "}
              <select
                value={params.get("shopId") ?? ""}
                onChange={(e) =>
                  location.assign(
                    (inPortal
                      ? "/admin?section=" + encodeURIComponent(section!)
                      : "/review") +
                      (e.target.value
                        ? (inPortal ? "&" : "?") +
                          "shopId=" +
                          encodeURIComponent(e.target.value)
                        : ""),
                  )
                }
              >
                <option value="">Tất cả hồ sơ/sản phẩm</option>
                {caps.reviewShops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <SellerManagement
            key={params.get("shopId") ?? "own"}
            role={review ? "reviewer" : "seller"}
            view={
              inPortal
                ? productQueue
                  ? "products"
                  : "onboarding"
                : review
                  ? "all"
                  : "onboarding"
            }
            onReviewed={onReviewed}
            caps={caps}
            hideHeading={hideUtilityNav}
          />
        </>
      )}
    </div>
  );
}
