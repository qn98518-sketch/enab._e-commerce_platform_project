"use client";
import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  Fragment,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import {
  ZoomIn,
  ZoomOut,
  Star,
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Heart,
  Mic,
  Menu,
  MessageCircle,
  ShoppingCart,
  FileText,
  UserRound,
  Store,
  CircleHelp,
  Accessibility,
  Contrast,
  Check,
  Search,
  House,
  LayoutGrid,
  Shirt,
  Lamp,
  Gift,
  BookOpen,
  Monitor,
  Flower2,
  Coffee,
  Users,
  Package,
  ShieldCheck,
  X,
  SlidersHorizontal,
  Share2,
  Minus,
  Plus,
  Truck,
  RotateCcw,
  Palette,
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
  money,
  type Product,
} from "@/features/catalog/model";
import {
  usePublicCollections,
  collectionProducts,
} from "@/features/discovery/collections";
import { demoSessionChanged, demoSessionKey } from "@/lib/storage/demoStore";
import {
  byPublication,
  bySales,
  salesPeriod,
} from "@/features/catalog/ranking";
import { publicCatalog, resolveShop, storeUrl } from "@/features/catalog/shops";
import {
  availableNeeds,
  matchesNeed,
  needHref,
  shoppingNeeds,
} from "@/features/discovery/shoppingNeeds";
import SellerEntry from "@/features/seller/SellerEntry";
import Checkout from "@/features/checkout/Checkout";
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
  StoryDetail,
  publishedStory,
  hasPublishedStories,
  Directory,
  ShopReviews,
  useProductReviews,
  ReviewList,
  claims,
  spec,
} from "@/features/discovery/Discovery";
import {
  belongsToCategory,
  categoryHref,
  categoryNode,
  categoryPath,
  marketplaceCategoryId,
  productCategoryId,
} from "@/features/catalog/categories";
import Information from "@/features/information/Information";
import BuyerAccount from "@/features/account/BuyerAccount";
import { needs } from "@/features/business/businessCatalog";
type Go = (url: string) => void;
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
const Market = createContext<Context>(null!);
const useMarket = () => useContext(Market);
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
const activeCats = cats
  .map((name, i) => ({
    name,
    Icon: icons[i],
    id: marketplaceCategoryId(name),
  }))
  .filter(({ id }) => categoryNode(id));
const category = (name: string) =>
  "/products?category=" + encodeURIComponent(name);
