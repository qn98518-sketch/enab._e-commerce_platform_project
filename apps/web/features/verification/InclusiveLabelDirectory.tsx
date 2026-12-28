"use client";

import { Fragment, useState } from "react";
import {
  ArrowRight,
  Award,
  ChevronLeft,
  ChevronRight,
  Info,
  Store,
} from "lucide-react";
import { useTranslation } from "@/features/language/LanguageProvider";
import { money, type Product } from "@/features/catalog/model";
import { storeUrl } from "@/features/catalog/shops";
import EmptyState from "@/features/marketplace/EmptyState";
import { labelDefinitions } from "@enab/shared/verification";
import {
  buildBenefitDirectoryModel,
  buildOwnedDirectoryModel,
  paginateSection,
  sectionPageHref,
  type BenefitProductEntry,
  type InclusiveLabelKind,
  type InclusiveVerificationSource,
  type OwnedShopGroup,
} from "./inclusiveDirectoryModel";
import styles from "./inclusive-label-directory.module.css";

function OwnedStoreBannerIcon() {
  return (
    <svg viewBox="0 0 96 96" fill="none" aria-hidden="true">
      <circle cx="48" cy="48" r="44" fill="rgba(255, 255, 255, 0.12)" />
      <path
        d="M73 17L76 11M81 24L87 21M83 33L89 33"
        stroke="#FFB82E"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M28 41L32.5 29H63.5L68 41"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M26 41H70V45C70 48.3 67.3 51 64 51C60.7 51 58 48.3 58 45C58 48.3 55.3 51 52 51C48.7 51 46 48.3 46 45C46 48.3 43.3 51 40 51C36.7 51 34 48.3 34 45C34 48.3 31.3 51 28 51C26.9 51 26 50.1 26 49V41Z"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="M31 51V67H65V51"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M42 67V57H54V67"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BenefitHeartBannerIcon() {
  return (
    <svg viewBox="0 0 96 96" fill="none" aria-hidden="true">
      <circle cx="48" cy="48" r="44" fill="rgba(255, 255, 255, 0.12)" />
      <path
        d="M72 17L75 11M80 24L86 21M82 33L88 33"
        stroke="#FFB82E"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M48 52.5C48 52.5 34.5 44 34.5 34.8C34.5 30.2 38.1 26.8 42.3 26.8C44.9 26.8 47 28.2 48 30.2C49 28.2 51.1 26.8 53.7 26.8C57.9 26.8 61.5 30.2 61.5 34.8C61.5 44 48 52.5 48 52.5Z"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24 47.5V56.5C24 61 27 65 31.5 67L40.5 70.5C43 71.5 45.5 70 46 67.5C46.4 65.5 45.2 63.5 43.2 62.7L36 60L33 52C32.2 49.8 29.9 48.5 27.6 49.2"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M72 47.5V56.5C72 61 69 65 64.5 67L55.5 70.5C53 71.5 50.5 70 50 67.5C49.6 65.5 50.8 63.5 52.8 62.7L60 60L63 52C63.8 49.8 66.1 48.5 68.4 49.2"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SampleNoticeBar() {
  const ui = useTranslation();
  return (
    <div className={styles.sampleNotice} role="note">
      <Info size={18} aria-hidden="true" className={styles.sampleNoticeIcon} />
      <div className={styles.sampleNoticeText}>
        <strong className={styles.sampleNoticeTitle}>
          {ui("Dữ liệu mẫu · Chưa xác minh")}
        </strong>
        <span className={styles.sampleNoticeDivider} aria-hidden="true" />
        <span className={styles.sampleNoticeDesc}>
          {ui("Thông tin, sản phẩm và giá chỉ dùng để minh họa.")}
        </span>
      </div>
    </div>
  );
}

function SectionPagination({
  path,
  params,
  paramName,
  headingId,
  page,
  pages,
  ariaLabel,
}: {
  path: string;
  params: URLSearchParams;
  paramName: string;
  headingId: string;
  page: number;
  pages: number;
  ariaLabel: string;
}) {
  const ui = useTranslation();
  if (pages < 2) return null;

  const linkProps = (n: number) => ({
    href: sectionPageHref(path, params, paramName, n),
    "data-product-heading": headingId,
  });

  const numbers = Array.from({ length: pages }, (_, i) => i + 1).filter(
    (n) => pages <= 7 || n === 1 || n === pages || Math.abs(page - n) <= 1,
  );

  return (
    <nav className={`pages ${styles.pager}`} aria-label={ui(ariaLabel)}>
      {page > 1 && (
        <a {...linkProps(page - 1)} rel="prev" aria-label={ui("Trang trước")}>
          <ChevronLeft size={18} aria-hidden="true" />
        </a>
      )}
      {numbers.map((n, i) => (
        <Fragment key={n}>
          {i > 0 && n > numbers[i - 1] + 1 && (
            <span className={styles.pagerEllipsis} aria-hidden="true">
              …
            </span>
          )}
          {n === page ? (
            <span aria-current="page">{n}</span>
          ) : (
            <a {...linkProps(n)}>{n}</a>
          )}
        </Fragment>
      ))}
      {page < pages && (
        <a {...linkProps(page + 1)} rel="next" aria-label={ui("Trang sau")}>
          <ChevronRight size={18} aria-hidden="true" />
        </a>
      )}
    </nav>
  );
}

function shopMonogram(name: string): string {
  const trimmed = name.trim();
  if (/enab/i.test(trimmed)) return "enab.";
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase() || "SHOP";
}

function OwnedShopCard({ group }: { group: OwnedShopGroup }) {
  const ui = useTranslation();
  const href = storeUrl(group.shopId);

  return (
    <article className={styles.shopCard}>
      <div className={styles.shopCardHead}>
        <div className={styles.shopMedia}>
          {group.logo ? (
            <img
              src={group.logo}
              alt={ui(group.shopName)}
              className={styles.shopLogoImg}
              loading="lazy"
            />
          ) : (
            <div className={styles.shopEmblem} aria-hidden="true">
              <Store size={24} />
              <span className={styles.shopEmblemText}>
                {shopMonogram(group.shopName)}
              </span>
            </div>
          )}
        </div>
        <div className={styles.shopMeta}>
          <h3 className={styles.shopName}>
            <a className={styles.shopNameLink} href={href}>
              {ui(group.shopName)}
            </a>
          </h3>
          {group.isSample ? (
            <span className={styles.ownedTag}>
              <Award size={13} aria-hidden="true" />
              <span>{ui("NKT làm chủ · Minh họa")}</span>
            </span>
          ) : group.claim ? (
            <a
              className={styles.ownedTag}
              href={
                "/trust?" +
                new URLSearchParams({
                  id: "owned",
                  claimId: group.claim.id,
                })
              }
              title={ui(labelDefinitions.owned.meaning)}
            >
              <Award size={13} aria-hidden="true" />
              <span>{ui("NKT làm chủ")}</span>
            </a>
          ) : null}
        </div>
      </div>
      {group.description && (
        <p className={styles.shopDesc}>{ui(group.description)}</p>
      )}
      <a className={styles.shopCta} href={href}>
        <span>{ui("Xem gian hàng")}</span>
        <ArrowRight size={15} aria-hidden="true" />
      </a>
    </article>
  );
}

function InclusiveProductCard({
  product,
  shopId,
  shopName,
  isSample,
  variant,
}: {
  product: Product;
  shopId: string;
  shopName: string;
  isSample: boolean;
  variant: InclusiveLabelKind;
}) {
  const ui = useTranslation();
  const [portrait, setPortrait] = useState(false);
  const productHref = "/product/" + encodeURIComponent(product.id);
  const shopHref = storeUrl(shopId);

  return (
    <article className={styles.productCard}>
      <a className={styles.productImageLink} href={productHref}>
        <img
          src={product.image}
          alt={ui(product.alt || product.name)}
          loading="lazy"
          className={portrait ? styles.productImgContain : styles.productImgCover}
          onLoad={(e) => {
            const img = e.currentTarget;
            if (
              img.naturalWidth > 0 &&
              img.naturalHeight > img.naturalWidth * 1.15
            ) {
              setPortrait(true);
            }
          }}
        />
      </a>
      <div className={styles.productBody}>
        {isSample && (
          <span className={styles.sampleTag}>{ui("Sản phẩm mẫu")}</span>
        )}
        <h3 className={styles.productName}>
          <a href={productHref}>{ui(product.name)}</a>
        </h3>
        <p className={styles.productPrice}>{money(product.price)}</p>
        <a
          className={
            variant === "benefit"
              ? styles.productShopLinkAccent
              : styles.productShopLinkMuted
          }
          href={shopHref}
        >
          {ui(shopName)}
        </a>
        <a className={styles.productCta} href={productHref}>
          {ui("Xem sản phẩm")}
        </a>
      </div>
    </article>
  );
}

function PaginatedOwnedSplit({
  shops,
  products,
  params,
  shopParamName,
  productParamName,
  shopHeadingId,
  productHeadingId,
  shopTitle,
  productTitle,
}: {
  shops: OwnedShopGroup[];
  products: BenefitProductEntry[];
  params: URLSearchParams;
  shopParamName: string;
  productParamName: string;
  shopHeadingId: string;
  productHeadingId: string;
  shopTitle: string;
  productTitle: string;
}) {
  const ui = useTranslation();
  const shopSlice = paginateSection(shops, params, shopParamName);
  const productSlice = paginateSection(products, params, productParamName);

  return (
    <>
      <section className={styles.section} aria-labelledby={shopHeadingId}>
        <div className={styles.ownedHeader}>
          <h2 id={shopHeadingId} tabIndex={-1} className={styles.sectionTitle}>
            {ui(shopTitle)}
          </h2>
          <span className={styles.ownedDivider} aria-hidden="true" />
          <p className={styles.sectionCount} role="status">
            {shopSlice.pages > 1
              ? `${shopSlice.start}–${shopSlice.end} / ${ui(`${shopSlice.total} gian hàng`)}`
              : ui(`${shopSlice.total} gian hàng`)}
          </p>
        </div>
        <div className={styles.shopsGrid}>
          {shopSlice.items.map((group) => (
            <OwnedShopCard
              key={(group.isSample ? "sample-" : "verified-") + group.shopId}
              group={group}
            />
          ))}
        </div>
        <SectionPagination
          path="/inclusive/owned"
          params={params}
          paramName={shopParamName}
          headingId={shopHeadingId}
          page={shopSlice.page}
          pages={shopSlice.pages}
          ariaLabel="Phân trang gian hàng"
        />
      </section>

      <section
        className={`${styles.section} ${styles.dividedSection}`}
        aria-labelledby={productHeadingId}
      >
        <div className={styles.ownedHeader}>
          <h2
            id={productHeadingId}
            tabIndex={-1}
            className={styles.sectionTitle}
          >
            {ui(productTitle)}
          </h2>
          <span className={styles.ownedDivider} aria-hidden="true" />
          <p className={styles.sectionCount} role="status">
            {productSlice.pages > 1
              ? `${productSlice.start}–${productSlice.end} / ${ui(`${productSlice.total} sản phẩm`)}`
              : ui(`${productSlice.total} sản phẩm`)}
          </p>
        </div>
        {productSlice.items.length > 0 ? (
          <>
            <div className={styles.benefitGrid}>
              {productSlice.items.map((entry) => (
                <InclusiveProductCard
                  key={
                    (entry.isSample ? "sample-" : "verified-") +
                    entry.product.id
                  }
                  product={entry.product}
                  shopId={entry.shopId}
                  shopName={entry.shopName}
                  isSample={entry.isSample}
                  variant="owned"
                />
              ))}
            </div>
            <SectionPagination
              path="/inclusive/owned"
              params={params}
              paramName={productParamName}
              headingId={productHeadingId}
              page={productSlice.page}
              pages={productSlice.pages}
              ariaLabel="Phân trang sản phẩm"
            />
          </>
        ) : (
          <div className={styles.shopEmptyProductsFull} role="status">
            <Store size={24} aria-hidden="true" />
            <p>
              {ui(
                "Hiện chưa có sản phẩm công khai từ các gian hàng NKT làm chủ.",
              )}
            </p>
          </div>
        )}
      </section>
    </>
  );
}

function BenefitProductGrid({ entries }: { entries: BenefitProductEntry[] }) {
  return (
    <div className={styles.benefitGrid}>
      {entries.map((entry) => (
        <InclusiveProductCard
          key={(entry.isSample ? "sample-" : "verified-") + entry.product.id}
          product={entry.product}
          shopId={entry.shopId}
          shopName={entry.shopName}
          isSample={entry.isSample}
          variant="benefit"
        />
      ))}
    </div>
  );
}

export function InclusiveLabelDirectory({
  kind,
  params,
  data,
  error,
  retry,
  products,
}: {
  kind: InclusiveLabelKind;
  params: URLSearchParams;
  data: InclusiveVerificationSource | undefined;
  error: string;
  retry: () => void;
  products: Product[];
}) {
  const ui = useTranslation();
  const ownedModel =
    kind === "owned" ? buildOwnedDirectoryModel(data, products) : null;
  const benefitModel =
    kind === "benefit" ? buildBenefitDirectoryModel(data, products) : null;

  const isOwned = kind === "owned";
  const showTopSampleNotice =
    !!data &&
    (isOwned
      ? ownedModel!.verifiedGroups.length === 0 &&
        ownedModel!.sampleGroups.length > 0
      : benefitModel!.verifiedProducts.length === 0 &&
        benefitModel!.sampleProducts.length > 0);

  const benefitVerifiedSlice = benefitModel
    ? paginateSection(benefitModel.verifiedProducts, params, "productPage")
    : null;
  const benefitSampleSlice = benefitModel
    ? paginateSection(
        benefitModel.sampleProducts,
        params,
        benefitModel.verifiedProducts.length > 0
          ? "sampleProductPage"
          : "productPage",
      )
    : null;

  return (
    <section className={styles.page}>
      <nav className={styles.breadcrumb} aria-label={ui("Đường dẫn")}>
        <a href="/">{ui("Trang chủ")}</a>
        <ChevronRight size={14} aria-hidden="true" className={styles.crumbSep} />
        <a href="/inclusive">{ui("Mua sắm hòa nhập")}</a>
        <ChevronRight size={14} aria-hidden="true" className={styles.crumbSep} />
        <span aria-current="page">
          {isOwned ? ui("NKT làm chủ") : ui("Doanh nghiệp vì NKT")}
        </span>
      </nav>

      <header className={styles.banner}>
        <div className={styles.bannerCopy}>
          <p className={styles.bannerEyebrow}>{ui("KHÁM PHÁ ENAB.")}</p>
          <h1 className={styles.bannerTitle}>
            {isOwned
              ? ui("Gian hàng do NKT làm chủ")
              : ui("Doanh nghiệp vì NKT")}
          </h1>
          <p className={styles.bannerDesc}>
            {isOwned
              ? ui(
                  "Khám phá các gian hàng do người khuyết tật làm chủ. Nhãn này không đồng nghĩa với sản phẩm do NKT sản xuất.",
                )
              : ui(
                  "Khám phá sản phẩm từ doanh nghiệp vì người khuyết tật. Nhãn không xác nhận mức đóng góp cố định hoặc khoản trích trên từng đơn hàng.",
                )}
          </p>
        </div>
        <div className={styles.bannerArtwork} aria-hidden="true">
          {isOwned ? <OwnedStoreBannerIcon /> : <BenefitHeartBannerIcon />}
        </div>
      </header>

      {showTopSampleNotice && <SampleNoticeBar />}

      {!data ? (
        error ? (
          <div role="alert" className={styles.errorBox}>
            <p>{ui(error)}</p>
            <button type="button" className={styles.retryBtn} onClick={retry}>
              {ui("Thử lại")}
            </button>
          </div>
        ) : (
          <p role="status" className={styles.statusBox}>
            {ui("Đang tải thông tin xác minh…")}
          </p>
        )
      ) : isOwned && ownedModel ? (
        ownedModel.isEmpty ? (
          <section className={styles.section}>
            <EmptyState
              icon={Store}
              title={ui("Hiện chưa có gian hàng NKT làm chủ.")}
              description={ui(
                "Các gian hàng có nhãn NKT làm chủ đã được duyệt, còn hiệu lực và đồng ý công khai sẽ hiển thị tại đây.",
              )}
              actions={[
                { label: "Khám phá sản phẩm", href: "/products" },
                { label: "Tìm hiểu các nhãn trên enab", href: "/trust" },
              ]}
            />
          </section>
        ) : (
          <>
            {ownedModel.verifiedGroups.length > 0 && (
              <PaginatedOwnedSplit
                shops={ownedModel.verifiedGroups}
                products={ownedModel.verifiedProducts}
                params={params}
                shopParamName="shopPage"
                productParamName="productPage"
                shopHeadingId="owned-shops-title"
                productHeadingId="owned-products-title"
                shopTitle="Gian hàng NKT làm chủ"
                productTitle="Sản phẩm từ gian hàng NKT làm chủ"
              />
            )}

            {ownedModel.sampleGroups.length > 0 && (
              <div
                className={
                  ownedModel.verifiedGroups.length > 0
                    ? styles.secondarySampleSection
                    : undefined
                }
              >
                {ownedModel.verifiedGroups.length > 0 && <SampleNoticeBar />}
                <PaginatedOwnedSplit
                  shops={ownedModel.sampleGroups}
                  products={ownedModel.sampleProducts}
                  params={params}
                  shopParamName={
                    ownedModel.verifiedGroups.length > 0
                      ? "sampleShopPage"
                      : "shopPage"
                  }
                  productParamName={
                    ownedModel.verifiedGroups.length > 0
                      ? "sampleProductPage"
                      : "productPage"
                  }
                  shopHeadingId="owned-sample-shops-title"
                  productHeadingId="owned-sample-products-title"
                  shopTitle={
                    ownedModel.verifiedGroups.length > 0
                      ? "Gian hàng minh họa"
                      : "Gian hàng NKT làm chủ"
                  }
                  productTitle={
                    ownedModel.verifiedGroups.length > 0
                      ? "Sản phẩm minh họa"
                      : "Sản phẩm từ gian hàng NKT làm chủ"
                  }
                />
              </div>
            )}
          </>
        )
      ) : benefitModel && benefitVerifiedSlice && benefitSampleSlice ? (
        benefitModel.isEmpty ? (
          <section className={styles.section}>
            <EmptyState
              icon={Store}
              title={ui("Hiện chưa có sản phẩm từ doanh nghiệp vì NKT.")}
              description={ui(
                "Các sản phẩm đang bán từ doanh nghiệp có nhãn Doanh nghiệp vì NKT đã được duyệt, còn hiệu lực và đồng ý công khai sẽ hiển thị tại đây.",
              )}
              actions={[
                { label: "Khám phá sản phẩm", href: "/products" },
                { label: "Tìm hiểu các nhãn trên enab", href: "/trust" },
              ]}
            />
          </section>
        ) : (
          <>
            {benefitModel.verifiedProducts.length > 0 ? (
              <section
                className={styles.section}
                aria-labelledby="benefit-directory-title"
              >
                <div className={styles.benefitHeader}>
                  <h2
                    id="benefit-directory-title"
                    tabIndex={-1}
                    className={styles.sectionTitle}
                  >
                    {ui("Sản phẩm từ doanh nghiệp vì NKT")}
                  </h2>
                  <p className={styles.sectionCount} role="status">
                    {benefitVerifiedSlice.pages > 1
                      ? `${benefitVerifiedSlice.start}–${benefitVerifiedSlice.end} / ${ui(`${benefitVerifiedSlice.total} sản phẩm`)}`
                      : ui(`${benefitVerifiedSlice.total} sản phẩm`)}
                  </p>
                </div>
                <BenefitProductGrid entries={benefitVerifiedSlice.items} />
                <SectionPagination
                  path="/inclusive/benefiting"
                  params={params}
                  paramName="productPage"
                  headingId="benefit-directory-title"
                  page={benefitVerifiedSlice.page}
                  pages={benefitVerifiedSlice.pages}
                  ariaLabel="Phân trang sản phẩm"
                />
              </section>
            ) : null}

            {benefitModel.sampleProducts.length > 0 ? (
              <section
                className={
                  benefitModel.verifiedProducts.length > 0
                    ? `${styles.section} ${styles.secondarySampleSection}`
                    : styles.section
                }
                aria-labelledby="benefit-sample-directory-title"
              >
                {benefitModel.verifiedProducts.length > 0 && <SampleNoticeBar />}
                <div className={styles.benefitHeader}>
                  <h2
                    id="benefit-sample-directory-title"
                    tabIndex={-1}
                    className={styles.sectionTitle}
                  >
                    {benefitModel.verifiedProducts.length > 0
                      ? ui("Sản phẩm minh họa từ doanh nghiệp vì NKT")
                      : ui("Sản phẩm từ doanh nghiệp vì NKT")}
                  </h2>
                  <p className={styles.sectionCount} role="status">
                    {benefitSampleSlice.pages > 1
                      ? `${benefitSampleSlice.start}–${benefitSampleSlice.end} / ${ui(`${benefitSampleSlice.total} sản phẩm`)}`
                      : ui(`${benefitSampleSlice.total} sản phẩm`)}
                  </p>
                </div>
                <BenefitProductGrid entries={benefitSampleSlice.items} />
                <SectionPagination
                  path="/inclusive/benefiting"
                  params={params}
                  paramName={
                    benefitModel.verifiedProducts.length > 0
                      ? "sampleProductPage"
                      : "productPage"
                  }
                  headingId="benefit-sample-directory-title"
                  page={benefitSampleSlice.page}
                  pages={benefitSampleSlice.pages}
                  ariaLabel="Phân trang sản phẩm"
                />
              </section>
            ) : null}
          </>
        )
      ) : null}

      <aside
        className={styles.trustNote}
        aria-labelledby="inclusive-trust-note-title"
      >
        <div className={styles.trustNoteMain}>
          <div className={styles.trustNoteHead}>
            <Info size={18} aria-hidden="true" className={styles.trustNoteIcon} />
            <h2 id="inclusive-trust-note-title" className={styles.trustNoteTitle}>
              {ui("Hiểu đúng về nhãn xác minh")}
            </h2>
          </div>
          <span className={styles.trustNoteDivider} aria-hidden="true" />
          <p className={styles.trustNoteDesc}>
            {ui(
              "Nhãn chỉ hiển thị khi được duyệt, còn hiệu lực và người bán đồng ý công khai.",
            )}
          </p>
        </div>
        <a className={styles.trustNoteLink} href="/trust">
          <span>{ui("Tìm hiểu các nhãn trên enab")}</span>
          <ArrowRight size={15} aria-hidden="true" />
        </a>
      </aside>
    </section>
  );
}
