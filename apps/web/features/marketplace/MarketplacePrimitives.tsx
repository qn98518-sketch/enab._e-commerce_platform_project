"use client";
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
  Shirt,
  Lamp,
  Gift,
  BookOpen,
  Monitor,
  Flower2,
  Coffee,
  X,
  Palette,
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
const icons = [Palette, Shirt, Lamp, Flower2, Monitor, Coffee, BookOpen, Gift];
export const activeCats = cats
  .map((name, i) => ({
    name,
    Icon: icons[i],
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
  const { fav, like } = useMarket();
  const on = fav.includes(p.id);
  return (
    <button
      aria-label={"Yêu thích " + p.name}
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
  const { add } = useMarket();
  return (
    <div className="tiles">
      {items.map((p) => (
        <article className="tile" key={p.id}>
          <a className="pLink" href={"/product/" + p.id}>
            <img loading="lazy" alt="" src={p.image} />
            <span>{p.name}</span>
          </a>
          <Like p={p} />
          <div className="info">
            {sampleIds.includes(p.id) && (
              <span className="inclusion-sample-tag">Sản phẩm mẫu</span>
            )}
            <strong>{money(p.price)}</strong>
            {hasValidClaim(p, "made") && <Badge made p={p} />}
            <a href={storeUrl(p.shopId!)}>{p.shop}</a>
            {hasValidClaim(p, "verified") && <Badge p={p} />}
          </div>
          <button
            className="cta"
            disabled={
              !p.stock || p.shopStatus === "suspended" || p.discontinued
            }
            onClick={() => add(p, 1, true)}
          >
            {p.shopStatus === "suspended"
              ? "Tạm ngừng bán"
              : p.stock
                ? "Mua ngay"
                : "Hết hàng"}
          </button>
        </article>
      ))}
    </div>
  );
}
export function Heading({ title, href }: { title: string; href?: string }) {
  return (
    <div className="sectionTitle">
      <h2>{title}</h2>
      {href && (
        <a href={href}>
          Xem tất cả <ChevronRight size={18} />
        </a>
      )}
    </div>
  );
}

export function Stores({ names }: { names: string[] }) {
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
                  <img key={p.id} alt="" src={p.image} />
                ))}
            </div>
            <strong>
              {shopName(products, n)}
              {products.some(
                (p) => p.shopId !== n && p.shop === shopName(products, n),
              ) && <small>Mã · {n}</small>}
              <ChevronRight size={18} />
            </strong>
          </a>
          {products.some((x) => x.shopId === n && x.verified) && (
            <Badge p={products.find((x) => x.shopId === n && x.verified)} />
          )}
        </article>
      ))}
    </div>
  ) : (
    <EmptyState
      icon={Store}
      title="Chưa có gian hàng phù hợp"
      description="Bạn có thể thử từ khóa khác hoặc tiếp tục khám phá những sản phẩm đang có trên enab."
      actions={[
        { label: "Khám phá sản phẩm", href: "/products" },
        { label: "Xem tất cả gian hàng", href: "/stores" },
      ]}
    />
  );
}
export function Empty() {
  return (
    <EmptyState
      icon={Search}
      title="Chưa tìm thấy nội dung phù hợp"
      description="Bạn có thể tiếp tục khám phá sản phẩm hoặc ghé thăm các gian hàng trên enab."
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
  const chain = categoryPath(categoryId);
  const parents = categoryPage ? chain.slice(0, -1) : chain;
  return (
    <nav className="crumb" aria-label="Đường dẫn">
      <a href="/">Trang chủ</a>
      <ChevronRight aria-hidden="true" size={15} />
      {(categoryId || categoryPage) && (
        <>
          <a href="/categories">Danh mục</a>
          <ChevronRight aria-hidden="true" size={15} />
        </>
      )}
      {parents.map(([id, label]) => (
        <Fragment key={id}>
          <a href={categoryHref(id)}>{label}</a>
          <ChevronRight aria-hidden="true" size={15} />
        </Fragment>
      ))}
      <span aria-current="page">{name}</span>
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
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    el.showModal();
    return () => {
      el.close();
      // React can remove the dialog before the native close action restores focus.
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      className="sheet"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-label={title}
    >
      <div>
        <div className="sheethead">
          <h2>{title}</h2>
          <button onClick={close} aria-label="Đóng">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
