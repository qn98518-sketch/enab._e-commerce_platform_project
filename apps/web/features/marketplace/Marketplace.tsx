"use client";
import SellerFinance from "@/features/workspace/SellerFinance";
import WorkspacePage from "@/features/workspace/WorkspacePage";
import { WorkspacePolicyPage } from "@/features/workspace/Policies";
import { workspaceRequest } from "@/features/workspace/api";
import { useState, useRef, useEffect, useLayoutEffect } from "react";
import {
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Mic,
  Menu,
  MessageCircle,
  ShoppingCart,
  FileText,
  Store,
  CircleHelp,
  Accessibility,
  Search,
  House,
  LayoutGrid,
  X,
  Pause,
  Play,
} from "lucide-react";
import {
  gateway,
  initial,
  remote,
  read,
  save,
  normalize,
  type Product,
} from "@/features/catalog/model";
import {
  usePublicCollections,
  collectionProducts,
} from "@/features/discovery/collections";
import {
  sessionChanged,
  observeAuth,
  currentAccount,
  syncAccount,
} from "@/lib/auth/session";
import { shoppingSignInUrl } from "@/lib/auth/shopping-return";
import { accountRequest } from "@/features/account/account-api";
import {
  accessibilitySchema,
  accessibilityDefaults,
} from "@enab/shared/account";
import {
  byPublication,
  bySales,
  salesPeriod,
} from "@/features/catalog/ranking";
import { publicCatalog, resolveShop } from "@/features/catalog/shops";
import { shoppingNeeds } from "@/features/discovery/shoppingNeeds";
import SellerEntry from "@/features/seller/SellerEntry";
import { ManualFulfilmentReview } from "@/features/fulfilment/Fulfilment";
import Checkout from "@/features/checkout/Checkout";
import CloudCheckout from "@/features/checkout/CloudCheckout";
import {
  announceCart,
  cartChanged,
  commerceRequest,
} from "@/features/checkout/commerce-api";
import type { CartSnapshot } from "@enab/shared/checkout";
import ShoppingAccess from "@/features/checkout/ShoppingAccess";
import Portals from "@/features/portals/Portals";
import {
  HomeClose,
  NeedsRail,
  Entrances,
  InclusiveLinks,
  Journey,
  CollectionGrid,
  Offer,
  StoryGrid,
  publishedStory,
  hasPublishedStories,
} from "@/features/discovery/Discovery";
import { categoryHref } from "@/features/catalog/categories";
import Information from "@/features/information/Information";
import BuyerPurchases from "@/features/account/BuyerPurchases";
import BuyerAccount from "@/features/account/BuyerAccount";
import AccountMenuAvatar from "@/features/account/AccountAvatar";
import categoryPopup from "./category-popup.module.css";
import InclusiveMenu from "./InclusiveMenu";
import {
  VerificationCenter,
  VerificationDirectory,
} from "@/features/verification/PublicVerification";
import { VerificationReport } from "@/features/verification/VerificationReport";
import VerificationReview from "@/features/verification/VerificationReview";
import { needs } from "@/features/business/businessCatalog";
import {
  type Go,
  Market,
  useMarket,
  activeCats,
  shops,
  Badge,
  Cards,
  Heading,
  Stores,
  Empty,
  Sheet,
} from "./MarketplacePrimitives";
import { Listing, Detail, Shop, DiscoveryPage } from "./MarketplaceViews";
type Bag = Record<string, number>;
const ecosystem = [
  ["Marketplace", "/"],
  ["Academy", "/academy"],
  ["Community", "/community"],
  ["Business", "/business"],
  ["Kênh người bán", "/seller"],
  ["Trợ giúp", "/help"],
];
const nav = [
  ["Mua sắm hòa nhập", "/inclusive"],
  ["Câu chuyện", "/stories"],
  ["Hàng mới", "/products?sort=new"],
  ["Ưu đãi", "/offers"],
  ["Bộ sưu tập", "/collections"],
  ["Gian hàng", "/stores"],
];
const availableNav = (items: Product[]) =>
  nav.filter(
    ([, href]) =>
      href !== "/products?sort=new" || items.some((p) => p.publishedAt),
  );
