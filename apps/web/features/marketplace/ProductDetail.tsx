"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ImageOff,
  MessageCircle,
  Minus,
  Plus,
  RotateCcw,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Star,
  Store,
  Truck,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  type Product,
  money,
  read,
  save,
  remote,
} from "@/features/catalog/model";
import { storeUrl } from "@/features/catalog/shops";
import { productCategoryId } from "@/features/catalog/categories";
import { currentAccount } from "@/lib/auth/session";
import { workspaceRequest } from "@/features/workspace/api";
import { ShopReviews } from "@/features/discovery/Discovery";
import { LabelBadge } from "@/features/verification/PublicVerification";
import { labelDefinitions } from "@enab/shared/verification";
import { Cards, Crumb, Like, Sheet, useMarket } from "./MarketplacePrimitives";
import {
  detailClaims,
  detailImages,
  quantityValue,
  detailQuantityLimit,
  specificationLabels,
  suggestedProducts,
} from "./product-detail-model";
import { useSavedPrice } from "./useSavedPrice";
import styles from "./product-detail.module.css";
const tabs = [
  ["description", "Mô tả sản phẩm"],
  ["specifications", "Thông số sản phẩm"],
  ["shipping", "Vận chuyển & đổi trả"],
  ["verification", "Thông tin xác minh"],
] as const;
type Tab = (typeof tabs)[number][0];
export default function ProductDetail(props: { p: Product; loaded: boolean }) {
  return <DetailContent key={props.p.id} {...props} />;
}
function DetailContent({ p, loaded }: { p: Product; loaded: boolean }) {
  const ui = useTranslation();
  const { add, products, notify } = useMarket(),
    id = useId(),
    detailsRef = useRef<HTMLElement>(null),
    tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [quantity, setQuantity] = useState("1"),
    [selection, select] = useState(0),
    [zoomOpen, setZoomOpen] = useState(false),
    [zoom, setZoom] = useState(1),
    [tab, setTab] = useState<Tab>("description"),
    [shareLink, setShareLink] = useState(""),
    [broken, setBroken] = useState<Record<string, boolean>>({}),
    [logoBroken, setLogoBroken] = useState(false),
    [now, setNow] = useState(() => Date.now());
  const images = detailImages(p),
    selected = Math.min(selection, images.length - 1),
    image = images[selected],
    claims = detailClaims(p, now),
    made = claims.find((c) => c.kind === "made"),
    shopClaims = claims.filter((c) => c.kind !== "made"),
    n = quantityValue(quantity, p.stock),
    quantityLimit = detailQuantityLimit(p.stock),
    available =
      loaded && p.shopStatus !== "suspended" && !p.discontinued && p.stock > 0;
  const offer = useSavedPrice(p, available);
  const recommendations = suggestedProducts(p, products);
  useEffect(() => {
    if (!loaded) return;
    if (remote) {
      if (currentAccount() && p.skuId)
        void workspaceRequest("/preferences/history/" + p.skuId, {
          method: "POST",
        }).catch(() => {});
      return;
    }
    try {
      save(
        "viewed",
        [
          p.id,
          ...read<string[]>("viewed", []).filter((id) => id !== p.id),
        ].slice(0, 50),
      );
    } catch {}
  }, [p.id, loaded]);
  useEffect(() => {
    const sync = () => setNow(Date.now());
    const expiry = (p.verificationClaims ?? [])
      .map((c) => Date.parse(c.validUntil))
      .filter((t) => t > Date.now());
    const wait = expiry.length
      ? Math.min(60000, Math.max(25, Math.min(...expiry) - Date.now() + 10))
      : 60000;
    const timer = setTimeout(sync, wait);
    window.addEventListener("focus", sync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", sync);
    };
  }, [now, p.verificationClaims]);
  const changeImage = (next: number) => {
    select((next + images.length) % images.length);
    setZoom(1);
  };
  const changeQuantity = (delta: number) =>
    setQuantity(
      String(
        Math.min(Math.max(quantityLimit, 1), Math.max(1, (n ?? 1) + delta)),
      ),
    );
  const chooseTab = (next: Tab) => setTab(next);
  const tabKey = (event: KeyboardEvent, index: number) => {
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? tabs.length - 1
          : event.key === "ArrowRight"
            ? (index + 1) % tabs.length
            : event.key === "ArrowLeft"
              ? (index + tabs.length - 1) % tabs.length
              : -1;
    if (next >= 0) {
      event.preventDefault();
      setTab(tabs[next][0]);
      tabRefs.current[next]?.focus();
    }
  };
  async function share() {
    const url = new URL("/product/" + encodeURIComponent(p.id), location.origin)
      .href;
    if (navigator.share) {
      try {
        await navigator.share({ title: ui(p.name), url });
        return;
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      notify("Đã sao chép liên kết sản phẩm");
    } catch {
      setShareLink(url);
    }
  }
  const zoomButton = () => {
    setZoom(1);
    setZoomOpen(true);
  };
  return (
    <div className={"shell browse " + styles.page}>
      <Crumb name={p.name} categoryId={productCategoryId(p)} />
      <div className={"surface " + styles.hero}>
        <section className={styles.gallery} aria-label={ui("Hình ảnh sản phẩm")}>
          <div className={styles.mediaFrame}>
            {broken[image.src] ? (
              <div className={styles.imageError} role="status">
                <ImageOff size={40} />
                <p>{ui("Chưa tải được ảnh sản phẩm.")}</p>
                <button
                  className="cta outline"
                  onClick={() =>
                    setBroken((b) => ({ ...b, [image.src]: false }))
                  }
                >
                  {ui("Tải lại ảnh")}
                </button>
              </div>
            ) : (
              <button
                className={styles.mainImage}
                aria-label={ui("Phóng to ảnh sản phẩm")}
                onClick={zoomButton}
              >
                <img
                  src={image.src}
                  alt={ui(image.alt || p.name)}
                  width={960}
                  height={960}
                  fetchPriority="high"
                  onError={() =>
                    setBroken((b) => ({ ...b, [image.src]: true }))
                  }
                />
              </button>
            )}
            <div className={styles.mediaActions}>
              <Like p={p} />
              <button
                type="button"
                aria-label={ui("Chia sẻ sản phẩm")}
                onClick={() => void share()}
              >
                <Share2 size={20} />
              </button>
            </div>
            {!broken[image.src] && (
              <button className={styles.zoomTrigger} onClick={zoomButton}>
                <ZoomIn size={18} />
                {ui("Phóng to ảnh")}
              </button>
            )}
          </div>
          <div className={styles.thumbnails} aria-label={ui("Chọn ảnh sản phẩm")}>
            {images.map((i, index) => (
              <button
                key={i.src}
                aria-label={ui("Xem ảnh") + " " + (index + 1)}
                aria-pressed={selected === index}
                onClick={() => changeImage(index)}
              >
                <img src={i.src} width={64} height={64} alt="" loading="lazy" />
                <span>{ui("Ảnh")} {index + 1}</span>
              </button>
            ))}
          </div>
          <p className={styles.caption}>
            {images.length > 1
              ? `${selected + 1} / ${images.length} ảnh sản phẩm`
              : ui("Gian hàng hiện cung cấp một ảnh sản phẩm.")}
          </p>
        </section>
        <section
          className={styles.information}
          aria-label={ui("Thông tin mua sản phẩm")}
        >
          <h1>{ui(p.name)}</h1>
          <button
            className={styles.ratingLink}
            onClick={() => document.getElementById("product-reviews")?.focus()}
          >
            <Star size={18} aria-hidden="true" />
            {p.reviewCount && p.rating > 0
              ? `${p.rating.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}/5 · ${p.reviewCount} đánh giá`
              : ui("Chưa có đánh giá")}
          </button>
          <div className={styles.price} aria-live="polite">
            {offer ? (
              <>
                <span aria-label={ui("Giá sau giảm")}>{money(offer.price)}</span>{" "}
                <del aria-label={ui("Giá trước giảm")}>{money(p.price)}</del>
                <small>{ui("Giá dự kiến khi mua 1 sản phẩm với mã")} {offer.code}</small>
              </>
            ) : money(p.price)}
          </div>
          <div className={styles.stock}>
            <span className={available ? styles.inStock : styles.unavailable}>
              {available ? <Check size={16} /> : null}
              {!loaded
                ? ui("Đang cập nhật")
                : p.shopStatus === "suspended"
                  ? ui("Tạm ngừng bán")
                  : p.stock > 0 && !p.discontinued
                    ? ui("Còn hàng")
                    : ui("Hết hàng")}
            </span>
            {available && (
              <span>
                {ui("Còn")} {p.stock} {ui("sản phẩm")}{p.isSample ? " " + ui("· Dữ liệu mẫu") : ""}
              </span>
            )}
          </div>
          {made && (
            <div className={styles.productClaim}>
              <LabelBadge kind="made" claim={made} />
              <span>{ui("Xác minh cho đúng phân loại sản phẩm này.")}</span>
            </div>
          )}
          <div className={styles.selection}>
            {(p.variant || p.family) && (
              <div className={styles.variantRow}>
                <span>{ui("Phân loại")}</span>
                <div className={styles.variants}>
                  {products
                    .filter(
                      (x) =>
                        x.shopId === p.shopId &&
                        (p.family ? x.family === p.family : x.id === p.id),
                    )
                    .map((x) => (
                      <a
                        key={x.id}
                        href={"/product/" + encodeURIComponent(x.id)}
                        aria-current={x.id === p.id ? "page" : undefined}
                      >
                        {x.variant || ui("Tiêu chuẩn")}
                        {x.id === p.id && <Check size={16} />}
                        {x.stock === 0 ? " " + ui("· Hết hàng") : ""}
                      </a>
                    ))}
                </div>
              </div>
            )}
            <div className={styles.quantityRow}>
              <label htmlFor={id + "quantity"}>{ui("Số lượng")}</label>
              <div className={styles.quantity}>
                <button
                  aria-label={ui("Giảm số lượng")}
                  disabled={!available || (n ?? 1) <= 1}
                  onClick={() => changeQuantity(-1)}
                >
                  <Minus size={16} />
                </button>
                <input
                  id={id + "quantity"}
                  aria-describedby={
                    n === null && available ? id + "quantity-error" : undefined
                  }
                  aria-invalid={n === null && available}
                  inputMode="numeric"
                  type="text"
                  pattern="[0-9]*"
                  autoComplete="off"
                  value={quantity}
                  maxLength={10}
                  disabled={!available}
                  onChange={(e) => setQuantity(e.target.value)}
                />
                <button
                  aria-label={ui("Tăng số lượng")}
                  disabled={!available || (n ?? 1) >= quantityLimit}
                  onClick={() => changeQuantity(1)}
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>
            {n === null && available && (
              <p
                id={id + "quantity-error"}
                className={styles.quantityError}
                role="alert"
              >
                {ui("Nhập số lượng nguyên từ 1 đến")} {quantityLimit}.
              </p>
            )}
          </div>
          <div className={styles.purchaseNotes}>
            <p>
              <Truck size={19} />
              {ui("Phí giao hàng được tính khi thanh toán")}
            </p>
            <a href="/policy?id=returns">
              <RotateCcw size={19} />
              {ui("Xem hướng dẫn đổi trả")}
            </a>
            <button
              onClick={() => {
                chooseTab("verification");
                tabRefs.current[3]?.focus({ preventScroll: true });
                detailsRef.current?.scrollIntoView({
                  block: "start",
                  behavior: "instant",
                });
              }}
            >
              <ShieldCheck size={19} />
              {ui("Tìm hiểu thông tin xác minh")}
            </button>
          </div>
          <div className={styles.buy}>
            <button
              className="cta outline"
              disabled={!available || n === null}
              onClick={() => n !== null && add(p, n)}
            >
              <ShoppingCart size={20} />
              {ui("Thêm vào giỏ")}
            </button>
            <button
              className="cta"
              disabled={!available || n === null}
              onClick={() => n !== null && add(p, n, true)}
            >
              {ui("Mua ngay")}
            </button>
          </div>
          {p.isSample && (
            <p className={styles.caption}>
              {ui("Thông tin mẫu phục vụ kiểm thử trên enab.")}
            </p>
          )}
        </section>
      </div>
      <section
        className={"surface " + styles.merchant}
        aria-label={ui("Thông tin gian hàng")}
      >
        <div className={styles.merchantIdentity}>
          <div className={styles.avatar}>
            {p.shopLogo && !logoBroken ? (
              <img
                src={p.shopLogo}
                alt={ui("Ảnh đại diện") + " " + ui(p.shop)}
                width={64}
                height={64}
                loading="lazy"
                onError={() => setLogoBroken(true)}
              />
            ) : (
              <Store size={28} aria-hidden="true" />
            )}
          </div>
          <div>
            <h2>{ui(p.shop)}</h2>
            {p.isSample && <p>{ui("Gian hàng minh họa")}</p>}
            <div className={styles.shopClaims}>
              {shopClaims.map((c) => (
                <LabelBadge key={c.id} kind={c.kind} claim={c} />
              ))}
            </div>
          </div>
        </div>
        {p.shopId && (
          <div className={styles.merchantActions}>
            <a className="cta outline" href={storeUrl(p.shopId)}>
              <Store size={18} />
              {ui("Xem gian hàng")}
            </a>
            <a
              className="cta outline"
              href={
                "/messages?" +
                new URLSearchParams({
                  shop: p.shop,
                  shopId: p.shopId,
                  product: p.id,
                })
              }
            >
              <MessageCircle size={18} />
              {ui("Nhắn tin")}
            </a>
          </div>
        )}
      </section>
      <section
        className={"surface " + styles.details}
        ref={detailsRef}
        aria-label={ui("Chi tiết sản phẩm")}
      >
        <div
          className={styles.tabs}
          role="tablist"
          aria-label={ui("Nội dung chi tiết sản phẩm")}
        >
          {tabs.map(([key, label], i) => (
            <button
              type="button"
              key={key}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              id={id + "tab-" + key}
              role="tab"
              aria-selected={tab === key}
              aria-controls={id + "panel-" + key}
              tabIndex={tab === key ? 0 : -1}
              onClick={() => chooseTab(key)}
              onKeyDown={(e) => tabKey(e, i)}
            >
              {ui(label)}
            </button>
          ))}
        </div>
        <div
          id={id + "panel-description"}
          className={styles.panel}
          role="tabpanel"
          aria-labelledby={id + "tab-description"}
          hidden={tab !== "description"}
          tabIndex={0}
        >
          <h2>{ui("Mô tả sản phẩm")}</h2>
          <p className={styles.description}>
            {ui(p.description ?? "") || ui("Gian hàng chưa bổ sung mô tả sản phẩm.")}
          </p>
          {p.referenceSource && (
            <details className={styles.sourceReference}>
              <summary>{ui("Nguồn dữ liệu tham chiếu")}</summary>
              <p>
                {ui("Thông tin minh họa được tham khảo từ")}{" "}
                <a
                  href={p.referenceSource.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {p.referenceSource.name}
                </a>
                {ui(". Nguồn tham khảo không phải xác minh xuất xứ hoặc nhãn hòa nhập của sản phẩm.")}
              </p>
            </details>
          )}
        </div>
        <div
          id={id + "panel-specifications"}
          className={styles.panel}
          role="tabpanel"
          aria-labelledby={id + "tab-specifications"}
          hidden={tab !== "specifications"}
          tabIndex={0}
        >
          <h2>{ui("Thông số sản phẩm")}</h2>
          <dl className={styles.specifications}>
            <dt>{ui("Mã sản phẩm")}</dt>
            <dd>{p.code || p.skuId || p.id}</dd>
            <dt>{ui("Ngành hàng")}</dt>
            <dd>{ui(p.category)}</dd>
            {p.variant && (
              <>
                <dt>{ui("Phân loại")}</dt>
                <dd>{ui(p.variant)}</dd>
              </>
            )}
            {p.origin && (
              <>
                <dt>{ui("Thông tin nguồn gốc")}</dt>
                <dd>{ui(p.origin)}</dd>
              </>
            )}
            {Object.entries(p.specifications ?? {})
              .filter(([, v]) => v.trim())
              .map(([key, value]) => (
                <div className={styles.specRow} key={key}>
                  <dt>{ui(specificationLabels[key] ?? key)}</dt>
                  <dd>{ui(value)}</dd>
                </div>
              ))}
          </dl>
          {!Object.keys(p.specifications ?? {}).length && (
            <p className={styles.caption}>
              {ui("Gian hàng chưa bổ sung thông số chi tiết khác cho sản phẩm này.")}
            </p>
          )}
        </div>
        <div
          id={id + "panel-shipping"}
          className={styles.panel}
          role="tabpanel"
          aria-labelledby={id + "tab-shipping"}
          hidden={tab !== "shipping"}
          tabIndex={0}
        >
          <h2>{ui("Vận chuyển & đổi trả")}</h2>
          <div className={styles.policyGrid}>
            <div>
              <h3>
                <Truck size={20} />
                {ui("Vận chuyển")}
              </h3>
              <p>
                {ui(p.shippingPolicy ?? "") ||
                  ui("Phí vận chuyển và hình thức giao hàng được hiển thị khi bạn nhập địa chỉ nhận hàng và rà soát đơn.")}
              </p>
              <a href="/policy?id=shipping">{ui("Xem chính sách vận chuyển")}</a>
            </div>
            <div>
              <h3>
                <RotateCcw size={20} />
                {ui("Đổi trả")}
              </h3>
              <p>
                {ui(p.returnPolicy ?? "") ||
                  ui(p.shopPolicy ?? "") ||
                  ui("Xem điều kiện và thời hạn áp dụng trong chính sách đổi trả. Bạn có thể gửi yêu cầu từ đơn hàng đã nhận.")}
              </p>
              <a href="/policy?id=returns">{ui("Xem chính sách đổi trả")}</a>
            </div>
          </div>
        </div>
        <div
          id={id + "panel-verification"}
          className={styles.panel}
          role="tabpanel"
          aria-labelledby={id + "tab-verification"}
          hidden={tab !== "verification"}
          tabIndex={0}
        >
          <h2>{ui("Thông tin xác minh")}</h2>
          <p>
            {ui("Nhãn sản xuất áp dụng cho đúng SKU; nhãn làm chủ và Vì NKT áp dụng cho chủ thể hoặc hoạt động đã được duyệt. Nhãn không bảo đảm chất lượng hoặc thời hạn giao hàng.")}
          </p>
          {claims.length ? (
            <div className={styles.claimDetails}>
              {claims.map((c) => (
                <article key={c.id}>
                  <LabelBadge kind={c.kind} claim={c} />
                  <h3>{labelDefinitions[c.kind].scope}</h3>
                  <p>{c.summary}</p>
                  <p className={styles.caption}>
                    {ui("Hiệu lực đến")}{" "}
                    {new Date(c.validUntil).toLocaleDateString("vi-VN")}.
                  </p>
                  <p>{labelDefinitions[c.kind].limits}</p>
                  <a
                    href={
                      "/trust?" +
                      new URLSearchParams({
                        id: c.kind,
                        claimId: c.id,
                        report: "1",
                      })
                    }
                  >
                    {ui("Xem hồ sơ công khai hoặc báo sai thông tin")}
                  </a>
                </article>
              ))}
            </div>
          ) : (
            <p>
              {ui("Chưa có nhãn xác minh công khai còn hiệu lực cho sản phẩm hoặc gian hàng này.")}
            </p>
          )}
          <a href="/trust">{ui("Hiểu ý nghĩa và phạm vi các nhãn trên enab.")}</a>
        </div>
      </section>
      <div id="product-reviews" className={styles.reviews} tabIndex={-1}>
        <ShopReviews items={[p]} />
      </div>
      {recommendations.length > 0 && (
        <section
          className={styles.recommendations}
          aria-labelledby={id + "recommendations"}
        >
          <div className={styles.sectionHeading}>
            <h2 id={id + "recommendations"}>{ui("Có thể bạn cũng thích")}</h2>
            <a href="/products">
              {ui("Khám phá sản phẩm")} <ChevronRight size={18} />
            </a>
          </div>
          <Cards items={recommendations} />
        </section>
      )}
      {zoomOpen && (
        <Sheet title={ui("Hình ảnh:") + " " + ui(p.name)} close={() => setZoomOpen(false)}>
          <div className={styles.zoomControls}>
            <button
              className="cta outline"
              aria-label={ui("Thu nhỏ ảnh")}
              disabled={zoom <= 1}
              onClick={() => setZoom((v) => Math.max(1, v - 0.25))}
            >
              <ZoomOut size={20} />
            </button>
            <output aria-live="polite">{Math.round(zoom * 100)}%</output>
            <button
              className="cta outline"
              aria-label={ui("Phóng lớn ảnh")}
              disabled={zoom >= 3}
              onClick={() => setZoom((v) => Math.min(3, v + 0.25))}
            >
              <ZoomIn size={20} />
            </button>
            <button className="cta outline" onClick={() => setZoom(1)}>
              {ui("Vừa khung")}
            </button>
          </div>
          <div
            className={styles.zoomViewport}
            tabIndex={0}
            aria-label={ui("Ảnh phóng to, có thể cuộn để xem chi tiết")}
          >
            <div style={{ width: zoom * 100 + "%", height: zoom * 100 + "%" }}>
              <img src={image.src} alt={ui(image.alt || p.name)} />
            </div>
          </div>
          {images.length > 1 && (
            <div className={styles.zoomNavigation}>
              <button
                className="cta outline"
                aria-label={ui("Ảnh trước")}
                onClick={() => changeImage(selected - 1)}
              >
                <ChevronLeft size={20} />
              </button>
              <span>
                {ui("Ảnh")} {selected + 1} / {images.length}
              </span>
              <button
                className="cta outline"
                aria-label={ui("Ảnh tiếp theo")}
                onClick={() => changeImage(selected + 1)}
              >
                <ChevronRight size={20} />
              </button>
            </div>
          )}
        </Sheet>
      )}
      {shareLink && (
        <Sheet title={ui("Chia sẻ sản phẩm")} close={() => setShareLink("")}>
          <p>{ui("Bạn có thể chọn và sao chép liên kết bên dưới.")}</p>
          <label className={styles.shareField}>
            {ui("Liên kết sản phẩm")}
            <input
              value={shareLink}
              readOnly
              onFocus={(e) => e.target.select()}
            />
          </label>
        </Sheet>
      )}
    </div>
  );
}
