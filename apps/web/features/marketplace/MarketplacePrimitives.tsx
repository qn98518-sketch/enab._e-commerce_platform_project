"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import {
  useRef,
  useEffect,
  Fragment,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import {
  ChevronRight,
  Heart,
  Store,
  Search,
  X,
} from "lucide-react";
import { money, type Product } from "@/features/catalog/model";
import { storeUrl, hasValidClaim } from "@/features/catalog/shops";
import EmptyState from "./EmptyState";
import {
  categoryHref,
  categoryNode,
  categoryPath,
  marketplaceCategoryId,
} from "@/features/catalog/categories";
import { LabelBadge } from "@/features/verification/PublicVerification";
import type { ClaimKind } from "@enab/shared/verification";

const shopBadgeOrder: readonly ClaimKind[] = [
  "verified",
  "owned",
  "inclusive",
  "benefit",
];

export type Go = (url: string) => void;
type Bag = Record<string, number>;
type Context = {
  go: Go;
  open: (s: string) => void;
  products: Product[];
  fav: string[];
  like: (id: string) => void;
  add: (item: Product, qty?: number, buy?: boolean) => void;
  notify: (s: string) => void;
};
export const Market = createContext<Context>(null!);
export const useMarket = () => useContext(Market);
const cats = [
  "Thủ công",
  "Thời trang",
  "Gia dụng",
  "Làm đẹp",
  "Công nghệ",
  "Thực phẩm",
  "Văn phòng phẩm",
  "Quà tặng",
];
const catImages = [
  "/categories/thu-cong.webp",
  "/categories/thoi-trang.webp",
  "/categories/gia-dung.webp",
  "/categories/lam-dep.webp",
  "/categories/cong-nghe.webp",
  "/categories/thuc-pham.webp",
  "/categories/van-phong-pham.webp",
  "/categories/qua-tang.webp",
];
export const activeCats = cats
  .map((name, i) => ({
    name,
    image: catImages[i],
    id: marketplaceCategoryId(name),
  }))
  .filter(({ id }) => categoryNode(id));
export const category = (name: string) =>
  "/products?category=" + encodeURIComponent(name);
export const shops = (items: Product[]) => [
  ...new Set(items.map((p) => p.shopId!)),
];
export const shopName = (items: Product[], id: string) =>
  items.find((p) => p.shopId === id)?.shop ?? id;

export function Badge({ made = false, p }: { made?: boolean; p?: Product }) {
  const kind = made ? "made" : "verified";
  return (
    <LabelBadge
      kind={kind}
      claim={p?.verificationClaims?.find((c) => c.kind === kind)}
    />
  );
}
export function Like({ p }: { p: Product }) {
  const ui = useTranslation();
  const { fav, like } = useMarket();
  const on = fav.includes(p.id);
  return (
    <button
      aria-label={ui("Yêu thích") + " " + ui(p.name)}
      className="heart"
      aria-pressed={on}
      onClick={() => like(p.id)}
    >
      <Heart size={20} fill={on ? "currentColor" : "none"} />
    </button>
  );
}

export function Cards({
  items,
  sampleIds = [],
}: {
  items: Product[];
  sampleIds?: readonly string[];
}) {
  const ui = useTranslation();
  const { add } = useMarket();
  return (
    <div className="tiles">
      {items.map((p) => {
        const hasMade = hasValidClaim(p, "made");
        const madeClaim = hasMade
          ? p.verificationClaims?.find(
              (c) => c.kind === "made" && c.skuId === (p.skuId ?? p.id),
            )
          : undefined;
        const shopKinds = shopBadgeOrder.filter((k) => hasValidClaim(p, k));
        return (
          <article className="tile" key={p.id}>
            <a className="pLink" href={"/product/" + p.id}>
              <img loading="lazy" alt="" src={p.image} />
              <span>{ui(p.name)}</span>
            </a>
            {hasMade && (
              <div className="tile-sku-badge">
                <LabelBadge kind="made" claim={madeClaim} compact />
              </div>
            )}
            <Like p={p} />
            <div className="info">
              {sampleIds.includes(p.id) && (
                <span className="inclusion-sample-tag">
                  {ui("Sản phẩm mẫu")}
                </span>
              )}
              <strong>{money(p.price)}</strong>
              <a className="tile-shop" href={storeUrl(p.shopId!)}>
                <Store size={13} aria-hidden="true" />
                <span>{ui(p.shop)}</span>
              </a>
              {shopKinds.length > 0 && (
                <div className="tile-badges">
                  {shopKinds.map((k) => (
                    <LabelBadge
                      key={k}
                      kind={k}
                      claim={p.verificationClaims?.find(
                        (c) => c.kind === k && c.skuId === null,
                      )}
                      compact
                    />
                  ))}
                </div>
              )}
            </div>
            <button
              className="cta"
              disabled={
                !p.stock || p.shopStatus === "suspended" || p.discontinued
              }
              aria-label={
                p.stock && p.shopStatus !== "suspended" && !p.discontinued
                  ? ui("Mua ngay") + " " + ui(p.name)
                  : undefined
              }
              onClick={() => add(p, 1, true)}
            >
              {p.shopStatus === "suspended"
                ? ui("Tạm ngừng bán")
                : p.stock
                  ? ui("Mua ngay")
                  : ui("Hết hàng")}
            </button>
          </article>
        );
      })}
    </div>
  );
}
export function Heading({ title, href }: { title: string; href?: string }) {
  const ui = useTranslation();
  return (
    <div className="sectionTitle">
      <h2>{ui(title)}</h2>
      {href && (
        <a href={href}>
          {ui("Xem tất cả")} <ChevronRight size={18} />
        </a>
      )}
    </div>
  );
}

