"use client";
import ProductPagination from "@/features/marketplace/ProductPagination";
import { productPage } from "@/features/marketplace/productPages";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Info,
  ShoppingBag,
  TicketPercent,
} from "lucide-react";
import {
  publicOffersSchema,
  type PublicOfferProduct,
  type PublicOffers,
  type PublicVoucher,
} from "@enab/shared/offers";
import EmptyState from "@/features/marketplace/EmptyState";
import { money } from "@/features/catalog/model";
import { offerForOne } from "./offer-pricing";
import styles from "./offers.module.css";

const deadline = (value: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(value));
const scope = (v: PublicVoucher) =>
  v.scope === "platform"
    ? "Ưu đãi từ enab."
    : v.scope === "shop"
      ? `Ưu đãi từ ${v.shopName}`
      : "Ưu đãi cho sản phẩm chọn lọc";

function OfferProductCard({
  product,
  vouchers,
}: {
  product: PublicOfferProduct;
  vouchers: PublicVoucher[];
}) {
  const ui = useTranslation();
  const { best, minimum } = offerForOne(product, vouchers);
  const details = "/product/" + encodeURIComponent(product.id);
  return (
    <article className={styles.product}>
      <a href={details} className={styles.details}>
        <div className={styles.productImage}>
          <img
            src={product.image}
            alt=""
            loading="lazy"
            width={320}
            height={320}
          />
        </div>
        <div className={styles.productTitle}>
          <span className={styles.shop}>{ui(product.shopName)}</span>
          <h3>{ui(product.name)}</h3>
        </div>
      </a>
      <div className={styles.productBody}>
        {best ? (
          <>
            <div className={styles.prices}>
              <strong className={styles.price}>
                <span className={styles.srOnly}>{ui("Giá sau giảm")} </span>
                {money(best.price)}
              </strong>
              <del>
                <span className={styles.srOnly}>{ui("Giá gốc")} </span>
                {money(product.price)}
              </del>
            </div>
            <div className={styles.badges}>
              <span>
                <TicketPercent size={15} aria-hidden="true" />
                {ui("Mã")} {best.code}
              </span>
              <small>{ui("Giảm")} {money(best.discount)}</small>
            </div>
            <a
              className={styles.primary}
              href={best.href}
              aria-label={ui("Mua ngay") + " " + ui(product.name) + " " + ui("với mã") + " " + best.code}
            >
              <ShoppingBag size={17} aria-hidden="true" /> {ui("Mua ngay")}
            </a>
          </>
        ) : (
          <>
            <strong className={styles.price}>{money(product.price)}</strong>
            <small>
              {minimum
                ? ui("Áp dụng cho đơn từ") + " " + money(minimum)
                : ui("Chưa có mã cho một sản phẩm")}
            </small>
            <a className={styles.secondary} href={details}>
              {ui("Xem sản phẩm")}
            </a>
          </>
        )}
      </div>
    </article>
  );
}

