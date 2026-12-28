"use client";
import {
  useLanguage,
  useTranslation,
} from "@/features/language/LanguageProvider";
import { useEffect, useState, type ReactNode } from "react";
import {
  Accessibility,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  ChevronRight,
  Flag,
  HeartHandshake,
  Info,
  ShieldCheck,
  Store,
} from "lucide-react";
import ProductPagination from "@/features/marketplace/ProductPagination";
import { productPage } from "@/features/marketplace/productPages";
import EmptyState from "@/features/marketplace/EmptyState";
import {
  labelDefinitions,
  validClaim,
  type PublicClaim,
  type ClaimKind,
  type SampleInclusionGroup,
} from "@enab/shared/verification";
import { money, type Product } from "@/features/catalog/model";
import { verificationRequest } from "./api";
import { VerificationReport } from "./VerificationReport";
import "./verification.css";
import {
  InclusionBanner,
  InclusionImpact,
  InclusionBusiness,
} from "./InclusionPresentation";
import { InclusiveLabelDirectory } from "./InclusiveLabelDirectory";

const trustMeta: Record<
  ClaimKind,
  {
    tone: "blue" | "amber" | "purple";
    Icon: typeof ShieldCheck;
  }
> = {
  verified: { tone: "blue", Icon: ShieldCheck },
  inclusive: { tone: "amber", Icon: Building2 },
  owned: { tone: "purple", Icon: Award },
  made: { tone: "purple", Icon: Accessibility },
  benefit: { tone: "purple", Icon: HeartHandshake },
};
export type PublicVerificationData = {
  serverTime: string;
  claims: PublicClaim[];
  shops: { id: string; name: string; description: string | null; logo?: string }[];
  sampleGroups?: SampleInclusionGroup[];
  policy: { id: string; version: number; title: string; body: string } | null;
};
let cachedPublicVerification: PublicVerificationData | undefined;
export function usePublicVerification(enabled = true) {
  const [data, setData] = useState<PublicVerificationData | undefined>(() =>
      enabled ? cachedPublicVerification : undefined,
    ),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const refresh = () => {
      void verificationRequest<PublicVerificationData>(
        "/public",
        "GET",
        undefined,
        false,
      )
        .then((x) => {
          cachedPublicVerification = x;
          if (live) {
            setData(x);
            setError("");
          }
        })
        .catch((e) => {
          cachedPublicVerification = undefined;
          if (live) {
            setData(undefined);
            setError(e.message);
          }
        });
    };
    refresh();
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 60000);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [revision, enabled]);
  return { data, error, retry: () => setRevision((x) => x + 1) };
}
const badgeCompactNames: Partial<Record<ClaimKind, string>> = {
  benefit: "Vì NKT",
  inclusive: "DN hòa nhập",
};
const badgeCompactEnglish: Partial<Record<ClaimKind, string>> = {
  made: "Made by PwD",
  benefit: "Supporting PwD",
  inclusive: "Inclusive business",
};