const shops = (items: Product[]) => [...new Set(items.map((p) => p.shopId!))];
const shopName = (items: Product[], id: string) =>
  items.find((p) => p.shopId === id)?.shop ?? id;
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
    "Từ đôi tay",
    "người thợ.",
    "Khám phá những sản phẩm do người khuyết tật tham gia sản xuất.",
    "Xem sản phẩm",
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
              <UserRound />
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
              ([name, url, key]) => (
                <a
                  key={name}
                  href={url}
                  aria-current={business && key === active ? "page" : undefined}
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
            <UserRound />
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
        {slides.map((slide, i) => (
          <img
            key={slide[4]}
            src={slide[5]}
            alt={slide[6]}
            aria-hidden={i !== index}
            fetchPriority={i === 0 ? "high" : "low"}
            style={{ transform: `translateX(${(i - index) * 100}%)` }}
          />
        ))}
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
function Badge({ made = false }: { made?: boolean }) {
  return (
    <span className={"trust " + (made ? "purple" : "")}>
      {made ? <Package size={13} /> : <ShieldCheck size={13} />}
      {made ? "NKT sản xuất" : "Đã xác minh"}
    </span>
  );
}
function Like({ p }: { p: Product }) {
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

function Cards({ items }: { items: Product[] }) {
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
            <strong>{money(p.price)}</strong>
            {p.made && <Badge made />}
            <a href={storeUrl(p.shopId!)}>
              {p.shop} {p.verified && <Badge />}
            </a>
          </div>
          <button
            className="cta"
            disabled={!p.stock}
            aria-label={
              p.stock && p.shopStatus !== "suspended"
                ? "Mua ngay " + p.name
                : undefined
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
function Heading({ title, href }: { title: string; href?: string }) {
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
function Home({
  reducedMotion,
  tools,
}: {
  reducedMotion: boolean;
  tools: ReactNode;
}) {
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
  const featuredNeeds = availableNeeds(products);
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
      {tools}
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
      {featuredNeeds.length > 0 && (
        <>
          <Heading title="Khám phá theo nhu cầu" />
          <NeedsRail items={featuredNeeds} />
        </>
      )}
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
function Stores({ names }: { names: string[] }) {
  const { products } = useMarket();
  return names.length ? (
    <div className="stories">
      {names.map((n) => (
        <a key={n} href={storeUrl(n)}>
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
            {products.some((x) => x.shopId === n && x.verified) && <Badge />}
            <ChevronRight size={18} />
          </strong>
        </a>
      ))}
    </div>
  ) : (
    <Empty />
  );
}
function Empty() {
  return (
    <div className="surface blank">
      <Search size={32} />
      <h2>Chưa tìm thấy kết quả</h2>
      <p>Thử từ khóa khác hoặc bỏ bớt bộ lọc.</p>
      <a href="/products" className="cta">
        Xem mọi sản phẩm
      </a>
    </div>
  );
}
function Crumb({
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
function Sheet({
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
    el.showModal();
    return () => el.close();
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
const facets = [
  ["brand", "Thương hiệu"],
  ["connection", "Kết nối"],
  ["type", "Loại tai nghe"],
  ["color", "Màu sắc"],
  ["anc", "Chống ồn"],
  ["mic", "Micrô"],
] as const;
const labels: Record<string, string> = {
  bt: "Bluetooth",
  wired: "Có dây",
  over: "Chụp / áp tai",
  buds: "True Wireless",
  neck: "Vòng cổ",
  yes: "Có",
  no: "Không",
};
function Listing({
  params,
  path,
  replaceFilters,
}: {
  params: URLSearchParams;
  path: string;
  replaceFilters: Go;
}) {
  const { products, go, fav } = useMarket();
  const q = params.get("q") || "",
    cat = params.get("category") || "",
    made = params.has("made"),
    order = params.get("sort") || "",
    tab = params.get("tab") === "stores" ? "stores" : "",
    max = params.get("max") || "",
    limit = max && Number(max) >= 0 ? Number(max) : Infinity;
  const [mobile, setMobile] = useState(false);
  const categoryId = params.get("categoryId") ?? "";
  const node = categoryNode(categoryId);
  const min = params.get("min") || "";
  const scope = products.filter(
    (p) =>
      (!params.has("categoryId") || belongsToCategory(p, categoryId)) &&
      normalize(
        path === "/stores"
          ? p.shop
          : [p.name, p.shop, p.category, spec(p).brand].join(" "),
      ).includes(normalize(q)),
  );
  const inclusive = path === "/products" && made && !q && !tab;
  function url(key: string, value: string) {
    const p = new URLSearchParams(params);
    p.delete("page");
    if (value) p.set(key, value);
    else p.delete(key);
    return p.size ? path + "?" + p : path;
  }
  const matching = scope.filter(
    (p) =>
      (path !== "/saved" || fav.includes(p.id)) &&
      (!made || p.made) &&
      (!cat || p.category === cat) &&
      p.price >= Number(min) &&
      p.price <= limit &&
      facets.every(([k]) => !params.get(k) || spec(p)[k] === params.get(k)) &&
      (!params.get("verified") || p.verified) &&
      (!params.get("rating") || p.rating >= Number(params.get("rating"))) &&
      (!params.has("stock") || p.stock > 0),
  );
  const supportsNeeds = path === "/products" && !tab;
  const selectedNeed = supportsNeeds ? params.get("need") : null;
  const needOptions = supportsNeeds ? availableNeeds(matching) : [];
  const currentNeed = shoppingNeeds.find(({ id }) => id === selectedNeed);
  let all = selectedNeed
    ? matching.filter((p) => matchesNeed(p, selectedNeed))
    : matching;
  const listingHref = params.size ? path + "?" + params : path;
  if (order === "asc" || order === "desc")
    all.sort((a, b) => (a.price - b.price) * (order === "asc" ? 1 : -1));
  const period = salesPeriod(all);
  const hasDates = all.some((p) => p.publishedAt);
  if (path === "/products" && !tab) {
    if (order === "new" && hasDates) all = byPublication(all);
    if (order === "best" && period) all = bySales(all);
  }
  const title =
    path === "/saved"
      ? "Sản phẩm yêu thích"
      : path === "/stores"
        ? "Gian hàng"
        : q
          ? "Kết quả cho “" + q + "”"
          : inclusive
            ? "Mua sắm hòa nhập"
            : (params.has("categoryId") && !node
                ? "Danh mục không khả dụng"
                : node?.[1]) ||
              cat ||
              (made
                ? "Sản phẩm do NKT sản xuất"
                : order === "new" && hasDates
                  ? "Hàng mới"
                  : order === "best" && period
                    ? "Bán chạy"
                    : "Tất cả sản phẩm");
  const page = Math.max(
    1,
    Math.min(
      Math.ceil(all.length / 12),
      parseInt(params.get("page") || "1") || 1,
    ),
  );
  function clearFilters() {
    const next = new URLSearchParams(params);
    for (const key of [
      "category",
      "need",
      "needPage",
      "made",
      "stock",
      "min",
      "max",
      "page",
      "rating",
      "verified",
      ...facets.map(([k]) => k),
    ])
      next.delete(key);
    replaceFilters(next.size ? path + "?" + next : path);
  }
  const filter = (
    <form className="facets" onSubmit={(event) => event.preventDefault()}>
      <h3>
        <SlidersHorizontal size={19} /> Bộ lọc
      </h3>
      <fieldset>
        <legend>Danh mục</legend>
        {["", ...activeCats.map(({ name }) => name)].map((c) => (
          <label key={c}>
            <input
              type="radio"
              name="category"
              value={c}
              checked={cat === c}
              onChange={() => replaceFilters(url("category", c))}
            />
            {c || "Tất cả"}
          </label>
        ))}
      </fieldset>
      <label className="priceFilter">
        Giá tối thiểu (₫)
        <input
          type="number"
          name="min"
          min="0"
          value={min}
          placeholder="0"
          onChange={(e) => {
            if (Number(e.target.value) >= 0)
              replaceFilters(url("min", e.target.value));
          }}
        />
      </label>
      <label className="priceFilter">
        Giá tối đa (₫)
        <input
          type="number"
          min="0"
          name="max"
          inputMode="numeric"
          value={max}
          onChange={(event) => {
            const value = event.target.value;
            if (Number(value) >= 0) replaceFilters(url("max", value));
          }}
          placeholder="Không giới hạn"
        />
      </label>
      <label>
        <input
          type="checkbox"
          name="made"
          checked={made}
          onChange={(event) =>
            replaceFilters(url("made", event.target.checked ? "1" : ""))
          }
        />
        NKT sản xuất
      </label>
      <label>
        <input
          type="checkbox"
          name="stock"
          checked={params.has("stock")}
          onChange={(event) =>
            replaceFilters(url("stock", event.target.checked ? "1" : ""))
          }
        />
        Còn hàng
      </label>
      <label>
        <input
          type="checkbox"
          checked={params.has("verified")}
          onChange={(e) =>
            replaceFilters(url("verified", e.target.checked ? "1" : ""))
          }
        />
        Người bán đã xác minh
      </label>
      {facets.map(([k, label]) => {
        const values = [
          ...new Set(scope.map((p) => spec(p)[k]).filter(Boolean)),
        ];
        return values.length ? (
          <label key={k} className="priceFilter">
            {label}
            <select
              className="ds-select"
              value={params.get(k) || ""}
              onChange={(e) => replaceFilters(url(k, e.target.value))}
            >
              <option value="">Tất cả</option>
              {values.map((v) => (
                <option key={v} value={v}>
                  {labels[v] || v}
                </option>
              ))}
            </select>
          </label>
        ) : null;
      })}
      {scope.some((p) => p.rating > 0) && (
        <label className="priceFilter">
          Đánh giá
          <select
            className="ds-select"
            value={params.get("rating") || ""}
            onChange={(e) => replaceFilters(url("rating", e.target.value))}
          >
            <option value="">Tất cả</option>
            <option value="4">Từ 4 sao</option>
            <option value="4.5">Từ 4,5 sao</option>
          </select>
        </label>
      )}
      <button type="button" className="clearFilters" onClick={clearFilters}>
        Xóa bộ lọc
      </button>
    </form>
  );
  return (
    <div className="shell browse">
      <Crumb
        name={node && title === node[1] ? "Sản phẩm" : title}
        categoryId={categoryId || marketplaceCategoryId(cat)}
      />
      {inclusive ? (
        <section className="inclusiveIntro" aria-labelledby="inclusiveTitle">
          <div>
            <h1 id="inclusiveTitle">{title}</h1>
            <p>
              Khám phá những sản phẩm có sự góp sức của người khuyết tật (NKT).
              Nhãn “NKT sản xuất” cho biết họ trực tiếp tham gia làm ra sản
              phẩm.
            </p>
            <a href="/community?story=vai">
              Đọc câu chuyện người thợ <ArrowRight size={18} />
            </a>
          </div>
          <img
            src="/story3.jpg"
            alt="Đôi tay người thợ ghép từng cánh hoa bằng vải"
          />
        </section>
      ) : (
        <h1>{title}</h1>
      )}
      {path === "/products" && (
        <div className="tabs">
          {[
            ["", "Sản phẩm"],
            ["stores", "Gian hàng"],
          ].map(([v, n]) => (
            <a
              key={v}
              aria-current={tab === v ? "page" : undefined}
              href={url("tab", v)}
            >
              {n}
            </a>
          ))}
        </div>
      )}
      {node && (
        <a className="ds-link" href={categoryHref(node[0])}>
          Về trang ngành hàng
        </a>
      )}
      {q && path === "/products" && !tab && (
        <div className="ds-rail">
          {Array.from(new Set(scope.map((p) => p.category))).map((c) => (
            <a
              key={c}
              href={url("category", cat === c ? "" : c)}
              aria-current={c === cat ? "page" : undefined}
            >
              {c}
            </a>
          ))}
        </div>
      )}
      {(needOptions.length > 0 || selectedNeed) && (
        <nav className="ds-rail" aria-label="Lọc theo nhu cầu">
          {needOptions.map(({ id, label }) => (
            <a
              key={id}
              href={needHref(listingHref, id)}
              aria-current={id === selectedNeed ? "true" : undefined}
            >
              {label}
            </a>
          ))}
          {selectedNeed && (
            <a className="ds-link" href={needHref(listingHref, "")}>
              {currentNeed
                ? `Bỏ nhu cầu “${currentNeed.label}”`
                : "Bỏ lọc theo nhu cầu"}
            </a>
          )}
        </nav>
      )}
      {tab === "stores" || path === "/stores" ? (
        <>
          <div className="ds-row">
            {path === "/stores" && (
              <input
                type="search"
                aria-label="Tìm gian hàng"
                className="ds-input"
                placeholder="Tìm gian hàng"
                value={q}
                onChange={(e) => replaceFilters(url("q", e.target.value))}
              />
            )}
            <label>
              <input
                type="checkbox"
                checked={params.has("verified")}
                onChange={(e) =>
                  replaceFilters(url("verified", e.target.checked ? "1" : ""))
                }
              />{" "}
              Đã xác minh
            </label>
            <span role="status">{shops(all).length} gian hàng</span>
          </div>
          <Stores
            names={shops(all).sort((a, b) =>
              shopName(products, a).localeCompare(shopName(products, b), "vi"),
            )}
          />
        </>
      ) : path === "/saved" ? (
        all.length ? (
          <Cards items={all} />
        ) : (
          <div className="surface blank">
            <Heart />
            <h2>Chưa có sản phẩm yêu thích</h2>
            <a href="/products" className="cta">
              Khám phá sản phẩm
            </a>
          </div>
        )
      ) : (
        <div className="listing">
          <aside className="surface">{filter}</aside>
          <div>
            <div className="sort">
              <button className="cta outline" onClick={() => setMobile(true)}>
                <SlidersHorizontal size={18} />
                Bộ lọc
              </button>
              <span role="status">{all.length} sản phẩm</span>
              <select
                aria-label="Sắp xếp"
                value={
                  (order === "best" && !period) ||
                  (order === "new" && !hasDates)
                    ? ""
                    : order
                }
                onChange={(e) => go(url("sort", e.target.value))}
              >
                <option value="">Liên quan</option>
                {hasDates && <option value="new">Hàng mới</option>}
                {period && <option value="best">Bán chạy</option>}
                <option value="asc">Giá tăng dần</option>
                <option value="desc">Giá giảm dần</option>
              </select>
            </div>
            {order === "best" && period && (
              <p className="sales-period">
                Bán chạy theo số lượng bán hợp lệ · {period}
              </p>
            )}
            {all.length ? (
              <Cards items={all.slice((page - 1) * 12, page * 12)} />
            ) : (
              <div className="surface blank">
                <h2>Không tìm thấy sản phẩm</h2>
                <p>
                  {min && Number(min) > limit
                    ? "Giá tối thiểu phải nhỏ hơn hoặc bằng giá tối đa."
                    : "Thử từ khóa khác hoặc điều chỉnh bộ lọc."}
                </p>
                <div className="ds-row">
                  <button className="cta outline" onClick={clearFilters}>
                    Bỏ các điều kiện lọc
                  </button>
                  <a className="cta" href="/categories">
                    Xem danh mục
                  </a>
                </div>
              </div>
            )}
            {all.length > 12 && (
              <nav className="pages" aria-label="Phân trang">
                {Array.from({ length: Math.ceil(all.length / 12) }, (_, i) => (
                  <a
                    key={i}
                    className={"cta " + (page === i + 1 ? "" : "outline")}
                    aria-current={page === i + 1 ? "page" : undefined}
                    href={url("page", String(i + 1))}
                  >
                    {i + 1}
                  </a>
                ))}
              </nav>
            )}
          </div>
        </div>
      )}
      {mobile && (
        <Sheet title="Bộ lọc" close={() => setMobile(false)}>
          <div className="filterCount" role="status" aria-atomic="true">
            {all.length} sản phẩm
          </div>
          {filter}
        </Sheet>
      )}
    </div>
  );
}
const detailTabs = [
  "Mô tả sản phẩm",
  "Thông số sản phẩm",
  "Vận chuyển & đổi trả",
  "Thông tin xác minh",
];

function ProductGallery({ p, variants }: { p: Product; variants: Product[] }) {
  const { notify, open } = useMarket();
  const [closeup, setCloseup] = useState(false);
  const [zoom, setZoom] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  function centerPhoto() {
    const box = viewport.current;
    if (box) {
      box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2;
      box.scrollTop = (box.scrollHeight - box.clientHeight) / 2;
    }
  }
  useEffect(centerPhoto, [zoom]);
  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: p.name, url: location.href });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(location.href);
      notify("Đã sao chép liên kết sản phẩm");
    } catch {
      open("share");
    }
  }
  return (
    <div className="photo">
      <div className="product-frame">
        <button
          className="product-image"
          aria-label="Phóng to ảnh"
          onClick={() => setZoom(closeup ? 200 : 150)}
        >
          <img
            className={closeup ? "closeup" : ""}
            src={p.image}
            alt={p.alt || p.name}
          />
          <span>
            <ZoomIn size={17} />
            Phóng to ảnh
          </span>
        </button>
        <Like p={p} />
        <button
          className="share-product"
          aria-label="Chia sẻ sản phẩm"
          onClick={share}
        >
          <Share2 size={20} />
        </button>
      </div>
      <div className="product-thumbs" role="group" aria-label="Ảnh sản phẩm">
        {[false, true].map((c) => (
          <button
            key={String(c)}
            aria-label={c ? "Xem cận cảnh" : "Xem toàn bộ ảnh"}
            aria-pressed={closeup === c}
            onClick={() => setCloseup(c)}
          >
            <img className={c ? "closeup" : ""} alt="" src={p.image} />
          </button>
        ))}
        {variants
          .filter((x) => x.id !== p.id)
          .map((x) => (
            <a
              key={x.id}
              href={"/product/" + x.id}
              aria-label={"Chọn phiên bản " + (x.variant || x.name)}
            >
              <img alt="" src={x.image} />
            </a>
          ))}
      </div>
      {zoom > 0 && (
        <Sheet close={() => setZoom(0)} title={p.name}>
          <div className="zoom-tools">
            <button
              aria-label="Thu nhỏ"
              disabled={zoom <= 100}
              onClick={() => setZoom(zoom - 50)}
            >
              <ZoomOut />
            </button>
            <output>{zoom}%</output>
            <button
              aria-label="Phóng to"
              disabled={zoom >= 300}
              onClick={() => setZoom(zoom + 50)}
            >
              <ZoomIn />
            </button>
          </div>
          <div
            ref={viewport}
            className="zoom-view"
            tabIndex={0}
            role="region"
            aria-label="Ảnh phóng to, cuộn để xem chi tiết"
          >
            <img
              src={p.image}
              alt={p.alt || p.name}
              onLoad={centerPhoto}
              style={{ width: zoom + "%" }}
            />
          </div>
        </Sheet>
      )}
    </div>
  );
}

function Detail({ p }: { p: Product }) {
  const { add, products } = useMarket();
  const [n, set] = useState(1);
  const [tab, select] = useState(0);
  const reviews = useProductReviews(p.id);
  const rating = reviews.length
    ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
    : p.rating;
  useEffect(() => {
    try {
      save(
        "viewed",
        [
          p.id,
          ...read<string[]>("viewed", []).filter((id) => id !== p.id),
        ].slice(0, 50),
      );
    } catch {}
  }, [p.id]);
  const variants = p.family
    ? products.filter((x) => x.family === p.family && x.shopId === p.shopId)
    : [];
  const data = spec(p);
  const verified = p.verified && p.shopStatus !== "suspended";
  const owned = verified && claims.owned?.includes(p.shopId!);
  const benefiting = verified && claims.benefiting?.includes(p.shopId!);
  const available = p.stock > 0 && p.shopStatus !== "suspended";
  const suggested = products
    .filter(
      (x) =>
        x.id !== p.id &&
        x.stock > 0 &&
        x.shopStatus !== "suspended" &&
        !(p.family && x.family === p.family && x.shopId === p.shopId),
    )
    .sort(
      (a, b) =>
        Number(b.category === p.category) - Number(a.category === p.category),
    )
    .slice(0, 5);
  function activate(i: number) {
    select(i);
    const el = document.getElementById("product-tab-" + i);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  return (
    <div className="shell browse product-page">
      <Crumb name={p.name} categoryId={productCategoryId(p)} />
      <div className="surface detail">
        <ProductGallery p={p} variants={variants} />
        <div className="choices">
          <h1>{p.name}</h1>
          <a className="rating-link" href="#buyer-reviews">
            <Star size={17} fill={rating ? "var(--amber)" : "none"} />
            {rating > 0
              ? rating.toLocaleString("vi-VN", { maximumFractionDigits: 1 }) +
                "/5 · " +
                (reviews.length
                  ? reviews.length + " đánh giá"
                  : (data.reviews ? data.reviews + " " : "") +
                    "đánh giá minh họa")
              : "Chưa có đánh giá"}
          </a>
          <strong>{money(p.price)}</strong>
          <div className="stock-line">
            <span className={available ? "in-stock" : "out-stock"}>
              {available ? (
                <>
                  <Check size={16} />
                  Còn hàng
                </>
              ) : p.shopStatus === "suspended" ? (
                "Gian hàng đang tạm ngừng bán"
              ) : (
                "Hết hàng"
              )}
            </span>
            {available && <span>Còn {p.stock} sản phẩm</span>}
            {p.made && (
              <button onClick={() => activate(3)}>
                <Badge made />
              </button>
            )}
          </div>
          <div className="variants">
            <b>Phân loại</b>
            {variants.length ? (
              variants.map((x) => (
                <a
                  key={x.id}
                  href={"/product/" + x.id}
                  aria-current={x.id === p.id ? "page" : undefined}
                >
                  <img alt="" src={x.image} />
                  {x.variant || x.name}
                  {x.id === p.id && <Check size={16} />}
                  {!x.stock && " · Hết hàng"}
                </a>
              ))
            ) : (
              <span>{p.variant || data.color || p.category}</span>
            )}
          </div>
          <div className="amount">
            <b>Số lượng</b>
            <div>
              <button
                aria-label="Giảm số lượng"
                disabled={n <= 1 || !available}
                onClick={() => set(n - 1)}
              >
                <Minus size={17} />
              </button>
              <output aria-label="Số lượng đã chọn">{available ? n : 0}</output>
              <button
                aria-label="Tăng số lượng"
                disabled={!available || n >= p.stock}
                onClick={() => set(n + 1)}
              >
                <Plus size={17} />
              </button>
            </div>
          </div>
          <p>
            <Truck size={19} />
            Phí giao hàng được tính khi thanh toán
          </p>
          <button className="detail-link" onClick={() => activate(2)}>
            <RotateCcw size={18} />
            Xem hướng dẫn đổi trả
          </button>
          <button className="detail-link" onClick={() => activate(3)}>
            <ShieldCheck size={18} />
            Tìm hiểu thông tin xác minh
          </button>
          <div className="buy">
            <button
              disabled={!available}
              className="cta outline"
              onClick={() => add(p, n)}
            >
              <ShoppingCart size={20} />
              Thêm vào giỏ
            </button>
            <button
              disabled={!available}
              className="cta"
              onClick={() => add(p, n, true)}
            >
              Mua ngay
            </button>
          </div>
        </div>
      </div>
      <section className="surface merchant" aria-label="Thông tin gian hàng">
        <span className="shop-initials" aria-hidden="true">
          {p.shop
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0])
            .join("")
            .toUpperCase()}
        </span>
        <div>
          <h2>{p.shop}</h2>
          <div className="shop-marks">
            {verified && <Badge />}
            {owned && (
              <span className="trust">
                <Store size={15} />
                NKT làm chủ
              </span>
            )}
            {benefiting && (
              <span className="trust">
                <Users size={15} />
                Vì NKT
              </span>
            )}
          </div>
        </div>
        <a className="cta outline" href={storeUrl(p.shopId!)}>
          <Store size={18} />
          Xem gian hàng
        </a>
        <a
          className="cta outline"
          href={
            "/messages?" + new URLSearchParams({ shop: p.shop, product: p.id })
          }
        >
          <MessageCircle size={18} />
          Nhắn tin
        </a>
      </section>
      <section className="surface desc">
        <div role="tablist" aria-label="Chi tiết sản phẩm">
          {detailTabs.map((name, i) => (
            <button
              key={name}
              id={"product-tab-" + i}
              role="tab"
              aria-selected={tab === i}
              aria-controls="product-panel"
              tabIndex={tab === i ? 0 : -1}
              onClick={() => select(i)}
              onKeyDown={(e) => {
                const count = detailTabs.length;
                const next: Record<string, number> = {
                  ArrowLeft: (i + count - 1) % count,
                  ArrowRight: (i + 1) % count,
                  Home: 0,
                  End: count - 1,
                };
                if (Object.hasOwn(next, e.key)) {
                  e.preventDefault();
                  activate(next[e.key]);
                }
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          id="product-panel"
          tabIndex={0}
          aria-labelledby={"product-tab-" + tab}
        >
          <h2>{detailTabs[tab]}</h2>
          {tab === 0 && (
            <p>{p.description || "Gian hàng chưa cập nhật mô tả."}</p>
          )}
          {tab === 1 && (
            <dl>
              <dt>Mã sản phẩm</dt>
              <dd>{p.id}</dd>
              <dt>Danh mục</dt>
              <dd>{p.category}</dd>
              {facets.map(([key, name]) => {
                const value =
                  key === "color" ? p.variant || data.color : data[key];
                return value ? (
                  <Fragment key={key}>
                    <dt>{name}</dt>
                    <dd>{labels[value] || value}</dd>
                  </Fragment>
                ) : null;
              })}
            </dl>
          )}
          {tab === 2 && (
            <>
              <p>Phí giao hàng được tính khi thanh toán.</p>
              {p.shopPolicy && <p>{p.shopPolicy}</p>}
              <a href="/policy?id=shipping">Chính sách vận chuyển</a>
              <a href="/policy?id=returns">Đổi trả và hoàn tiền</a>
            </>
          )}
          {tab === 3 && (
            <>
              <p>
                NKT là người khuyết tật.
                {!remote &&
                  " Các nhãn trong bản trải nghiệm chỉ mang tính minh họa."}
              </p>
              {verified ? (
                <p>Gian hàng đã được xác minh danh tính và quyền bán.</p>
              ) : (
                <p>Gian hàng chưa có nhãn xác minh còn hiệu lực.</p>
              )}
              {p.made && (
                <p>
                  <Badge made /> Người khuyết tật tham gia sản xuất mặt hàng
                  này.
                </p>
              )}
              {owned && (
                <p>
                  <b>NKT làm chủ</b> · Người khuyết tật sở hữu và điều hành gian
                  hàng.
                </p>
              )}
              {benefiting && (
                <p>
                  <b>Vì NKT</b> · Doanh nghiệp có cơ chế tạo lợi ích kinh tế cho
                  người khuyết tật.
                </p>
              )}
              <a href="/trust">Tìm hiểu tiêu chí xác minh</a>
            </>
          )}
        </div>
      </section>
      <div id="buyer-reviews">
        <ReviewList reviews={reviews} />
      </div>
      {suggested.length > 0 && (
        <>
          <Heading title="Có thể bạn cũng thích" />
          <Cards items={suggested} />
        </>
      )}
    </div>
  );
}
function Shop({ shop, tab }: { shop: string; tab: string }) {
  const { products, open } = useMarket();
  const [following, set] = useState<string[]>([]);
  useEffect(() => set(read("following", [])), []);
  const items = products.filter((p) => p.shopId === shop);
  const profile = items[0];
  const followed = following.some(
    (value) => resolveShop(products, value) === shop,
  );
  return items.length ? (
    <div className="shell browse">
      <Crumb name={profile.shop} />
      <section className="surface shopbox">
        <div>
          <h1>{profile.shop}</h1>
          <small>Mã gian hàng · {shop}</small>
          {profile.shopStatus === "suspended" && (
            <p role="status">Gian hàng tạm ngừng nhận đơn mới.</p>
          )}
          {items.some((x) => x.verified) && (
            <button className="trustBtn" onClick={() => open("trust")}>
              <Badge />
              <CircleHelp size={16} />
            </button>
          )}
        </div>
        <button
          aria-pressed={followed}
          className="cta outline"
          onClick={() => {
            const a = followed
              ? following.filter((x) => resolveShop(products, x) !== shop)
              : [...following, shop];
            set(a);
            save("following", a);
          }}
        >
          {followed ? "Đang theo dõi" : "Theo dõi"}
        </button>
        <a
          className="cta"
          href={"/messages?shop=" + encodeURIComponent(profile.shop)}
        >
          Nhắn tin
        </a>
      </section>
      <nav className="tabs" aria-label="Thông tin gian hàng">
        {[
          ["", "Sản phẩm"],
          ["about", "Giới thiệu"],
          ["reviews", "Đánh giá"],
        ].map(([id, label]) => (
          <a
            key={id}
            href={storeUrl(shop) + (id ? "&tab=" + id : "")}
            aria-current={id === tab ? "page" : undefined}
          >
            {label}
          </a>
        ))}
      </nav>
      {tab === "reviews" ? (
        <ShopReviews items={items} />
      ) : tab === "about" ? (
        <section className="ds-review">
          <h2>Giới thiệu {profile.shop}</h2>
          <p>{profile.shopBio || "Gian hàng chưa cập nhật giới thiệu."}</p>
          <h3>Giao hàng và đổi trả</h3>
          <p>
            {profile.shopPolicy || "Gian hàng chưa cập nhật chính sách riêng."}
          </p>
          <p>
            {items.length} sản phẩm ·{" "}
            {Array.from(new Set(items.map((p) => p.category))).join(", ")}
          </p>
          {Object.entries(claims)
            .filter(([, names]) => profile.verified && names.includes(shop))
            .map(([id]) => (
              <p key={id}>
                <a className="ds-link" href={"/trust?id=" + id}>
                  {id === "owned"
                    ? "Gian hàng NKT làm chủ"
                    : "Doanh nghiệp Vì NKT"}{" "}
                  · Nhãn minh họa
                </a>
              </p>
            ))}
          <a className="ds-link" href="/policy">
            Xem chính sách chung của enab.
          </a>
        </section>
      ) : (
        <>
          <Heading title="Sản phẩm của gian hàng" />
          <Cards items={items} />
        </>
      )}
    </div>
  ) : (
    <Empty />
  );
}
function DiscoveryPage({
  path,
  params,
  replace,
}: {
  path: string;
  params: URLSearchParams;
  replace: Go;
}) {
  const { products } = useMarket();
  const id = params.get("id") || "",
    cat = params.get("category") || "";
  const categoryPage = path === "/category";
  const categoryId = categoryPage
    ? (params.get("categoryId") ?? (id || "C04"))
    : "";
  const node = categoryNode(categoryId);
  const collectionDetail = path === "/collections/detail";
  const availableCollections = usePublicCollections();
  const collection = collectionDetail
    ? availableCollections?.find((entry) =>
        id ? entry.id === id : entry.legacyCategory === (cat || "Thủ công"),
      )
    : undefined;
  const members = collection ? collectionProducts(collection, products) : [];

  const group = path.split("/").pop() || "";
  const validClaims = (ids: string[]) =>
    ids.filter((id) => products.some((p) => p.shopId === id && p.verified));
  const title =
    (
      {
        "/categories": "Tất cả danh mục",
        "/category": node?.[1] || "Danh mục không khả dụng",
        "/inclusive": "Mua sắm hòa nhập",
        "/inclusive/owned": "Gian hàng NKT làm chủ",
        "/inclusive/benefiting": "Doanh nghiệp Vì NKT",
        "/stories": "Câu chuyện làm nghề",
        "/stories/detail": "Chi tiết câu chuyện",
        "/offers": "Ưu đãi",
        "/collections": "Bộ sưu tập",
        "/collections/detail":
          collection?.title ||
          (availableCollections ? "Bộ sưu tập không khả dụng" : "Bộ sưu tập"),
      } as Record<string, string | undefined>
    )[path] || "Khám phá";
  const items = products.filter((p) =>
    categoryPage ? belongsToCategory(p, categoryId) : p.category === cat,
  );
  const recent = byPublication(items).slice(0, 5);
  const categoryNeeds = categoryPage && node ? availableNeeds(items) : [];
  const url = node ? "/products?categoryId=" + node[0] : category(cat);
  return (
    <div className="shell browse">
      <Crumb name={title} categoryId={categoryId} categoryPage={categoryPage} />
      {path === "/categories" ? (
        <Directory products={products} params={params} replace={replace} />
      ) : path === "/stories/detail" ? (
        <StoryDetail
          id={id || params.get("story") || "weave"}
          related={(ids) => (
            <>
              <Heading title="Sản phẩm cùng ngành" />
              <Cards
                items={products.filter((p) => ids.includes(Number(p.id)))}
              />
            </>
          )}
        />
      ) : collectionDetail && !availableCollections ? (
        <p role="status">Đang tải bộ sưu tập…</p>
      ) : collectionDetail ? (
        <>
          <section className="ds-hero">
            <div>
              <span className="ds-kicker">Bộ sưu tập</span>
              <h1>{title}</h1>
              <a
                className="cta"
                href={members.length ? "#collection-products" : "/categories"}
              >
                {members.length
                  ? "Xem " + members.length + " sản phẩm"
                  : "Khám phá danh mục"}
              </a>
            </div>
            {collection && members.length > 0 && (
              <img src={collection.image} alt="" />
            )}
          </section>
          {members.length ? (
            <section id="collection-products">
              <Heading title="Sản phẩm trong bộ sưu tập" />
              <Cards items={members} />
            </section>
          ) : (
            <p role="status">
              {collection
                ? "Bộ sưu tập này hiện chưa có sản phẩm."
                : "Bộ sưu tập này hiện chưa được công bố."}
            </p>
          )}
        </>
      ) : categoryPage ? (
        <>
          <section className="ds-hero">
            <div>
              <span className="ds-kicker">Ngành hàng</span>
              <h1>{title}</h1>
              <a className="cta" href={items.length ? url : "/categories"}>
                {items.length
                  ? "Xem " + items.length + " sản phẩm"
                  : "Khám phá ngành hàng khác"}
              </a>
            </div>
            {items.length > 0 && (
              <img
                src={node?.[0] === "C04" ? "/tech.jpg" : items[0].image}
                alt=""
              />
            )}
          </section>
          {node && (
            <nav className="ds-rail" aria-label="Danh mục liên quan">
              <a href="/categories">Tất cả danh mục</a>
              {categoryPath(node[0])
                .slice(0, -1)
                .concat(node[2])
                .map((n) => (
                  <a key={n[0]} href={categoryHref(n[0])}>
                    {n[1]}
                  </a>
                ))}
            </nav>
          )}
          {items.length ? (
            <>
              {categoryNeeds.length > 0 && (
                <>
                  <Heading title="Khám phá theo nhu cầu" />
                  <nav className="ds-rail" aria-label="Lọc theo nhu cầu">
                    {categoryNeeds.map(({ id, label }) => (
                      <a key={id} href={needHref(url, id)}>
                        {label}
                      </a>
                    ))}
                  </nav>
                </>
              )}
              <Heading title="Sản phẩm nổi bật" href={url} />
              <Cards items={items.slice(0, 5)} />
              {items.length > 5 && recent.length > 0 && (
                <>
                  <Heading title="Hàng mới" href={url + "&sort=new"} />
                  <Cards items={recent} />
                </>
              )}
              <Heading title="Gian hàng trong danh mục" />
              <Stores names={shops(items)} />
            </>
          ) : (
            (!categoryPage || node) && (
              <p role="status">Chưa có sản phẩm trong danh mục này.</p>
            )
          )}
        </>
      ) : (
        <>
          <h1>{title}</h1>
          {path === "/offers" ? (
            <Offer details />
          ) : path === "/collections" ? (
            availableCollections ? (
              <CollectionGrid items={availableCollections} />
            ) : (
              <p role="status">Đang tải bộ sưu tập…</p>
            )
          ) : path === "/stories" ? (
            <>
              <p>
                Câu chuyện từ báo chí. Hình ảnh minh họa, nhân vật không đại
                diện cho các gian hàng trải nghiệm.
              </p>
              <input
                className="ds-input"
                type="search"
                aria-label="Tìm câu chuyện"
                placeholder="Tìm câu chuyện…"
                value={params.get("q") || ""}
                onChange={(event) =>
                  replace(
                    event.target.value
                      ? "/stories?q=" + encodeURIComponent(event.target.value)
                      : "/stories",
                  )
                }
              />
              <StoryGrid q={params.get("q") || ""} />
            </>
          ) : path === "/inclusive" ? (
            <>
              <section className="inclusiveIntro">
                <div>
                  <h2>
                    Chọn sản phẩm.
                    <br />
                    Mở thêm cơ hội.
                  </h2>
                  <p>
                    Tìm hiểu vai trò của người khuyết tật (NKT) trong từng sản
                    phẩm, gian hàng và doanh nghiệp.
                  </p>
                  <a href="/trust">
                    Tìm hiểu cách xác minh <ArrowRight size={18} />
                  </a>
                </div>
                <img alt="" src="/story3.jpg" />
              </section>
              <InclusiveLinks />
              <Heading title="Sản phẩm NKT sản xuất" href="/products?made=1" />
              <Cards items={products.filter((p) => p.made).slice(0, 5)} />
              {Object.entries(claims).map(([key, names]) => (
                <section key={key}>
                  <Heading
                    title={
                      key === "owned"
                        ? "Gian hàng NKT làm chủ"
                        : "Doanh nghiệp Vì NKT"
                    }
                    href={"/inclusive/" + key}
                  />
                  <Stores names={validClaims(names)} />
                </section>
              ))}
              <Heading title="Khám phá theo ngành hàng" href="/categories" />
              <div className="ds-rail">
                {activeCats.map(({ name }) => (
                  <a key={name} href={category(name) + "&made=1"}>
                    {name}
                  </a>
                ))}
              </div>
              <Heading title="Câu chuyện phía sau giá trị" href="/stories" />
              <StoryGrid home />
              <HomeClose />
            </>
          ) : (
            <>
              <p>
                {group === "owned"
                  ? "Người khuyết tật sở hữu và điều hành gian hàng."
                  : "Doanh nghiệp có cơ chế tạo lợi ích kinh tế cho người khuyết tật."}{" "}
                Dữ liệu minh họa, nhãn không áp dụng cho từng sản phẩm.
              </p>
              <a className="ds-link" href={"/trust?id=" + group}>
                Xem phạm vi xác minh
              </a>
              <Stores names={validClaims(claims[group] || [])} />
            </>
          )}
        </>
      )}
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
    [spacing, setSpacing] = useState(false),
    [loaded, ready] = useState(false),
    [error, fail] = useState(false);
  const backScroll = useRef<number | null>(null);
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
    load();
    setBag(read("cart", {}));
    setFav(read("favorites", []));
    resize(read("size", 100));
    setContrast(read("contrast", false));
    setMotion(read("motion", false));
    setSpacing(read("spacing", false));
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
      setBag(read("cart", {}));
      setFav(read("favorites", []));
      setSessionRevision((revision) => revision + 1);
    };
    const restorePage = (event: PageTransitionEvent) => {
      if (event.persisted) resetSessionViews();
    };
    const sync = (e: StorageEvent) => {
      if (e.key === demoSessionKey || e.key === null) resetSessionViews();
      if (e.key === "enab.cart") setBag(read("cart", {}));
      if (e.key === "enab.published" || e.key?.startsWith("enab:seller:shop:"))
        load();
    };
    window.addEventListener(demoSessionChanged, resetSessionViews);
    window.addEventListener("pageshow", restorePage);
    window.addEventListener("popstate", change);
    window.addEventListener("storage", sync);
    window.addEventListener("enab:shop-updated", load);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      window.removeEventListener(demoSessionChanged, resetSessionViews);
      window.removeEventListener("pageshow", restorePage);
      window.removeEventListener("popstate", change);
      window.removeEventListener("storage", sync);
      window.removeEventListener("enab:shop-updated", load);
      window.history.scrollRestoration = previousScrollRestoration;
    };
  }, []);
  useLayoutEffect(() => {
    if (backScroll.current === null) return;
    window.scrollTo({ top: backScroll.current, behavior: "instant" });
    backScroll.current = null;
  }, [route]);
  useEffect(() => {
    document.documentElement.style.fontSize = size + "%";
    document.body.classList.toggle("contrast", contrast);
    document.body.classList.toggle("still", motion);
    document.body.classList.toggle("reading-space", spacing);
    if (loaded) {
      try {
        save("size", size);
        save("contrast", contrast);
        save("motion", motion);
        save("spacing", spacing);
      } catch {
        notify("Không thể lưu tùy chọn trên thiết bị");
      }
    }
  }, [size, contrast, motion, spacing, loaded]);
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
    requestAnimationFrame(() =>
      document.getElementById("main")?.focus({ preventScroll: true }),
    );
  }
  function setCart(c: Bag) {
    setBag(c);
    try {
      save("cart", c);
    } catch {
      notify("Giỏ hàng chỉ được lưu trong phiên này");
    }
  }
  function add(item: Product, n = 1, buy = false) {
    if (item.shopStatus === "suspended" || !item.stock) return;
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
  function like(id: string) {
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
        <ServiceSwitcher path={path} />
        <Header
          path={path}
          params={params}
          replaceFilters={replaceFilters}
          q={params.get("q") || ""}
          count={Object.values(cart).reduce((a, b) => a + b, 0)}
        />
        <Wrapper id="main" tabIndex={-1}>
          {error ? (
            <div role="alert" className="surface blank">
              Không tải được dữ liệu.{" "}
              <button className="cta" onClick={load}>
                Thử lại
              </button>
            </div>
          ) : !loaded &&
            (remote || checkout || path.startsWith("/product/")) ? (
            <p className="shell" role="status">
              Đang tải…
            </p>
          ) : path === "/" ? (
            <Home
              reducedMotion={motion}
              tools={
                <section className="reading-tools" aria-label="Trợ năng nhanh">
                  <strong>
                    <Accessibility aria-hidden="true" />
                    Trợ năng
                  </strong>
                  <div role="group" aria-label="Cỡ chữ">
                    <button
                      aria-label="Giảm cỡ chữ"
                      disabled={size <= 100}
                      onClick={() => resize(size === 200 ? 150 : size - 25)}
                    >
                      <Minus size={18} />
                    </button>
                    <output aria-label="Cỡ chữ hiện tại">{size}%</output>
                    <button
                      aria-label="Tăng cỡ chữ"
                      disabled={size >= 200}
                      onClick={() => resize(size === 150 ? 200 : size + 25)}
                    >
                      <Plus size={18} />
                    </button>
                  </div>
                  <button
                    aria-pressed={contrast}
                    onClick={() => setContrast(!contrast)}
                  >
                    {contrast ? <Check size={19} /> : <Contrast size={19} />}{" "}
                    Tương phản cao
                  </button>
                  <button aria-haspopup="dialog" onClick={() => open("access")}>
                    <SlidersHorizontal size={18} />
                    Tùy chỉnh
                  </button>
                </section>
              }
            />
          ) : checkout ? (
            <Checkout
              key={purchase ? route : "cart"}
              {...{ path, cart, setCart, products, go, purchase }}
            />
          ) : path === "/seller" ? (
            <SellerEntry
              openAccess={() => open("access")}
              key={route}
              start={
                requested === "/sell" ? "onboarding" : params.get("section")
              }
              {...{ go, publish }}
            />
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
            <Detail key={p.id} p={p} />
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
              Bản trải nghiệm · Ảnh và nhãn xác minh mang tính minh họa. Không
              có giao dịch thật. NKT là người khuyết tật.
            </p>
          </div>
        </footer>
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
                <a className="ds-link" href="/categories">
                  Tất cả danh mục
                </a>
                <a className="cta" href="/products">
                  Xem tất cả sản phẩm
                </a>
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
                ].map(([n, u]) => (
                  <a key={n} href={u}>
                    {n}
                    <ChevronRight size={18} />
                  </a>
                ))}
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
                <label>
                  <input
                    type="checkbox"
                    checked={spacing}
                    onChange={(e) => setSpacing(e.target.checked)}
                  />
                  Giãn chữ, giãn dòng và mở rộng thẻ sản phẩm
                </label>
                <button
                  className="cta outline"
                  onClick={() => {
                    resize(100);
                    setMotion(false);
                    setContrast(false);
                    setSpacing(false);
                  }}
                >
                  Đặt lại mặc định
                </button>{" "}
                <button className="cta" onClick={() => open("")}>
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
                  Nhãn minh họa trong bản trải nghiệm. NKT là người khuyết tật.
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