export default function OffersPage({
  params,
  select,
}: {
  params: URLSearchParams;
  select: (code: string) => void;
}) {
  const ui = useTranslation();
  const [data, setData] = useState<PublicOffers | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [now, setNow] = useState(0);
  const [copied, setCopied] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  const code = params.get("code") || "";
  const controller = useRef<AbortController | null>(null);
  const clock = useRef({ server: 0, received: 0 });
  const productSection = useRef<HTMLElement | null>(null);
  const load = useCallback(async () => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setLoading(true);
    try {
      const response = await fetch("/api/backend/offers", {
        cache: "no-store",
        signal: request.signal,
      });
      if (!response.ok) throw Error();
      const result = publicOffersSchema.parse(await response.json());
      if (request.signal.aborted) return;
      clock.current = {
        server: Date.parse(result.serverNow),
        received: performance.now(),
      };
      setNow(clock.current.server);
      setData(result);
      setError(false);
    } catch {
      if (!request.signal.aborted) {
        setError(true);
        setData(null);
      }
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
    const refresh = () => {
      if (document.visibilityState === "visible") void load();
    };
    const interval = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      controller.current?.abort();
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);
  useEffect(() => {
    if (!data) return;
    // Use the server clock, not a potentially incorrect device date. Wake at
    // the next expiry so an open page cannot keep offering an expired code.
    const current =
      clock.current.server + performance.now() - clock.current.received;
    const expiry = Math.min(
      ...data.vouchers
        .map((v) => Date.parse(v.endsAt))
        .filter((t) => t > current),
    );
    if (!Number.isFinite(expiry)) return;
    const timer = window.setTimeout(
      () =>
        setNow(
          clock.current.server + performance.now() - clock.current.received,
        ),
      Math.min(expiry - current + 10, 60_000),
    );
    return () => clearTimeout(timer);
  }, [data, now]);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(""), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  const vouchers = useMemo(
    () =>
      data?.vouchers.filter(
        (v) => Date.parse(v.startsAt) <= now && Date.parse(v.endsAt) > now,
      ) ?? [],
    [data, now],
  );
  const selected = vouchers.find((v) => v.code === code);
  const shownVouchers = code ? (selected ? [selected] : []) : vouchers;
  const productIds = new Set(shownVouchers.flatMap((v) => v.productIds));
  const products = data?.products.filter((p) => productIds.has(p.id)) ?? [];
  const listing = productPage(products, params);
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setCopyMessage(`Đã sao chép mã ${value}.`);
    } catch {
      setCopyMessage(
        `Chưa thể sao chép tự động. Bạn có thể chọn và sao chép mã ${value} trên thẻ.`,
      );
    }
  }
  function browse(value: string) {
    select(value);
    productSection.current?.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <div className={styles.page}>
      <section className={styles.intro} aria-labelledby="offers-intro">
        <span className={styles.introIcon}>
          <TicketPercent size={32} aria-hidden="true" />
        </span>
        <div>
          <span className={styles.eyebrow}>{ui("MUA SẮM CÙNG ENAB.")}</span>
          <h2 id="offers-intro">{ui("Thêm lựa chọn. Thêm ưu đãi.")}</h2>
          <p>
            {ui("Chọn mã để xem giá ưu đãi. Nhấn “Mua ngay” để tự động điền mã khi thanh toán.")}
          </p>
        </div>
      </section>
      <section
        className={styles.section}
        aria-labelledby="voucher-heading"
        aria-busy={loading}
      >
        <div className={styles.heading}>
          <div>
            <h2 id="voucher-heading">{ui("Mã giảm giá đang diễn ra")}</h2>
            <p>{ui("Điều kiện và thời hạn rõ ràng để bạn dễ lựa chọn.")}</p>
          </div>
          {data && (
            <span className={styles.count}>{ui(`${vouchers.length} mã ưu đãi`)}</span>
          )}
        </div>
        <p className={styles.announcement} role="status" aria-live="polite">
          {copyMessage}
        </p>
        {error ? (
          <EmptyState
            icon={TicketPercent}
            title={ui("Chưa thể tải ưu đãi")}
            description={ui("Kết nối đang gián đoạn. Vui lòng thử lại để xem ưu đãi mới nhất.")}
            actions={[{ label: "Thử lại", onClick: () => void load() }]}
          />
        ) : !data && loading ? (
          <div className={styles.skeleton} role="status">
            {ui("Đang tải mã giảm giá và sản phẩm áp dụng…")}
          </div>
        ) : !vouchers.length ? (
          <EmptyState
            icon={TicketPercent}
            title={ui("Chưa có mã giảm giá đang diễn ra")}
            description={ui("Các ưu đãi mới sẽ xuất hiện tại đây khi được công bố. Bạn vẫn có thể khám phá sản phẩm trên enab.")}
            actions={[{ label: "Khám phá sản phẩm", href: "/products" }]}
          />
        ) : (
          <div className={styles.vouchers}>
            {vouchers.map((v) => (
              <article
                key={v.code}
                className={styles.ticket}
                aria-label={ui("Mã")+" "+v.code}
              >
                <div className={styles.discount}>
                  <TicketPercent size={28} aria-hidden="true" />
                  <span>{ui("Giảm")}</span>
                  <strong>{v.percentOff}%</strong>
                  <span>
                    {ui("Tối đa")} <b>{money(v.maxDiscount)}</b>
                  </span>
                </div>
                <div className={styles.ticketBody}>
                  <span className={styles.scope}>{v.scope==="shop"?ui("Ưu đãi từ")+" "+ui(v.shopName??""):ui(scope(v))}</span>
                  <h3>{ui(v.title)}</h3>
                  <p className={styles.minimum}>
                    {v.minSpend > 0
                      ? ui("Tiền hàng áp dụng từ")+" "+money(v.minSpend)
                      : ui("Không yêu cầu giá trị đơn tối thiểu")}
                  </p>
                  <div className={styles.codeRow}>
                    <code>{v.code}</code>
                    <button
                      type="button"
                      className={styles.copy}
                      onClick={() => void copy(v.code)}
                      aria-label={ui("Sao chép mã")+" "+v.code}
                    >
                      {copied === v.code ? (
                        <Check size={16} aria-hidden="true" />
                      ) : (
                        <Copy size={16} aria-hidden="true" />
                      )}
                      {copied === v.code ? ui("Đã sao chép") : ui("Sao chép mã")}
                    </button>
                  </div>
                  <p className={styles.expiry}>
                    {ui("Hết hạn")}{" "}
                    <time dateTime={v.endsAt}>{deadline(v.endsAt)}</time> {ui("(giờ Việt Nam)")}
                  </p>
                  <details className={styles.terms}>
                    <summary>{ui("Điều kiện áp dụng")}</summary>
                    <ul>
                      <li>
                        {ui("Giảm")} {v.percentOff}{ui("% tiền hàng đủ điều kiện, tối đa")}{" "}
                        {money(v.maxDiscount)} {ui("cho một lần đặt hàng.")}
                      </li>
                      <li>
                        {v.scope === "platform"
                          ? ui("Áp dụng trên các sản phẩm đủ điều kiện của enab.")
                          : v.scope === "shop"
                            ? ui("Áp dụng cho sản phẩm thuộc")+" "+ui(v.shopName??"")+"."
                            : ui("Chỉ áp dụng cho các sản phẩm được liệt kê bên dưới.")}
                      </li>
                      {v.perUserLimit !== null && (
                        <li>
                          {ui("Tối đa")} {v.perUserLimit} {ui("lượt sử dụng cho mỗi tài khoản.")}
                        </li>
                      )}
                      <li>
                        {ui("Mỗi lần đặt hàng dùng một mã. Mã không giảm phí giao hàng.")}
                      </li>
                      <li>
                        {ui("Lượt dùng có giới hạn. Điều kiện tài khoản, hạn mức và số tiền giảm được kiểm tra lại khi áp dụng và đặt hàng.")}
                      </li>
                    </ul>
                  </details>
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={styles.primary}
                      onClick={() => browse(v.code)}
                    >
                      {ui("Xem sản phẩm áp dụng")}{" "}
                      <ArrowRight size={18} aria-hidden="true" />
                    </button>
                    <a
                      className={styles.secondary}
                      href={`/cart?code=${encodeURIComponent(v.code)}`}
                    >
                      {ui("Đến giỏ hàng")}
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      {data && vouchers.length > 0 && (
        <section
          ref={productSection}
          className={styles.section}
          aria-labelledby="offer-products-heading"
        >
          <div className={styles.heading}>
            <div>
              <h2 id="offer-products-heading" tabIndex={-1}>{ui("Sản phẩm đang có ưu đãi")}</h2>
              <p>{ui("Các sản phẩm có thể áp dụng mã giảm giá đang diễn ra.")}</p>
            </div>
            <a className={styles.allProducts} href="/products">
              {ui("Tất cả sản phẩm")} <ArrowRight size={18} aria-hidden="true" />
            </a>
          </div>
          <nav
            className={styles.filters}
            aria-label={ui("Lọc sản phẩm theo mã ưu đãi")}
          >
            <button
              type="button"
              aria-pressed={!code}
              onClick={() => select("")}
            >
              {ui("Tất cả")}
            </button>
            {vouchers.map((v) => (
              <button
                key={v.code}
                type="button"
                aria-pressed={code === v.code}
                onClick={() => select(v.code)}
              >
                {v.code} {ui("· Giảm")} {v.percentOff}%
              </button>
            ))}
          </nav>
          <p className={styles.notice}>
            <Info size={18} aria-hidden="true" />
            <span>
              {selected
                ? ui("Giá sau giảm dùng mã") + " " + selected.code + "."
                : ui("Giá sau giảm dùng mã tiết kiệm nhất cho một sản phẩm.")}{" "}
              {ui("Chưa gồm phí giao hàng. Hệ thống sẽ kiểm tra lại lượt dùng và điều kiện tài khoản khi thanh toán.")}
            </span>
          </p>
          {code && !selected ? (
            <EmptyState
              icon={TicketPercent}
              title={ui("Mã đã hết hiệu lực hoặc không khả dụng")}
              description={ui("Hãy chọn một mã đang diễn ra để khám phá sản phẩm áp dụng.")}
              actions={[
                { label: "Xem tất cả ưu đãi", onClick: () => select("") },
              ]}
            />
          ) : !products.length ? (
            <EmptyState
              icon={ShoppingBag}
              title={ui("Chưa có sản phẩm áp dụng đang còn hàng")}
              description={ui("Bạn có thể chọn mã khác hoặc khám phá những sản phẩm khác trên enab.")}
              actions={[{ label: "Khám phá sản phẩm", href: "/products" }]}
            />
          ) : (
            <>
              <p className={styles.productCount} role="status">
                {listing.count} {ui("sản phẩm")}
                {selected ? " " + ui("áp dụng mã") + " " + selected.code : " " + ui("có mã ưu đãi")}
              </p>
              <div className={styles.products}>
                {listing.items.map((p) => (
                  <OfferProductCard
                    key={p.skuId}
                    product={p}
                    vouchers={shownVouchers}
                  />
                ))}
              </div>
              <ProductPagination
                path="/offers"
                params={params}
                heading="offer-products-heading"
                page={listing.page}
                pages={listing.pages}
              />
            </>
          )}
        </section>
      )}
    </div>
  );
}
