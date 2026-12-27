"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useState, type ReactNode } from "react";
import { ChevronRight, Store, Info } from "lucide-react";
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
export type PublicVerificationData = {
  serverTime: string;
  claims: PublicClaim[];
  shops: { id: string; name: string; description: string | null }[];
  sampleGroups?: SampleInclusionGroup[];
  policy: { id: string; version: number; title: string; body: string } | null;
};
export function usePublicVerification(enabled = true) {
  const [data, setData] = useState<PublicVerificationData>(),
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
          if (live) {
            setData(x);
            setError("");
          }
        })
        .catch((e) => {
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
export function LabelBadge({
  kind,
  claim,
  active = false,
}: {
  kind: ClaimKind;
  claim?: PublicClaim;
  active?: boolean;
}) {
  const ui = useTranslation();
  const d = labelDefinitions[kind];
  return (
    <a
      className={
        "trust verification-badge " +
        (["made", "owned", "benefit"].includes(kind)
          ? "purple"
          : kind === "inclusive"
            ? "inclusive-label"
            : "")
      }
      href={
        "/trust?" +
        new URLSearchParams({
          id: kind,
          ...(claim ? { claimId: claim.id } : {}),
        })
      }
      aria-current={active ? "page" : undefined}
      aria-label={ui(d.name) + " · " + ui(d.scope) + " · " + ui("Xem ý nghĩa và giới hạn")}
      title={ui(d.meaning)}
    >
      {ui(d.name)}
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
  const claims =
    data?.claims.filter(
      (c) =>
        c.skuId === null &&
        validClaim(c) &&
        (kind
          ? c.kind === kind
          : ["inclusive", "owned", "benefit"].includes(c.kind)),
    ) ?? [];
  const shops =
    data?.shops.filter((s) => claims.some((c) => c.shopId === s.id)) ?? [];
  const sampleGroups = (data?.sampleGroups ?? []).filter(
    (g) =>
      (!kind || g.kind === kind) &&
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
        {kind && (
          <>
            <a href="/inclusive">{ui("Mua sắm hòa nhập")}</a>
            <ChevronRight size={15} aria-hidden="true" />
          </>
        )}
        <span aria-current="page">
          {kind ? ui(labelDefinitions[kind].name) : ui("Mua sắm hòa nhập")}
        </span>
      </nav>
      <header className="verification-directory-heading">
        <p className="verification-directory-kicker">{ui("Khám phá enab.")}</p>
        <h1>{kind ? ui(labelDefinitions[kind].name) : ui("Mua sắm hòa nhập")}</h1>
        {kind && <p>{ui(labelDefinitions[kind].limits)}</p>}
      </header>
      {!kind && <InclusionBanner />}
      {!kind ? (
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
      ) : (
        <>
          {!data ? (
            <Loading {...{ error, retry }} />
          ) : !shops.length ? (
            sampleGroups.length ? null : (
              <EmptyState
                icon={Store}
                title={
                  kind
                    ? ui("Chưa có gian hàng phù hợp với nhãn này")
                    : ui("Chưa có gian hàng được công bố tại đây")
                }
                description={ui("Hiện chưa có gian hàng có nhãn phù hợp đang được công khai. Bạn vẫn có thể khám phá sản phẩm hoặc xem các gian hàng khác trên enab.")}
                actions={[
                  { label: "Khám phá sản phẩm", href: "/products" },
                  { label: "Xem tất cả gian hàng", href: "/stores" },
                ]}
              />
            )
          ) : (
            <div className="verification-grid">
              {shops.map((s) => (
                <article className="verification-card" key={s.id}>
                  <h2>
                    <a href={"/store?shopId=" + s.id}>{ui(s.name)}</a>
                  </h2>
                  {s.description && <p>{ui(s.description)}</p>}
                  {claims
                    .filter((c) => c.shopId === s.id)
                    .map((c) => (
                      <div key={c.id}>
                        <LabelBadge kind={c.kind} claim={c} />
                        <p>{c.summary}</p>
                        <p>
                          {ui("Hiệu lực đến")}{" "}
                          {new Date(c.validUntil).toLocaleDateString("vi-VN")}.
                        </p>
                      </div>
                    ))}
                  <a
                    className="verification-button secondary"
                    href={"/store?shopId=" + s.id}
                  >
                    {ui("Xem gian hàng")}
                  </a>
                </article>
              ))}
            </div>
          )}
          <InclusionSamples groups={sampleGroups} products={products} />
        </>
      )}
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
      {!kind && (
        <>
          <InclusionImpact />
          <InclusionBusiness />
        </>
      )}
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
  return (
    <section className="verification-page">
      <a href="/">{ui("Trang chủ")}</a>
      <h1>{ui("Trung tâm xác minh")}</h1>
      <p>
        {ui("NKT là người khuyết tật. Nhãn theo chủ thể kinh doanh và nhãn theo SKU có phạm vi riêng. Nhãn chỉ được công khai sau xét duyệt, trong thời hạn và theo đồng thuận của người bán.")}
      </p>
      <nav className="verification-actions" aria-label={ui("Ý nghĩa các nhãn")}>
        {kinds.map((k) => (
          <LabelBadge key={k} kind={k} active={selected === k} />
        ))}
      </nav>
      {params.get("claimId") && (
        <section
          className="verification-card"
          aria-label={ui("Hồ sơ nhãn công khai")}
        >
          {!data ? (
            <Loading {...{ error, retry }} />
          ) : claim ? (
            <>
              <h2>{ui(labelDefinitions[claim.kind].name)}</h2>
              <p>
                {data.shops.find((s) => s.id === claim.shopId)?.name ??
                  ui("Gian hàng")}
                {claim.skuId ? " · SKU " + claim.skuId : ""}
              </p>
              <p>{claim.summary}</p>
              <p>
                {ui("Hiệu lực đến")}{" "}
                {new Date(claim.validUntil).toLocaleString("vi-VN")}.
              </p>
              <a href={"/store?shopId=" + claim.shopId}>{ui("Xem gian hàng")}</a>
            </>
          ) : (
            <p role="status">
              {ui("Nhãn này hiện không được công khai hoặc đã hết hiệu lực.")}
            </p>
          )}
        </section>
      )}
      <div className="verification-grid">
        {(selected ? [selected] : kinds).map((k) => {
          const d = labelDefinitions[k];
          return (
            <article className="verification-card" key={k}>
              <h2>{ui(d.name)}</h2>
              <p className="verification-scope">{ui("Phạm vi ·")} {ui(d.scope)}</p>
              <p>{ui(d.meaning)}</p>
              <h3>{ui("Tiêu chí xét duyệt")}</h3>
              <p>{ui(d.criteria)}</p>
              <h3>{ui("Giới hạn")}</h3>
              <p>{ui(d.limits)}</p>
            </article>
          );
        })}
      </div>
      <section className="verification-card">
        <h2>{ui("Quy trình xét duyệt")}</h2>
        <ol>
          <li>
            {ui("Chủ gian hàng chọn từng loại nhãn, đúng phạm vi và nộp bằng chứng riêng.")}
          </li>
          <li>
            {ui("Người có quyền xét duyệt độc lập kiểm tra hồ sơ; có thể yêu cầu bổ sung hoặc từ chối.")}
          </li>
          <li>
            {ui("Hồ sơ được duyệt chỉ xuất hiện khi còn hiệu lực, chủ thể hợp lệ và đã đồng ý công khai.")}
          </li>
          <li>
            {ui("Hết hạn, thu hồi hoặc rút đồng thuận sẽ dừng công khai. Thay phạm vi hoặc chứng từ cần hồ sơ mới.")}
          </li>
        </ol>
        <p>
          {ui("Xác minh không bảo đảm chất lượng sản phẩm hoặc thời gian giao hàng. Từ chối một loại nhãn không thay đổi kết quả loại nhãn khác.")}
        </p>
        <a href="/seller?section=claims">{ui("Gửi yêu cầu trong Seller Hub")}</a>
      </section>
      {error && !params.get("claimId") && <Loading {...{ error, retry }} />}
      <VerificationReport params={params} publicData={data} embedded />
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