export function LabelBadge({
  kind,
  claim,
  active = false,
  compact = false,
}: {
  kind: ClaimKind;
  claim?: PublicClaim;
  active?: boolean;
  compact?: boolean;
}) {
  const { language } = useLanguage();
  const ui = useTranslation();
  const d = labelDefinitions[kind];
  const { Icon } = trustMeta[kind];
  const text = compact && badgeCompactNames[kind] ? badgeCompactNames[kind]! : d.name;
  const label =
    compact && language === "en" && badgeCompactEnglish[kind]
      ? badgeCompactEnglish[kind]!
      : ui(text);
  return (
    <a
      className={
        "trust verification-badge " +
        (["made", "owned", "benefit"].includes(kind)
          ? "purple"
          : kind === "inclusive"
            ? "inclusive-label"
            : "") +
        (compact ? " compact" : "")
      }
      data-kind={kind}
      href={
        "/trust?" +
        new URLSearchParams({
          id: kind,
          ...(claim ? { claimId: claim.id } : {}),
        })
      }
      aria-current={active ? "page" : undefined}
      aria-label={
        (label !== ui(d.name) ? label + " (" + ui(d.name) + ")" : label) +
        " · " +
        ui(d.scope) +
        " · " +
        ui("Xem ý nghĩa và giới hạn")
      }
      title={ui(d.name) + " — " + ui(d.meaning)}
    >
      <Icon size={compact ? 13 : 15} aria-hidden="true" />
      <span>{label}</span>
    </a>
  );
}
function Loading({ error, retry }: { error: string; retry: () => void }) {
  const ui = useTranslation();
  return error ? (
    <div role="alert" className="verification-error">
      <p>{ui(error)}</p>
      <button className="verification-button secondary" onClick={retry}>
        {ui("Thử lại")}
      </button>
    </div>
  ) : (
    <p role="status">{ui("Đang tải thông tin xác minh…")}</p>
  );
}
export function ShopVerifications({ shopId }: { shopId: string }) {
  const ui = useTranslation();
  const { data, error, retry } = usePublicVerification();
  if (!data) return <Loading {...{ error, retry }} />;
  const claims = data.claims.filter(
    (c) => c.shopId === shopId && c.skuId === null && validClaim(c),
  );
  if (!claims.length) return <p>{ui("Chưa có nhãn công khai đang hiệu lực.")}</p>;
  return (
    <div className="verification-grid">
      {claims.map((c) => (
        <article className="verification-card" key={c.id}>
          <LabelBadge kind={c.kind} claim={c} />
          <p>{c.summary}</p>
          <p>
            {ui("Hiệu lực đến")} {new Date(c.validUntil).toLocaleDateString("vi-VN")}.
          </p>
          <a
            href={
              "/trust?" +
              new URLSearchParams({ id: c.kind, claimId: c.id, report: "1" })
            }
          >
            {ui("Báo cáo thông tin nhãn")}
          </a>
        </article>
      ))}
    </div>
  );
}
export function VerificationDirectory({
  params,
  kind,
  products,
  renderProducts,
}: {
  params: URLSearchParams;
  kind?: "owned" | "benefit";
  products: Product[];
  // Inject the shared cards to avoid a cycle with their LabelBadge import.
  renderProducts: (items: Product[], sampleIds: string[]) => ReactNode;
}) {
  const ui = useTranslation();
  const { data, error, retry } = usePublicVerification();
  if (kind) {
    return (
      <InclusiveLabelDirectory
        kind={kind}
        params={params}
        data={data}
        error={error}
        retry={retry}
        products={products}
      />
    );
  }
  const sampleGroups = (data?.sampleGroups ?? []).filter((g) =>
    products.some(
      (p) => p.shopId === g.shopId && g.productIds.includes(p.id),
    ),
  );
  const listing = productPage(products, params);
  const sampleIds = products
    .filter((p) =>
      sampleGroups.some(
        (g) => g.shopId === p.shopId && g.productIds.includes(p.id),
      ),
    )
    .map((p) => p.id);
  return (
    <section className="verification-page verification-directory">
      <nav className="crumb" aria-label={ui("Đường dẫn")}>
        <a href="/">{ui("Trang chủ")}</a>
        <ChevronRight size={15} aria-hidden="true" />
        <span aria-current="page">{ui("Mua sắm hòa nhập")}</span>
      </nav>
      <header className="verification-directory-heading">
        <p className="verification-directory-kicker">{ui("Khám phá enab.")}</p>
        <h1>{ui("Mua sắm hòa nhập")}</h1>
      </header>
      <InclusionBanner />
      <section
        className="inclusive-products"
        aria-labelledby="inclusive-products-title"
      >
        <header className="inclusive-products-heading">
          <div>
            <h2 id="inclusive-products-title" tabIndex={-1}>{ui("Tất cả sản phẩm")}</h2>
            <p>
              {ui("Khám phá các sản phẩm đang được công khai trên enab. Nhãn xác minh chỉ hiển thị khi đủ điều kiện.")}
            </p>
          </div>
          <span role="status">{listing.count} {ui("sản phẩm")}</span>
        </header>
        {error && <Loading {...{ error, retry }} />}
        {sampleIds.length > 0 && (
          <p className="inclusive-sample-notice">
            <Info size={18} aria-hidden="true" />
            {ui("Các sản phẩm thử nghiệm được ghi rõ “Sản phẩm mẫu”. Các nhóm minh họa không phải kết quả xác minh về nhãn hòa nhập.")}
          </p>
        )}
        {products.length ? (
          <>
            {renderProducts(listing.items, sampleIds)}
            <ProductPagination
              path="/inclusive"
              params={params}
              heading="inclusive-products-title"
              page={listing.page}
              pages={listing.pages}
            />
          </>
        ) : (
          <EmptyState
            icon={Store}
            title={ui("Chưa có sản phẩm được công khai")}
            description={ui("Các sản phẩm mới sẽ xuất hiện tại đây khi được công bố. Bạn có thể tìm hiểu các nhãn hoặc khám phá gian hàng.")}
            actions={[
              { label: "Khám phá gian hàng", href: "/stores" },
              { label: "Hiểu các nhãn", href: "/trust" },
            ]}
          />
        )}
      </section>
      <aside className="verification-directory-note">
        <Info size={22} aria-hidden="true" />
        <div>
          <h2>{ui("Hiểu đúng về nhãn xác minh")}</h2>
          <p>
            {ui("Nhãn chỉ hiển thị khi được duyệt, còn hiệu lực và người bán đồng ý công khai. Mỗi loại nhãn có phạm vi và ý nghĩa riêng.")}
          </p>
          <a href="/trust">{ui("Tìm hiểu các nhãn trên enab.")}</a>
        </div>
      </aside>
      <InclusionImpact />
      <InclusionBusiness />
    </section>
  );
}
function InclusionSamples({
  groups,
  products,
}: {
  groups: SampleInclusionGroup[];
  products: Product[];
}) {
  const ui = useTranslation();
  if (!groups.length) return null;
  return (
    <section
      className="inclusion-samples"
      aria-label={ui("Sản phẩm minh họa để thử nghiệm")}
    >
      <div className="inclusion-samples-notice">
        <strong>{ui("Dữ liệu mẫu · Chưa xác minh")}</strong>
        <p>
          {ui("Các nhóm dưới đây chỉ mô phỏng giao diện để thử nghiệm, không phải kết quả xác minh về người bán hay sản phẩm. Giá và tồn kho mang tính minh họa.")}
        </p>
      </div>
      {groups.map((group) => (
        <section
          key={group.shopId + group.kind}
          className="inclusion-sample-group"
        >
          <h2>
            {ui(labelDefinitions[group.kind].name)} <span>{ui("· Minh họa")}</span>
          </h2>
          <div className="inclusion-sample-products">
            {products
              .filter(
                (p) =>
                  p.shopId === group.shopId && group.productIds.includes(p.id),
              )
              .map((p) => (
                <article key={p.id}>
                  <a
                    className="inclusion-sample-product"
                    href={"/product/" + encodeURIComponent(p.id)}
                  >
                    <img src={p.image} alt={ui(p.alt || p.name)} loading="lazy" />
                    <div>
                      <span className="inclusion-sample-tag">{ui("Sản phẩm mẫu")}</span>
                      <h3>{ui(p.name)}</h3>
                      <strong>{money(p.price)}</strong>
                      <span className="inclusion-sample-detail">
                        {ui("Xem sản phẩm →")}
                      </span>
                    </div>
                  </a>
                  <a
                    className="inclusion-sample-shop"
                    href={"/store?shopId=" + encodeURIComponent(group.shopId)}
                  >
                    {ui(group.shopName)}
                  </a>
                </article>
              ))}
          </div>
        </section>
      ))}
    </section>
  );
}
export function MadeSampleProducts({
  products,
  fallback,
}: {
  products: Product[];
  fallback: ReactNode;
}) {
  const { data } = usePublicVerification(products.length > 0);
  const groups = (data?.sampleGroups ?? []).filter(
    (g) =>
      g.kind === "made" &&
      products.some(
        (p) => p.shopId === g.shopId && g.productIds.includes(p.id),
      ),
  );
  return groups.length && products.length ? (
    <InclusionSamples groups={groups} products={products} />
  ) : (
    fallback
  );
}
const reviewSteps = [
  {
    num: "01",
    title: "Nộp hồ sơ & bằng chứng",
    text: "Chủ gian hàng chọn từng loại nhãn, đúng phạm vi và nộp bằng chứng riêng.",
  },
  {
    num: "02",
    title: "Xét duyệt độc lập",
    text: "Người có quyền xét duyệt độc lập kiểm tra hồ sơ; có thể yêu cầu bổ sung hoặc từ chối.",
  },
  {
    num: "03",
    title: "Công khai có điều kiện",
    text: "Hồ sơ được duyệt chỉ xuất hiện khi còn hiệu lực, chủ thể hợp lệ và đã đồng ý công khai.",
  },
  {
    num: "04",
    title: "Cập nhật & thu hồi minh bạch",
    text: "Hết hạn, thu hồi hoặc rút đồng thuận sẽ dừng công khai. Thay phạm vi hoặc chứng từ cần hồ sơ mới.",
  },
];