export function Stores({ names }: { names: string[] }) {
  const ui = useTranslation();
  const { products } = useMarket();
  return names.length ? (
    <div className="stories">
      {names.map((n) => (
        <article key={n} className="verification-store-card">
          <a href={storeUrl(n)}>
            <div className="miniPics">
              {products
                .filter((i) => i.shopId === n)
                .slice(0, 3)
                .map((p) => (
                  <img
                    key={p.id}
                    alt=""
                    src={p.image}
                    loading="lazy"
                    decoding="async"
                  />
                ))}
            </div>
            <strong>
              {ui(shopName(products, n))}
              {products.some(
                (p) => p.shopId !== n && p.shop === shopName(products, n),
              ) && (
                <small>
                  {ui("Mã ·")} {n}
                </small>
              )}
              <ChevronRight size={18} />
            </strong>
          </a>
          {(() => {
            const sample = products.find((x) => x.shopId === n);
            if (!sample) return null;
            const kinds = shopBadgeOrder.filter((k) => hasValidClaim(sample, k));
            if (!kinds.length) return null;
            return (
              <div className="tile-badges">
                {kinds.map((k) => (
                  <LabelBadge
                    key={k}
                    kind={k}
                    claim={sample.verificationClaims?.find(
                      (c) => c.kind === k && c.skuId === null,
                    )}
                    compact
                  />
                ))}
              </div>
            );
          })()}
        </article>
      ))}
    </div>
  ) : (
    <EmptyState
      icon={Store}
      title={ui("Chưa có gian hàng phù hợp")}
      description={ui(
        "Bạn có thể thử từ khóa khác hoặc tiếp tục khám phá những sản phẩm đang có trên enab.",
      )}
      actions={[
        { label: "Khám phá sản phẩm", href: "/products" },
        { label: "Xem tất cả gian hàng", href: "/stores" },
      ]}
    />
  );
}
export function Empty() {
  const ui = useTranslation();
  return (
    <EmptyState
      icon={Search}
      title={ui("Chưa tìm thấy nội dung phù hợp")}
      description={ui(
        "Bạn có thể tiếp tục khám phá sản phẩm hoặc ghé thăm các gian hàng trên enab.",
      )}
      actions={[
        { label: "Khám phá sản phẩm", href: "/products" },
        { label: "Xem gian hàng", href: "/stores" },
      ]}
    />
  );
}
export function Crumb({
  name,
  categoryId = "",
  categoryPage = false,
}: {
  name: string;
  categoryId?: string;
  categoryPage?: boolean;
}) {
  const ui = useTranslation();
  const chain = categoryPath(categoryId);
  const parents = categoryPage ? chain.slice(0, -1) : chain;
  return (
    <nav className="crumb" aria-label={ui("Đường dẫn")}>
      <a href="/">{ui("Trang chủ")}</a>
      <ChevronRight aria-hidden="true" size={15} />
      {(categoryId || categoryPage) && (
        <>
          <a href="/categories">{ui("Danh mục")}</a>
          <ChevronRight aria-hidden="true" size={15} />
        </>
      )}
      {parents.map(([id, label]) => (
        <Fragment key={id}>
          <a href={categoryHref(id)}>{ui(label)}</a>
          <ChevronRight aria-hidden="true" size={15} />
        </Fragment>
      ))}
      <span aria-current="page">{ui(name)}</span>
    </nav>
  );
}
export function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ui = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const leaving = useRef<Animation | null>(null);
  function dismiss() {
    const dialog = ref.current;
    if (!dialog || leaving.current) return;
    if (
      !dialog.animate ||
      document.body.classList.contains("still") ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      close();
      return;
    }
    const exit = dialog.animate(
      [
        { opacity: 1, translate: "0 0" },
        { opacity: 0, translate: "0 5px" },
      ],
      {
        duration: 125,
        easing: "ease-in",
        fill: "forwards",
        id: "enab-sheet-exit",
      },
    );
    leaving.current = exit;
    exit.onfinish = () => {
      if (dialog.isConnected) close();
    };
  }
  useEffect(() => {
    const el = ref.current!;
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    el.showModal();
    return () => {
      leaving.current?.cancel();
      leaving.current = null;
      el.close();
      // React can remove the dialog before the native close action restores focus.
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      className="sheet"
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target === ref.current) dismiss();
      }}
      aria-label={ui(title)}
    >
      <div>
        <div className="sheethead">
          <h2>{ui(title)}</h2>
          <button onClick={dismiss} aria-label={ui("Đóng")}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