const campaignSlides = [
  [
    "Mỗi sản phẩm.",
    "Một khả năng.",
    "Khám phá những sản phẩm do người khuyết tật tham gia sản xuất.",
    "Khám phá ngay",
    "/products?made=1",
    "/hero.jpg",
    "Người thợ ngồi xe lăn giới thiệu chiếc túi đan tại xưởng",
  ],
  [
    "Từng sợi mây.",
    "Một chiếc giỏ.",
    "Gặp những người thợ đưa chất liệu tự nhiên vào cuộc sống hằng ngày.",
    "Đọc câu chuyện",
    "/stories/detail?id=weave",
    "/story1.jpg",
    "Đôi tay người thợ đan mây",
  ],
  [
    "Gốm thủ công.",
    "Dấu ấn riêng.",
    "Tìm những món đồ gốm cho bàn ăn và góc bếp của bạn.",
    "Xem bộ sưu tập",
    "/products?q=đĩa",
    "/story2.jpg",
    "Đôi tay người thợ tạo hình gốm",
  ],
] as const;
function Categories() {
  return (
    <div className="catrow">
      {activeCats.map(({ name, Icon, id }) => (
        <a key={id} href={categoryHref(id)}>
          <span>
            <Icon size={29} />
          </span>
          {name}
        </a>
      ))}
    </div>
  );
}
function ServiceSwitcher({ path }: { path: string }) {
  const active = ecosystem.slice(1).find((x) => x[1] === path)?.[1] ?? "/";
  return (
    <>
      <a className="skip" href="#main">
        Bỏ qua điều hướng
      </a>
      <nav
        className={path === "/business" ? "eco biz-switcher" : "eco"}
        aria-label="Hệ sinh thái"
      >
        <div className="shell">
          {ecosystem.map(([name, url], i) => (
            <a
              href={url}
              key={name}
              aria-current={active === url ? "page" : undefined}
            >
              {i === 4 ? (
                <Store size={16} />
              ) : i === 5 ? (
                <CircleHelp size={16} />
              ) : null}
              {name}
            </a>
          ))}
        </div>
      </nav>
    </>
  );
}
const businessNav = [
  ["Tổng quan", "/business", "home"],
  ["Sản phẩm", "/business?view=catalog", "catalog"],
  ["Nhà cung cấp", "/business?view=suppliers", "suppliers"],
  ["Yêu cầu của tôi", "/business?view=requests", "requests"],
];
function Header({
  params,
  replaceFilters,
  path,
  count,
  q,
}: {
  path: string;
  count: number;
  params: URLSearchParams;
  replaceFilters: Go;
  q: string;
}) {
  const { go, open, notify, products } = useMarket();
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => setRecent(read("recentSearch", [])), []);

  const business = path === "/business";
  const view = params.get("view") || "home";
  const active =
    view === "product"
      ? "catalog"
      : view === "supplier"
        ? "suppliers"
        : view === "new"
          ? "requests"
          : view;
  const liveSearch = business && (view === "catalog" || view === "suppliers");
  function updateQuery(value: string) {
    setQuery(value);
    if (liveSearch) {
      const next = new URLSearchParams(params);
      if (value) next.set("q", value);
      else next.delete("q");
      replaceFilters("/business?" + next);
    }
  }
  const [query, setQuery] = useState(q),
    [voice, setVoice] = useState(false),
    [listening, listen] = useState(false);
  const recognition = useRef<{ abort: () => void } | null>(null);
  useEffect(() => {
    setQuery(q);
  }, [q, path, view]);
  useEffect(() => {
    setVoice(
      "SpeechRecognition" in window || "webkitSpeechRecognition" in window,
    );
    return () => recognition.current?.abort();
  }, []);
  function dictate() {
    if (listening) {
      recognition.current?.abort();
      return;
    }
    const w = window as any;
    const api = new (w.SpeechRecognition || w.webkitSpeechRecognition)();
    recognition.current = api;
    api.lang = "vi-VN";
    api.onresult = (e: any) => {
      updateQuery(e.results[0][0].transcript);
      document.getElementById("query")?.focus();
    };
    api.onend = () => listen(false);
    api.onerror = () => notify("Không nhận được giọng nói. Hãy nhập từ khóa.");
    api.start();
    listen(true);
  }
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const mq = matchMedia(
      business ? "(max-width:1100px)" : "(max-width:820px)",
    );
    const update = () => setCompact(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [business]);
  return (
    <>
      <header className={business ? "mast biz-header" : "mast"}>
        <div className="shell topbar">
          <a
            className="wordmark"
            href={business ? "/business" : "/"}
            aria-label={business ? "enab. Business" : "enab. Trang chủ"}
          >
            <img
              alt="enab."
              src={business ? "/business-logo.png" : "/logo.svg"}
            />
          </a>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (business) {
                if (liveSearch) updateQuery(query.trim());
                else
                  go(
                    "/business?view=catalog" +
                      (query.trim()
                        ? "&q=" + encodeURIComponent(query.trim())
                        : ""),
                  );
                return;
              }
              if (query.trim()) {
                const next = [
                  query.trim(),
                  ...recent.filter((t) => t !== query.trim()),
                ].slice(0, 6);
                setRecent(next);
                try {
                  save("recentSearch", next);
                } catch {}
              }
              go(
                "/products" +
                  (query.trim()
                    ? "?q=" + encodeURIComponent(query.trim())
                    : ""),
              );
            }}
          >
            <Search aria-hidden="true" className="searchIcon" size={21} />
            <input
              id="query"
              list={business ? undefined : "search-suggestions"}
              type="search"
              aria-label={
                business
                  ? "Tìm sản phẩm, nhà cung cấp"
                  : "Tìm sản phẩm, gian hàng"
              }
              value={query}
              onChange={(e) => updateQuery(e.target.value)}
              placeholder={
                listening
                  ? "Đang nghe…"
                  : compact
                    ? business
                      ? "Tìm hàng B2B…"
                      : "Tìm sản phẩm…"
                    : business
                      ? "Tìm sản phẩm, nhà cung cấp…"
                      : "Tìm sản phẩm, gian hàng…"
              }
            />
            {!business && (
              <datalist id="search-suggestions">
                {(query.trim()
                  ? [
                      ...new Set([
                        ...products.map((p) => p.name),
                        ...products.map((p) => p.shop),
                        ...activeCats.map(({ name }) => name),
                      ]),
                    ]
                      .filter((n) => normalize(n).includes(normalize(query)))
                      .slice(0, 6)
                  : recent
                ).map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            )}
            {voice && (
              <button
                type="button"
                aria-label={listening ? "Dừng nghe" : "Tìm bằng giọng nói"}
                aria-pressed={listening}
                onClick={dictate}
              >
                <Mic size={20} />
              </button>
            )}
            <button className="submit" aria-label="Tìm kiếm">
              <span>Tìm kiếm</span>
              <Search size={21} />
            </button>
          </form>
          <div className="quick">
            <a href="/messages" aria-label="Tin nhắn">
              <MessageCircle />
              <span>Tin nhắn</span>
            </a>
            <a href="/account" aria-label="Tài khoản">
              <AccountMenuAvatar />
              <span>Tài khoản</span>
            </a>
            {business ? (
              <a href="/business?view=new" aria-label="Yêu cầu báo giá">
                <FileText />
                <span>Yêu cầu báo giá</span>
              </a>
            ) : (
              <a href="/cart" aria-label={"Giỏ hàng (" + count + ")"}>
                <ShoppingCart />
                <span>Giỏ hàng</span>
                <b aria-live="polite">{count}</b>
              </a>
            )}
            <button onClick={() => open("access")} aria-label="Trợ năng">
              <Accessibility />
            </button>
            <button aria-label="Mở menu" onClick={() => open("menu")}>
              <Menu />
            </button>
          </div>
        </div>
        <nav
          className="shopnav"
          aria-label={business ? "Mua hàng doanh nghiệp" : "Mua sắm"}
        >
          <div className="shell">
            <button onClick={() => open("cats")}>
              <Menu size={20} />
              {business ? "Danh mục B2B" : "Danh mục"}
              <ChevronDown size={16} />
            </button>
            {(business ? businessNav : availableNav(products)).map(
              ([name, url, key]) =>
                !business && url === "/inclusive" ? (
                  <InclusiveMenu
                    key={name}
                    path={path}
                    made={params.get("made") === "1"}
                  />
                ) : (
                  <a
                    key={name}
                    href={url}
                    aria-current={
                      business && key === active ? "page" : undefined
                    }
                  >
                    {name}
                  </a>
                ),
            )}
            <button onClick={() => open("access")}>
              <Accessibility size={21} />
              Trợ năng
            </button>
          </div>
        </nav>
      </header>
      {!business && (
        <nav className="bottomnav" aria-label="Điều hướng nhanh">
          <a aria-current={path === "/" ? "page" : undefined} href="/">
            <House />
            Trang chủ
          </a>
          <button onClick={() => open("cats")}>
            <LayoutGrid />
            Danh mục
          </button>
          <button
            onClick={() => {
              window.scrollTo(0, 0);
              document.getElementById("query")?.focus();
            }}
          >
            <Search />
            Tìm kiếm
          </button>
          <a href="/cart">
            <ShoppingCart />
            Giỏ hàng {count || ""}
          </a>
          <a href="/account" aria-label="Tài khoản">
            <AccountMenuAvatar />
            Tài khoản
          </a>
        </nav>
      )}
    </>
  );
}
function Hero({
  reducedMotion,
  slides,
}: {
  reducedMotion: boolean;
  slides: (typeof campaignSlides)[number][];
}) {
  const [paused, setPaused] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const canRotate = slides.length > 1;
  const playing = canRotate && !paused && !hovered && !focused && !hidden;
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setPaused(reducedMotion || media.matches);
    const visibility = () => setHidden(document.hidden);
    sync();
    visibility();
    media.addEventListener("change", sync);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      media.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [reducedMotion]);
  const [index, set] = useState(0),
    start = useRef<number | null>(null);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(
      () => set((i) => (i + 1) % slides.length),
      5000,
    );
    return () => window.clearTimeout(timer);
  }, [playing, index, slides.length]);
  const s = slides[index];
  const step = (n: number) =>
    set((i) => (i + n + slides.length) % slides.length);
  return (
    <section
      aria-label="Bộ sưu tập nổi bật"
      className="campaign"
      aria-roledescription={canRotate ? "Trình chiếu" : undefined}
      tabIndex={canRotate ? 0 : undefined}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      onKeyDown={(e) => {
        if (!canRotate || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)
          return;
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          step(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}
      onTouchStart={(e) => {
        start.current = e.touches[0].clientX;
      }}
      onTouchCancel={() => {
        start.current = null;
      }}
      onTouchEnd={(e) => {
        if (canRotate && start.current !== null) {
          const dx = e.changedTouches[0].clientX - start.current;
          if (Math.abs(dx) > 65) step(dx < 0 ? 1 : -1);
        }
        start.current = null;
      }}
    >
      <div className="campaignPhoto">
        <img key={index} src={s[5]} alt={s[6]} fetchPriority="high" />
      </div>
      <div
        className="copy"
        aria-live={playing ? "off" : "polite"}
        aria-atomic="true"
      >
        <h1>
          {s[0]}
          <br />
          <span>{s[1]}</span>
        </h1>
        <p>
          {slides.map((slide, i) => (
            <span key={i} aria-hidden={i !== index}>
              {slide[2]}
            </span>
          ))}
        </p>
        <a href={s[4]} className="cta amber">
          {s[3]}
          <ArrowRight size={20} />
        </a>
      </div>
      {canRotate && (
        <div className="pager">
          {slides.map((slide, i) => (
            <button
              key={slide[4]}
              aria-label={slide[0]}
              aria-pressed={i === index}
              onClick={() => set(i)}
            >
              <i />
            </button>
          ))}
        </div>
      )}
      {canRotate && (
        <div className="arrows">
          <button
            aria-label={paused ? "Phát trình chiếu" : "Tạm dừng trình chiếu"}
            onClick={() => {
              // Explicit play resumes even while the control still has focus.
              if (paused) {
                setHovered(false);
                setFocused(false);
              }
              setPaused(!paused);
            }}
          >
            {paused ? <Play size={19} /> : <Pause size={19} />}
          </button>
          <button aria-label="Ảnh trước" onClick={() => step(-1)}>
            <ChevronLeft />
          </button>
          <button aria-label="Ảnh sau" onClick={() => step(1)}>
            <ChevronRight />
          </button>
        </div>
      )}
    </section>
  );
}
function Home({ reducedMotion }: { reducedMotion: boolean }) {
  const { products } = useMarket();
  const pick = (ids: string[]) =>
    ids
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is Product => !!p);
  const recommended = remote
    ? products.slice(0, 10)
    : pick(["1", "12", "10", "6", "16", "13", "24", "8", "2", "29"]);
  const madeProducts = products.filter((p) => p.made).slice(0, 5);
  const newest = byPublication(products).slice(0, 5);
  const period = salesPeriod(products);
  const availableCollections = (usePublicCollections() ?? []).filter(
    (collection) => collectionProducts(collection, products).length > 0,
  );
  const featuredCollections = availableCollections.slice(0, 4);
  const moreCollections = availableCollections.slice(4);
  const featuredShops = shops(products).slice(0, 3);
  const slides = campaignSlides.filter(([, , , , destination]) => {
    if (destination === "/products?made=1") return madeProducts.length > 0;
    if (destination === "/stories/detail?id=weave")
      return Boolean(publishedStory("weave"));
    return products.some((p) => normalize(p.name).includes("dia"));
  });
  return (
    <div className="shell landing">
      {slides.length > 0 ? (
        <Hero
          key={slides.map((slide) => slide[4]).join(",")}
          reducedMotion={reducedMotion}
          slides={slides}
        />
      ) : (
        <h1>enab. Marketplace</h1>
      )}
      <Entrances hasMadeProducts={madeProducts.length > 0} />
      {activeCats.length > 0 && (
        <>
          <Heading title="Khám phá danh mục" href="/categories" />
          <Categories />
        </>
      )}
      {madeProducts.length > 0 && (
        <>
          <Heading
            title="Sản phẩm do người khuyết tật làm ra"
            href="/products?made=1"
          />
          <Cards items={madeProducts} />
        </>
      )}
      {hasPublishedStories && (
        <>
          <Heading title="Mỗi sản phẩm, một câu chuyện." href="/stories" />
          <StoryGrid home />
        </>
      )}
      {!remote && <Offer />}
      {recommended.length > 0 && (
        <>
          <Heading title="Lựa chọn cho mỗi ngày" href="/products" />
          <Cards items={recommended} />
        </>
      )}
      {featuredCollections.length > 0 && (
        <>
          <Heading title="Bộ sưu tập dành cho bạn" href="/collections" />
          <CollectionGrid items={featuredCollections} />
        </>
      )}
      {moreCollections.length > 0 && (
        <>
          <Heading title="Khám phá thêm" href="/collections" />
          <CollectionGrid items={moreCollections} />
        </>
      )}
      <Journey />
      <NeedsRail items={shoppingNeeds} />
      {period && (
        <>
          <Heading title="Bán chạy" href="/products?sort=best" />
          <p className="sales-period">Theo số lượng bán hợp lệ · {period}</p>
          <Cards items={bySales(products).slice(0, 5)} />
        </>
      )}
      {newest.length > 0 && (
        <>
          <Heading title="Hàng mới" href="/products?sort=new" />
          <Cards items={newest} />
        </>
      )}
      <InclusiveLinks products={products} />
      {featuredShops.length > 0 && (
        <>
          <Heading title="Gian hàng nổi bật" href="/stores" />
          <Stores names={featuredShops} />
        </>
      )}
      <HomeClose />
    </div>
  );
}
const titles: Record<string, string> = {
  menu: "Menu",
  cats: "Danh mục sản phẩm",
  access: "Trợ năng",
  trust: "Thông tin xác minh",
  share: "Chia sẻ sản phẩm",
};
export default function Marketplace({
  initialRoute,
}: {
  initialRoute: string;
}) {
  const [route, setRoute] = useState(initialRoute),
    [sheet, open] = useState(""),
    [sessionRevision, setSessionRevision] = useState(0),
    [products, setProducts] = useState<Product[]>(
      remote ? [] : publicCatalog(initial, false),
    ),
    [cart, setBag] = useState<Bag>({}),
    [fav, setFav] = useState<string[]>([]),
    [status, notify] = useState(""),
    [size, resize] = useState(100),
    [contrast, setContrast] = useState(false),
    [motion, setMotion] = useState(false),
    [loaded, ready] = useState(false),
    [error, fail] = useState(false);
  const backScroll = useRef<number | null>(null);
  const shoppingPending = useRef(false);
  const [requested, search] = route.split("?"),
    path =
      requested === "/product"
        ? "/product/" + (new URLSearchParams(search).get("id") || "")
        : (
            {
              "/home": "/",
              "/search": "/products",
              "/inclusive/made": "/products",
              "/auth": "/account",
              "/account/messages": "/messages",
              "/account/orders": "/orders",
              "/rfq": "/business",
              "/business/catalogue": "/business",
              "/sell": "/seller",
            } as Record<string, string>
          )[requested] || requested,
    params = new URLSearchParams(search),
    p = products.find((x) => x.id === path.slice(9));
  if (requested === "/inclusive/made") params.set("made", "1");
  if (requested === "/auth") params.set("view", "signin");
  if (requested === "/rfq") params.set("view", "new");
  if (requested === "/business/catalogue") params.set("view", "catalog");
  if (requested === "/store" && !params.has("shop"))
    params.set("shop", params.get("name") || "Nhà Mây");
  const purchase =
    path === "/checkout" && params.has("buy")
      ? {
          id: params.get("buy")!,
          quantity: Number(params.get("quantity") ?? 1),
        }
      : undefined;
  const checkout = [
    "/cart",
    "/checkout",
    "/shared",
    "/success",
    "/orders",
  ].includes(path);
  function load() {
    fail(false);
    gateway
      .list()
      .then((items) => setProducts(publicCatalog(items)))
      .catch(() => fail(true))
      .finally(() => ready(true));
  }
  useEffect(() => {
    setBag(remote ? {} : read("cart", {}));
    setFav(remote ? [] : read("favorites", []));
    if (remote && currentAccount())
      void workspaceRequest<{ product_id: string }[]>("/preferences/favorites")
        .then((rows) => setFav(rows.map((r) => r.product_id)))
        .catch(() => {});
    resize(read("size", 100));
    setContrast(read("contrast", false));
    setMotion(read("motion", false));
    const previousScrollRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    const change = (event: PopStateEvent) => {
      open("");
      backScroll.current = event.state?.enabScrollY ?? 0;
      setRoute(location.pathname + location.search);
    };
    const resetSessionViews = () => {
      open("");
      notify("");
      setBag(remote ? {} : read("cart", {}));
      if (remote && currentAccount())
        void commerceRequest<CartSnapshot>("/cart")
          .then(announceCart)
          .catch(() => {});
      setFav(remote ? [] : read("favorites", []));
      if (remote && currentAccount())
        void workspaceRequest<{ product_id: string }[]>(
          "/preferences/favorites",
        )
          .then((rows) => setFav(rows.map((r) => r.product_id)))
          .catch(() => {});
      setSessionRevision((revision) => revision + 1);
    };
    const restorePage = (event: PageTransitionEvent) => {
      if (event.persisted) resetSessionViews();
    };
    const sync = (e: StorageEvent) => {
      if (e.key === null) resetSessionViews();
      if (!remote && e.key === "enab.cart") setBag(read("cart", {}));
      if (e.key === "enab.published" || e.key?.startsWith("enab:seller:shop:"))
        load();
    };
    const stopAuth = observeAuth();
    const updateCart = (event: Event) => {
      const d = (
        event as CustomEvent<{ accountId?: string; snapshot: CartSnapshot }>
      ).detail;
      if (d.accountId === currentAccount()?.id && d.snapshot)
        setBag(
          Object.fromEntries(
            d.snapshot.lines.map((l) => [l.productId, l.quantity]),
          ),
        );
    };
    window.addEventListener(cartChanged, updateCart);
    const refreshCatalog = () => {
      if (
        remote &&
        !["/messages", "/seller"].includes(location.pathname) &&
        !document.hidden
      )
        void gateway
          .list()
          .then((data) => setProducts(publicCatalog(data)))
          .catch(() =>
            setProducts((previous) =>
              publicCatalog(
                previous.map((p) => ({ ...p, verificationClaims: [] })),
              ),
            ),
          );
    };
    window.addEventListener("focus", refreshCatalog);
    const claimsRefresh = setInterval(refreshCatalog, 60000);
    const applyAccessibility = (event: Event) => {
      const parsed = accessibilitySchema.safeParse(
        (event as CustomEvent).detail,
      );
      if (parsed.success) {
        resize(parsed.data.fontScale);
        setContrast(parsed.data.contrast);
        setMotion(parsed.data.reducedMotion);
      }
    };
    window.addEventListener("enab:accessibility-changed", applyAccessibility);
    window.addEventListener(sessionChanged, resetSessionViews);
    window.addEventListener("pageshow", restorePage);
    window.addEventListener("popstate", change);
    window.addEventListener("storage", sync);
    window.addEventListener("enab:shop-updated", load);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      stopAuth();
      window.removeEventListener(cartChanged, updateCart);
      window.removeEventListener("focus", refreshCatalog);
      clearInterval(claimsRefresh);
      window.removeEventListener(
        "enab:accessibility-changed",
        applyAccessibility,
      );
      window.removeEventListener(sessionChanged, resetSessionViews);
      window.removeEventListener("pageshow", restorePage);
      window.removeEventListener("popstate", change);
      window.removeEventListener("storage", sync);
      window.removeEventListener("enab:shop-updated", load);
      window.history.scrollRestoration = previousScrollRestoration;
    };
  }, []);
  useEffect(() => {
    // The inbox does not depend on catalog data, except legacy shop-name/product links.
    // Fetch the catalog on first use instead of competing with private inbox requests.
    const needsCatalog =
      path !== "/seller" &&
      (path !== "/messages" ||
        params.has("product") ||
        (params.has("shop") && !params.has("shopId")));
    if (!loaded && needsCatalog) load();
    // Route changes are the trigger; load/params are recreated by this small client router.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, route, loaded]);
  useLayoutEffect(() => {
    if (backScroll.current === null) return;
    window.scrollTo({ top: backScroll.current, behavior: "instant" });
    backScroll.current = null;
  }, [route]);
  useEffect(() => {
    document.documentElement.style.fontSize = size + "%";
    document.body.classList.toggle("contrast", contrast);
    document.body.classList.toggle("still", motion);
    if (loaded) {
      try {
        save("size", size);
        save("contrast", contrast);
        save("motion", motion);
      } catch {
        notify("Không thể lưu tùy chọn trên thiết bị");
      }
    }
  }, [size, contrast, motion, loaded]);
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => notify(""), 3400);
    return () => clearTimeout(timer);
  }, [status]);
  // Update the shareable URL without moving focus or closing the filter sheet.
  function replaceFilters(url: string) {
    window.history.replaceState(window.history.state, "", url);
    setRoute(url);
  }
  function go(url: string) {
    open("");
    notify("");
    if (location.pathname + location.search !== url) {
      // Preserve this entry's position before replacing its content.
      window.history.replaceState(
        { ...window.history.state, enabScrollY: window.scrollY },
        "",
      );
      window.history.pushState(null, "", url);
    }
    setRoute(url);
    window.scrollTo(0, 0);
    requestAnimationFrame(() => {
      const heading =
        location.pathname === "/seller"
          ? document.querySelector<HTMLElement>("#seller-content h1")
          : null;
      if (heading) heading.tabIndex = -1;
      (heading ?? document.getElementById("main"))?.focus({
        preventScroll: true,
      });
    });
  }
  function setCart(c: Bag) {
    const account = currentAccount();
    if (!account || Date.now() >= Date.parse(account.expiresAt)) {
      go(shoppingSignInUrl("/cart"));
      return;
    }
    setBag(c);
    try {
      save("cart", c);
    } catch {
      notify("Giỏ hàng chỉ được lưu trong phiên này");
    }
  }
  async function add(item: Product, n = 1, buy = false) {
    if (item.shopStatus === "suspended" || !item.stock) return;
    if (shoppingPending.current) return;
    const destination = buy
      ? "/checkout?" +
        new URLSearchParams({ buy: item.id, quantity: String(n) })
      : "/product/" + encodeURIComponent(item.id);
    shoppingPending.current = true;
    try {
      const account = await syncAccount();
      if (!account) {
        go(shoppingSignInUrl(destination));
        return;
      }
      if (remote && !buy) {
        if (!item.skuId) throw Error("SKU không còn hợp lệ.");
        const next = await commerceRequest<CartSnapshot>(
          "/cart/items",
          "POST",
          { skuId: item.skuId, quantity: n },
        );
        announceCart(next);
        notify("Đã thêm vào giỏ hàng");
        return;
      }
    } catch (e) {
      notify(
        e instanceof Error
          ? e.message
          : "Không thể kiểm tra đăng nhập hoặc cập nhật giỏ. Vui lòng thử lại.",
      );
      return;
    } finally {
      shoppingPending.current = false;
    }
    if (buy) {
      go(
        "/checkout?" +
          new URLSearchParams({ buy: item.id, quantity: String(n) }),
      );
      return;
    }
    const qty = (cart[item.id] || 0) + n;
    if (qty > item.stock) {
      notify("Vượt số lượng có sẵn. Vui lòng kiểm tra giỏ hàng.");
      return;
    }
    setCart({ ...cart, [item.id]: qty });
    notify("Đã thêm vào giỏ hàng");
  }
  async function like(id: string) {
    if (remote) {
      if (!currentAccount()) {
        go("/account?view=signin");
        return;
      }
      const sku = products.find((p) => p.id === id)?.skuId;
      if (!sku) return;
      try {
        await workspaceRequest("/preferences/favorites/" + sku, {
          method: fav.includes(id) ? "DELETE" : "POST",
        });
        setFav((rows) =>
          rows.includes(id) ? rows.filter((v) => v !== id) : [...rows, id],
        );
        notify("Đã cập nhật yêu thích");
      } catch (e) {
        notify(
          e instanceof Error ? e.message : "Chưa cập nhật được yêu thích.",
        );
      }
      return;
    }
    const next = fav.includes(id) ? fav.filter((f) => f !== id) : [...fav, id];
    setFav(next);
    try {
      save("favorites", next);
    } catch {}
    notify(next.includes(id) ? "Đã lưu vào yêu thích" : "Đã bỏ khỏi yêu thích");
  }
  async function publish(product: Product) {
    const result = await gateway.publish(product);
    setProducts((old) =>
      publicCatalog([result, ...old.filter((x) => x.id !== result.id)]),
    );
  }
  const Wrapper = checkout || path === "/seller" ? "div" : "main";
  return (
    <Market.Provider
      key={sessionRevision}
      value={{ go, open, products, fav, add, like, notify }}
    >
      <div
        className="site"
        onClick={(e) => {
          if (
            e.defaultPrevented ||
            e.metaKey ||
            e.ctrlKey ||
            e.shiftKey ||
            e.altKey ||
            e.button !== 0
          )
            return;
          const a = (e.target as Element).closest("a");
          if (
            a?.getAttribute("href")?.startsWith("/") &&
            a.origin === location.origin &&
            !a.target
          ) {
            e.preventDefault();
            go(a.pathname + a.search);
          }
        }}
      >
        {path !== "/seller" && (
          <>
            <ServiceSwitcher path={path} />
            <Header
              path={path}
              params={params}
              replaceFilters={replaceFilters}
              q={params.get("q") || ""}
              count={Object.values(cart).reduce((a, b) => a + b, 0)}
            />
          </>
        )}
        <Wrapper id="main" tabIndex={-1}>
          {[
            "/history",
            "/wallet",
            "/support",
            "/review",
            "/help/admin",
            "/policies/admin",
          ].includes(path) ? (
            <WorkspacePage
              key={route + sessionRevision}
              mode={
                path === "/support"
                  ? params.get("queue") === "1"
                    ? "support-admin"
                    : "support"
                  : path === "/help/admin"
                    ? "help-admin"
                    : path === "/policies/admin"
                      ? "policy-admin"
                      : path.slice(1)
              }
              params={params}
              products={products}
            />
          ) : path === "/policy" ? (
            <WorkspacePolicyPage id={params.get("version") ?? undefined} />
          ) : ["/account", "/profile"].includes(path) ? (
            <BuyerAccount
              key={route}
              params={params}
              products={products}
              go={go}
              favorites={fav}
              openAccess={() => open("access")}
              profile={path === "/profile"}
            />
          ) : error &&
            !checkout &&
            path !== "/academy" &&
            path !== "/messages" &&
            path !== "/seller" &&
            path !== "/offers" ? (
            <div role="alert" className="surface blank">
              Không tải được dữ liệu.{" "}
              <button className="cta" onClick={load}>
                Thử lại
              </button>
            </div>
          ) : !loaded &&
            ((remote &&
              path !== "/academy" &&
              path !== "/messages" &&
              path !== "/seller" &&
              path !== "/shared" &&
              path !== "/offers" &&
              path !== "/orders") ||
              (checkout &&
                path !== "/shared" &&
                !(remote && path === "/orders")) ||
              (path.startsWith("/product/") && !p)) ? (
            <p className="shell" role="status">
              Đang tải…
            </p>
          ) : path === "/" ? (
            <Home reducedMotion={motion} />
          ) : checkout ? (
            <ShoppingAccess key={route} route={route}>
              {remote && path === "/orders" ? (
                <BuyerPurchases
                  params={params}
                  view={params.get("view") ?? "orders"}
                  onFiltersChange={replaceFilters}
                />
              ) : remote || path === "/shared" || params.has("shared") ? (
                <CloudCheckout
                  key={currentAccount()?.id + ":" + route}
                  {...{ path, params, products, go, purchase }}
                />
              ) : (
                <Checkout
                  key={purchase ? route : "cart"}
                  {...{ path, cart, setCart, products, go, purchase }}
                />
              )}
            </ShoppingAccess>
          ) : path === "/seller" ? (
            <SellerEntry
              key={sessionRevision}
              start={
                requested === "/sell" ? "onboarding" : params.get("section")
              }
              {...{ go, publish, params }}
              replace={replaceFilters}
              openAccess={() => open("access")}
            />
          ) : path === "/trust" ? (
            <VerificationCenter key={route} params={params} />
          ) : [
              "/inclusive",
              "/inclusive/owned",
              "/inclusive/benefiting",
            ].includes(path) ? (
            <VerificationDirectory
              key={route}
              products={products}
              renderProducts={(items, sampleIds) => (
                <Cards items={items} sampleIds={sampleIds} />
              )}
              kind={
                path === "/inclusive/owned"
                  ? "owned"
                  : path === "/inclusive/benefiting"
                    ? "benefit"
                    : undefined
              }
            />
          ) : path === "/help" && params.get("topic") === "verification" ? (
            <section className="verification-page">
              <a href="/trust">Trung tâm xác minh</a>
              <h1>Báo cáo thông tin xác minh</h1>
              <VerificationReport params={params} />
            </section>
          ) : path === "/admin" && params.get("section") === "finance" ? (
            <div className="shell">
              <SellerFinance key={sessionRevision} review />
            </div>
          ) : path === "/admin" && params.get("section") === "fulfilment" ? (
            <ManualFulfilmentReview />
          ) : path === "/admin" && params.get("section") === "verify" ? (
            <VerificationReview />
          ) : [
              "/messages",
              "/business",
              "/academy",
              "/community",
              "/help",
              "/admin",
            ].includes(path) ? (
            <Portals
              path={requested === path ? route : path + "?" + params}
              go={go}
              products={products}
            />
          ) : ["/products", "/saved", "/stores"].includes(path) ? (
            <Listing
              key={JSON.stringify([
                path,
                path === "/stores" ? "" : params.get("q"),
                params.get("tab"),
              ])}
              path={path}
              params={params}
              replaceFilters={replaceFilters}
            />
          ) : path.startsWith("/product/") && p ? (
            <Detail key={p.id} p={p} loaded={loaded} />
          ) : path === "/store" ? (
            <Shop
              key={route}
              tab={params.get("tab") || ""}
              shop={
                params.get("shopId") ??
                resolveShop(products, params.get("shop") || "") ??
                ""
              }
            />
          ) : [
              "/offers",
              "/collections",
              "/collections/detail",
              "/stories",
              "/stories/detail",
              "/categories",
              "/category",
              "/inclusive",
              "/inclusive/owned",
              "/inclusive/benefiting",
            ].includes(path) ? (
            <DiscoveryPage
              path={path}
              params={params}
              replace={replaceFilters}
            />
          ) : ["/trust", "/impact", "/policy", "/about", "/contact"].includes(
              path,
            ) ? (
            <Information key={route} path={path} id={params.get("id") || ""} />
          ) : (
            <Empty />
          )}
        </Wrapper>
        {path !== "/seller" && (
          <footer className="sitefoot">
            <div className="shell">
              <img src="/reverse.svg" alt="enab." />
              <a href="/seller">Kênh người bán</a>
              {path === "/business" ? (
                <>
                  <a href="/business?view=catalog">Danh mục B2B</a>
                  <a href="/business?view=suppliers">Nhà cung cấp</a>
                  <a href="/business?view=requests">Yêu cầu của tôi</a>
                  {!params.has("view") && (
                    <>
                      <a href="#biz-solutions">Giải pháp</a>
                      <a href="#biz-faq">Câu hỏi thường gặp</a>
                    </>
                  )}
                </>
              ) : (
                <a href="/business">Business</a>
              )}
              <a href="/help">Trợ giúp</a>
              <a href="/policy">Chính sách</a>
              <a href="/about">Về enab.</a>
              <a href="/impact">Tác động xã hội</a>
              <a href="/contact">Liên hệ</a>
              <button onClick={() => open("trust")}>Nhãn xác minh</button>
              {path !== "/business" && (
                <a href="/admin?section=login">Quản trị</a>
              )}
              <p>
                {remote
                  ? "Bản trải nghiệm · Kiểm tra mô tả sản phẩm và thông tin gian hàng trước khi đặt mua."
                  : "Bản trải nghiệm · Ảnh mang tính minh họa. Không có giao dịch thật."}{" "}
                NKT là người khuyết tật.
              </p>
            </div>
          </footer>
        )}
        {sheet && (
          <Sheet key={sheet} title={titles[sheet]} close={() => open("")}>
            {sheet === "cats" && path === "/business" ? (
              <div className="menuLinks">
                <a href="/business?view=catalog">
                  Tất cả sản phẩm B2B
                  <ChevronRight size={18} />
                </a>
                {needs.map(({ key, title }) => (
                  <a key={key} href={"/business?view=catalog&need=" + key}>
                    {title}
                    <ChevronRight size={18} />
                  </a>
                ))}
              </div>
            ) : sheet === "cats" ? (
              <>
                <Categories />
                <nav
                  className={categoryPopup.actions}
                  aria-label="Khám phá danh mục và sản phẩm"
                >
                  <a href="/categories">Tất cả danh mục</a>
                  <a href="/products">Tất cả sản phẩm</a>
                </nav>
              </>
            ) : sheet === "menu" ? (
              <div className="menuLinks">
                {[
                  ...(path === "/business"
                    ? [
                        ...businessNav,
                        ["Yêu cầu báo giá", "/business?view=new"],
                      ]
                    : []),
                  ...ecosystem.filter(
                    ([, url]) => path !== "/business" || url !== "/business",
                  ),
                  ...(path === "/business"
                    ? []
                    : [...availableNav(products), ["Danh mục", "/categories"]]),
                  ["Tài khoản", "/account"],
                ].map(([n, u]) =>
                  u === "/inclusive" ? (
                    <InclusiveMenu
                      key={n}
                      path={path}
                      made={params.get("made") === "1"}
                      compact
                    />
                  ) : (
                    <a key={n} href={u}>
                      {n}
                      <ChevronRight size={18} />
                    </a>
                  ),
                )}
                <button onClick={() => open("access")}>Trợ năng</button>
              </div>
            ) : sheet === "access" ? (
              <div className="preferences">
                <fieldset>
                  <legend>Cỡ chữ</legend>
                  {[100, 125, 150, 200].map((n) => (
                    <button
                      key={n}
                      className="cta outline"
                      aria-pressed={size === n}
                      onClick={() => resize(n)}
                    >
                      {n}%
                    </button>
                  ))}
                </fieldset>
                <label>
                  <input
                    type="checkbox"
                    checked={contrast}
                    onChange={(e) => setContrast(e.target.checked)}
                  />
                  Tăng độ tương phản
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={motion}
                    onChange={(e) => setMotion(e.target.checked)}
                  />
                  Giảm chuyển động
                </label>
                <button
                  className="cta outline"
                  onClick={() => {
                    resize(accessibilityDefaults.fontScale);
                    setContrast(false);
                    setMotion(false);
                  }}
                >
                  Đặt lại mặc định
                </button>
                <button
                  className="cta"
                  onClick={async () => {
                    if (currentAccount()) {
                      try {
                        await accountRequest("/preferences", "PATCH", {
                          accessibility: {
                            fontScale: size,
                            contrast,
                            reducedMotion: motion,
                          },
                        });
                      } catch (e) {
                        notify(
                          e instanceof Error
                            ? e.message
                            : "Không thể lưu tùy chọn. Vui lòng thử lại.",
                        );
                        return;
                      }
                    }
                    open("");
                  }}
                >
                  Hoàn tất
                </button>
              </div>
            ) : sheet === "share" ? (
              <input
                aria-label="Liên kết"
                readOnly
                onFocus={(e) => e.target.select()}
                value={location.href}
              />
            ) : (
              <>
                <p>
                  Nhãn theo người bán và nhãn theo SKU có phạm vi riêng. NKT là
                  người khuyết tật.
                </p>
                <Badge />
                <p>
                  Danh tính và quyền bán của gian hàng đã được kiểm tra. Nhãn
                  này không đảm bảo chất lượng sản phẩm.
                </p>
                <Badge made />
                <p>
                  Người khuyết tật tham gia sản xuất mặt hàng cụ thể. Nhãn không
                  áp dụng cho mọi sản phẩm của gian hàng.
                </p>
                <a className="ds-link" href="/trust">
                  Trung tâm xác minh
                </a>
              </>
            )}
          </Sheet>
        )}
        <div role="status" className={"toast " + (status ? "show" : "")}>
          {status && (
            <>
              {status}
              {status.includes("giỏ hàng") && <a href="/cart">Xem giỏ</a>}
              <button aria-label="Đóng thông báo" onClick={() => notify("")}>
                <X size={18} />
              </button>
            </>
          )}
        </div>
      </div>
    </Market.Provider>
  );
}