export function VerificationCenter({ params }: { params: URLSearchParams }) {
  const ui = useTranslation();
  const { data, error, retry } = usePublicVerification();
  const alias =
    params.get("id") === "seller"
      ? "verified"
      : params.get("id") === "benefiting"
        ? "benefit"
        : params.get("id");
  const kinds = Object.keys(labelDefinitions) as ClaimKind[];
  const selected = kinds.includes(alias as ClaimKind)
    ? (alias as ClaimKind)
    : undefined;
  const claim = data?.claims.find(
    (c) => c.id === params.get("claimId") && validClaim(c),
  );
  const visibleKinds = selected ? [selected] : kinds;
  return (
    <section className="verification-page trust-center">
      <nav className="crumb trust-crumb" aria-label={ui("Đường dẫn")}>
        <a href="/">{ui("Trang chủ")}</a>
        <ChevronRight size={14} aria-hidden="true" />
        {selected ? (
          <>
            <a href="/trust">{ui("Trung tâm xác minh")}</a>
            <ChevronRight size={14} aria-hidden="true" />
            <span aria-current="page">{ui(labelDefinitions[selected].name)}</span>
          </>
        ) : (
          <span aria-current="page">{ui("Trung tâm xác minh")}</span>
        )}
      </nav>

      <header className="trust-hero">
        <div className="trust-hero-copy">
          <span className="trust-hero-eyebrow">
            <ShieldCheck size={15} aria-hidden="true" />
            {ui("Minh bạch & xác thực trên enab.")}
          </span>
          <h1>{ui("Trung tâm xác minh")}</h1>
          <p>
            {ui("NKT là người khuyết tật. Nhãn theo chủ thể kinh doanh và nhãn theo SKU có phạm vi riêng. Nhãn chỉ được công khai sau xét duyệt, trong thời hạn và theo đồng thuận của người bán.")}
          </p>
        </div>
        <div className="trust-hero-actions">
          <a className="trust-hero-primary" href="/seller?section=claims">
            {ui("Gửi yêu cầu xác minh")}
            <ArrowRight size={16} aria-hidden="true" />
          </a>
          <a className="trust-hero-ghost" href="#trust-report">
            <Flag size={15} aria-hidden="true" />
            {ui("Báo cáo thông tin nhãn")}
          </a>
        </div>
      </header>

      <nav className="trust-filter-bar" aria-label={ui("Ý nghĩa các nhãn")}>
        <a
          className="trust-filter-pill"
          data-tone="teal"
          href="/trust"
          aria-current={!selected ? "page" : undefined}
        >
          <span>{ui("Tất cả nhãn")}</span>
          <span className="trust-filter-count">{kinds.length}</span>
        </a>
        {kinds.map((k) => {
          const d = labelDefinitions[k];
          const { tone, Icon } = trustMeta[k];
          return (
            <a
              key={k}
              className="trust-filter-pill"
              data-tone={tone}
              href={"/trust?" + new URLSearchParams({ id: k })}
              aria-current={selected === k ? "page" : undefined}
              title={ui(d.meaning)}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{ui(d.name)}</span>
            </a>
          );
        })}
      </nav>

      {params.get("claimId") && (
        <section
          className="verification-card trust-claim-card"
          aria-label={ui("Hồ sơ nhãn công khai")}
        >
          {!data ? (
            <Loading {...{ error, retry }} />
          ) : claim ? (
            <>
              <div className="trust-claim-head">
                <LabelBadge kind={claim.kind} claim={claim} />
                <span className="trust-claim-valid">
                  <CheckCircle2 size={14} aria-hidden="true" />
                  {ui("Đang hiệu lực đến")}{" "}
                  {new Date(claim.validUntil).toLocaleString("vi-VN")}
                </span>
              </div>
              <h2>{ui(labelDefinitions[claim.kind].name)}</h2>
              <p className="trust-claim-shop">
                <Store size={15} aria-hidden="true" />
                {data.shops.find((s) => s.id === claim.shopId)?.name ??
                  ui("Gian hàng")}
                {claim.skuId ? " · SKU " + claim.skuId : ""}
              </p>
              <p>{claim.summary}</p>
              <a
                className="verification-button secondary"
                href={"/store?shopId=" + claim.shopId}
              >
                {ui("Xem gian hàng")}
                <ArrowRight size={15} aria-hidden="true" />
              </a>
            </>
          ) : (
            <p role="status">
              {ui("Nhãn này hiện không được công khai hoặc đã hết hiệu lực.")}
            </p>
          )}
        </section>
      )}

      <div
        className={
          "trust-cards-grid" + (selected ? " trust-cards-single" : "")
        }
      >
        {visibleKinds.map((k) => {
          const d = labelDefinitions[k];
          const { tone, Icon } = trustMeta[k];
          return (
            <article
              className="verification-card trust-label-card"
              data-tone={tone}
              key={k}
            >
              <div className="trust-label-head">
                <span className="trust-label-icon" aria-hidden="true">
                  <Icon size={20} />
                </span>
                <div className="trust-label-titles">
                  <h2>{ui(d.name)}</h2>
                  <span className="trust-scope-chip">
                    {ui("Phạm vi ·")} {ui(d.scope)}
                  </span>
                </div>
              </div>
              <p className="trust-label-meaning">{ui(d.meaning)}</p>
              <div className="trust-label-blocks">
                <div className="trust-detail-box criteria">
                  <h3>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    {ui("Tiêu chí xét duyệt")}
                  </h3>
                  <p>{ui(d.criteria)}</p>
                </div>
                <div className="trust-detail-box limits">
                  <h3>
                    <AlertCircle size={15} aria-hidden="true" />
                    {ui("Giới hạn")}
                  </h3>
                  <p>{ui(d.limits)}</p>
                </div>
              </div>
              <div className="trust-label-foot">
                {selected ? (
                  <a className="trust-card-link" href="/trust">
                    <ArrowLeft size={15} aria-hidden="true" />
                    {ui("Xem tất cả 5 loại nhãn")}
                  </a>
                ) : (
                  <a
                    className="trust-card-link"
                    href={"/trust?" + new URLSearchParams({ id: k })}
                  >
                    {ui("Xem chi tiết nhãn")}
                    <ArrowRight size={15} aria-hidden="true" />
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <section className="verification-card trust-process-card">
        <div className="trust-section-head">
          <div>
            <span className="trust-section-kicker">{ui("Minh bạch từng bước")}</span>
            <h2>{ui("Quy trình xét duyệt")}</h2>
          </div>
          <a className="verification-button" href="/seller?section=claims">
            {ui("Gửi yêu cầu trong Seller Hub")}
            <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
        <ol className="trust-steps-grid">
          {reviewSteps.map((s) => (
            <li key={s.num}>
              <span className="trust-step-num">{s.num}</span>
              <h3>{ui(s.title)}</h3>
              <p>{ui(s.text)}</p>
            </li>
          ))}
        </ol>
        <div className="trust-process-note">
          <Info size={18} aria-hidden="true" />
          <p>
            {ui("Xác minh không bảo đảm chất lượng sản phẩm hoặc thời gian giao hàng. Từ chối một loại nhãn không thay đổi kết quả loại nhãn khác.")}
          </p>
        </div>
      </section>

      {error && !params.get("claimId") && <Loading {...{ error, retry }} />}

      <div id="trust-report" className="trust-report-wrap">
        <VerificationReport params={params} publicData={data} embedded />
      </div>
    </section>
  );
}

export function VerifiedShop({ shopId }: { shopId: string }) {
  const ui = useTranslation();
  const { data, error, retry } = usePublicVerification();
  if (!data)
    return (
      <section className="verification-page">
        <Loading {...{ error, retry }} />
      </section>
    );
  const shop = data.shops.find((s) => s.id === shopId);
  return (
    <section className="verification-page">
      <a href="/inclusive">{ui("Mua sắm hòa nhập")}</a>
      {shop ? (
        <>
          <h1>{shop.name}</h1>
          <p>{shop.description || ui("Gian hàng chưa cập nhật giới thiệu.")}</p>
          <ShopVerifications shopId={shopId} />
          <h2>{ui("Sản phẩm của gian hàng")}</h2>
          <p>{ui("Gian hàng chưa có sản phẩm đang được công khai.")}</p>
        </>
      ) : (
        <>
          <h1>{ui("Gian hàng không khả dụng")}</h1>
          <p>{ui("Chưa có thông tin gian hàng đang được công khai.")}</p>
        </>
      )}
    </section>
  );
}
