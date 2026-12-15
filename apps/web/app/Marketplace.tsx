"use client";
import {
  useState,
  useRef,
  useEffect,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import {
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
} from "./model";
import Seller from "./Seller";
import Checkout from "./Checkout";
import Portals from "./Portals";
import { needs } from "./businessCatalog";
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
const category = (name: string) =>
  "/products?category=" + encodeURIComponent(name);
const shops = (items: Product[]) => [...new Set(items.map((p) => p.shop))];
const storeUrl = (shop: string) => "/store?shop=" + encodeURIComponent(shop);
const ecosystem = [
  ["Marketplace", "/"],
  ["Academy", "/academy"],
  ["Community", "/community"],
  ["Business", "/business"],
  ["Kênh người bán", "/seller"],
  ["Trợ giúp", "/help"],
];
const nav = [
  ["Mua sắm hòa nhập", "/products?made=1"],
  ["Câu chuyện", "/community"],
  ["Hàng mới", "/products?sort=new"],
  ["Ưu đãi", "/offers"],
  ["Bộ sưu tập", "/collections"],
  ["Gian hàng", "/stores"],
];
const account = [
  ["Đơn hàng của tôi", "/orders", Package],
  ["Sản phẩm yêu thích", "/saved", Heart],
  ["Giỏ hàng chung", "/shared", Users],
  ["Tin nhắn", "/messages", MessageCircle],
  ["Thông tin cá nhân", "/profile", UserRound],
  ["Kênh người bán", "/seller", Store],
  ["Trợ giúp", "/help", CircleHelp],
] as const;
const slides = [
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
    "/community?story=may",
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
];
function Categories() {
  return (
    <div className="catrow">
      {cats.map((n, i) => {
        const Icon = icons[i];
        return (
          <a key={n} href={category(n)}>
            <span>
              <Icon size={29} />
            </span>
            {n}
          </a>
        );
      })}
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
  const { go, open, notify } = useMarket();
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
              type="search"
              aria-label={
                business
                  ? "Tìm sản phẩm, nhà cung cấp"
                  : "Tìm sản phẩm, gian hàng, câu chuyện"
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
                      : "Tìm sản phẩm, gian hàng, câu chuyện…"
              }
            />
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
            {(business ? businessNav : nav).map(([name, url, key]) => (
              <a
                key={name}
                href={url}
                aria-current={business && key === active ? "page" : undefined}
              >
                {name}
              </a>
            ))}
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
function Hero({ reducedMotion }: { reducedMotion: boolean }) {
  const [paused, setPaused] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const playing = !paused && !hovered && !focused && !hidden;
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
  }, [playing, index]);
  const s = slides[index];
  const step = (n: number) =>
    set((i) => (i + n + slides.length) % slides.length);
  return (
    <section
      aria-label="Bộ sưu tập nổi bật"
      className="campaign"
      aria-roledescription="Trình chiếu"
      tabIndex={0}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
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
        if (start.current !== null) {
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
      <div className="pager">
        {slides.map((slide, i) => (
          <button
            key={i}
            aria-label={slide[0]}
            aria-pressed={i === index}
            onClick={() => set(i)}
          >
            <i />
          </button>
        ))}
      </div>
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
            <a href={storeUrl(p.shop)}>
              {p.shop} {p.verified && <Badge />}
            </a>
          </div>
          <button
            className="cta outline"
            disabled={!p.stock}
            onClick={() => add(p)}
          >
            {p.stock ? (
              <>
                <ShoppingCart size={18} />
                Thêm vào giỏ
              </>
            ) : (
              "Hết hàng"
            )}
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
function Home({ reducedMotion }: { reducedMotion: boolean }) {
  const { products } = useMarket();
  const pick = (ids: string[]) =>
    ids
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is Product => !!p);
  const recommended = remote
    ? products.slice(0, 10)
    : pick(["1", "12", "10", "6", "16", "13", "24", "8", "2", "29"]);
  return (
    <div className="shell landing">
      <Hero reducedMotion={reducedMotion} />
      <Categories />
      <Heading title="Sản phẩm nổi bật" href="/products" />
      <Cards items={recommended} />
      <Heading title="Câu chuyện làm nghề" href="/community" />
      <Stories />
      <Heading title="Gian hàng nổi bật" href="/stores" />
      <Stores names={shops(products).slice(0, 3)} />
    </div>
  );
}
function Stories({ q = "" }: { q?: string }) {
  const stories = [
    "Từ sợi mây đến chiếc giỏ",
    "Một ngày ở xưởng gốm",
    "Giữ nét riêng trong từng mũi chỉ",
  ]
    .map((title, i) => ({ title, i }))
    .filter((x) => normalize(x.title).includes(normalize(q)));
  return stories.length ? (
    <div className="stories">
      {stories.map(({ title, i }) => (
        <a href={"/community?story=" + ["may", "gom", "vai"][i]} key={i}>
          <img alt="" src={"/story" + (i + 1) + ".jpg"} />
          <strong>
            {title}
            <ArrowRight size={20} />
          </strong>
        </a>
      ))}
    </div>
  ) : (
    <Empty />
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
              .filter((i) => i.shop === n)
              .slice(0, 3)
              .map((p) => (
                <img key={p.id} alt="" src={p.image} />
              ))}
          </div>
          <strong>
            {n}
            {products.some((x) => x.shop === n && x.verified) && <Badge />}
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
function Crumb({ name, p }: { name: string; p?: Product }) {
  return (
    <nav className="crumb" aria-label="Đường dẫn">
      <a href="/">Trang chủ</a>
      <ChevronRight size={15} />
      {p && (
        <>
          <a href={category(p.category)}>{p.category}</a>
          <ChevronRight size={15} />
        </>
      )}
      <span>{name}</span>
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
    tab = params.get("tab") || "",
    max = params.get("max") || "",
    limit = max && Number(max) >= 0 ? Number(max) : Infinity;
  const [mobile, setMobile] = useState(false);
  const inclusive = path === "/products" && made && !q && !tab;
  const title =
    path === "/saved"
      ? "Sản phẩm yêu thích"
      : path === "/stores"
        ? "Gian hàng"
        : q
          ? "Kết quả cho “" + q + "”"
          : inclusive
            ? "Mua sắm hòa nhập"
            : cat ||
              (made
                ? "Sản phẩm do NKT sản xuất"
                : order === "new"
                  ? "Hàng mới"
                  : "Tất cả sản phẩm");
  function url(key: string, value: string) {
    const p = new URLSearchParams(params);
    p.delete("page");
    if (value) p.set(key, value);
    else p.delete(key);
    return p.size ? path + "?" + p : path;
  }
  const all = products.filter(
    (p) =>
      (path !== "/saved" || fav.includes(p.id)) &&
      (!made || p.made) &&
      (!cat || p.category === cat) &&
      p.price <= limit &&
      (!params.has("stock") || p.stock > 0) &&
      normalize([p.name, p.shop, p.category].join(" ")).includes(normalize(q)),
  );
  if (order === "asc" || order === "desc")
    all.sort((a, b) => (a.price - b.price) * (order === "asc" ? 1 : -1));
  if (order === "new" && !remote)
    all.sort(
      (a, b) =>
        (Number.isNaN(+b.id) ? Infinity : +b.id) -
        (Number.isNaN(+a.id) ? Infinity : +a.id),
    );
  const page = Math.max(
    1,
    Math.min(
      Math.ceil(all.length / 12),
      parseInt(params.get("page") || "1") || 1,
    ),
  );
  function clearFilters() {
    const next = new URLSearchParams(params);
    for (const key of ["category", "made", "stock", "max", "page"])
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
        {["", ...cats].map((c) => (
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
      <button type="button" className="clearFilters" onClick={clearFilters}>
        Xóa bộ lọc
      </button>
    </form>
  );
  return (
    <div className="shell browse">
      <Crumb name={title} />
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
            ["stories", "Câu chuyện"],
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
      {tab === "stores" || path === "/stores" ? (
        <Stores
          names={shops(products).filter((n) =>
            normalize(n).includes(normalize(q)),
          )}
        />
      ) : tab === "stories" ? (
        <Stories q={q} />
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
                value={order}
                onChange={(e) => go(url("sort", e.target.value))}
              >
                <option value="">Liên quan</option>
                <option value="new">Hàng mới</option>
                <option value="asc">Giá tăng dần</option>
                <option value="desc">Giá giảm dần</option>
              </select>
            </div>
            {all.length ? (
              <Cards items={all.slice((page - 1) * 12, page * 12)} />
            ) : (
              <Empty />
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
function Detail({ p }: { p: Product }) {
  const { add, open, products, notify } = useMarket();
  const [n, set] = useState(1),
    [zoom, z] = useState(false);
  return (
    <div className="shell browse">
      <Crumb name={p.name} p={p} />
      <div className="surface detail">
        <div className="photo">
          <button aria-label="Phóng to ảnh" onClick={() => z(true)}>
            <img src={p.image} alt={p.alt || p.name} />
          </button>
          <Like p={p} />
        </div>
        <div className="choices">
          <h1>{p.name}</h1>
          <strong>{money(p.price)}</strong>
          {p.made && (
            <button className="trustBtn" onClick={() => open("trust")}>
              <Badge made /> <CircleHelp size={16} />
            </button>
          )}
          <p>
            Mã sản phẩm · {p.id}　
            {p.stock ? "Còn " + p.stock + " sản phẩm" : "Hết hàng"}
          </p>
          {p.family && (
            <div className="variants">
              <span>Màu sắc</span>
              {products
                .filter((x) => x.family === p.family)
                .map((x) => (
                  <a
                    key={x.id}
                    href={"/product/" + x.id}
                    aria-current={x.id === p.id ? "page" : undefined}
                  >
                    {x.variant}
                    {x.stock === 0 ? " · Hết hàng" : ""}
                  </a>
                ))}
            </div>
          )}
          <div className="amount">
            Số lượng{" "}
            <div>
              <button
                aria-label="Giảm số lượng"
                disabled={n <= 1}
                onClick={() => set(n - 1)}
              >
                <Minus size={16} />
              </button>
              {n}
              <button
                aria-label="Tăng số lượng"
                disabled={n >= p.stock}
                onClick={() => set(n + 1)}
              >
                <Plus size={16} />
              </button>
            </div>
          </div>
          <p>
            <Truck />
            Phí giao hàng được tính khi thanh toán
          </p>
          <a href="/help">
            <RotateCcw />
            Xem hướng dẫn đổi trả
          </a>
          <div className="buy">
            <button
              disabled={!p.stock}
              className="cta outline"
              onClick={() => add(p, n)}
            >
              <ShoppingCart size={20} />
              Thêm vào giỏ
            </button>
            <button
              disabled={!p.stock}
              className="cta"
              onClick={() => add(p, n, true)}
            >
              Mua ngay
            </button>
          </div>
          <div className="merchant">
            <a href={storeUrl(p.shop)}>
              <Store size={20} />
              {p.shop}
              {p.verified && <Badge />}
            </a>
            <a
              href={
                "/messages?shop=" +
                encodeURIComponent(p.shop) +
                "&product=" +
                encodeURIComponent(p.id)
              }
            >
              <MessageCircle size={20} />
              Nhắn tin
            </a>
          </div>
        </div>
      </div>
      <section className="surface desc">
        <h2>Mô tả sản phẩm</h2>
        <p>{p.description}</p>
        <button
          className="cta outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(location.href);
              notify("Đã sao chép liên kết sản phẩm");
            } catch {
              open("share");
            }
          }}
        >
          <Share2 size={18} />
          Sao chép liên kết
        </button>
      </section>
      <Heading title="Có thể bạn cũng thích" />
      <Cards
        items={products
          .filter((x) => x.id !== p.id)
          .sort(
            (a, b) =>
              Number(b.category === p.category) -
              Number(a.category === p.category),
          )
          .slice(0, 5)}
      />
      {zoom && (
        <Sheet close={() => z(false)} title={p.name}>
          <img style={{ width: "100%" }} alt={p.alt || p.name} src={p.image} />
        </Sheet>
      )}
    </div>
  );
}
function Shop({ shop }: { shop: string }) {
  const { products, open } = useMarket();
  const [following, set] = useState<string[]>([]);
  useEffect(() => set(read("following", [])), []);
  const followed = following.includes(shop);
  const items = products.filter((p) => p.shop === shop);
  return items.length ? (
    <div className="shell browse">
      <Crumb name={shop} />
      <section className="surface shopbox">
        <div>
          <h1>{shop}</h1>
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
              ? following.filter((x) => x !== shop)
              : [...following, shop];
            set(a);
            save("following", a);
          }}
        >
          {followed ? "Đang theo dõi" : "Theo dõi"}
        </button>
        <a className="cta" href={"/messages?shop=" + encodeURIComponent(shop)}>
          Nhắn tin
        </a>
      </section>
      <Heading title="Sản phẩm của gian hàng" />
      <Cards items={items} />
    </div>
  ) : (
    <Empty />
  );
}
function Account({ profile }: { profile: boolean }) {
  const { go, notify } = useMarket();
  const [name, setName] = useState("Minh Anh");
  useEffect(() => setName(read("name", "Minh Anh")), []);
  return (
    <div className="shell browse">
      <Crumb name="Tài khoản" />
      <section className="surface accountBox">
        {profile ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save("name", name.trim());
              go("/account");
              notify("Đã cập nhật thông tin");
            }}
          >
            <h1>Thông tin cá nhân</h1>
            <label>
              Tên hiển thị
              <input
                required
                pattern=".*\S.*"
                value={name}
                maxLength={64}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <button className="cta">Lưu thay đổi</button>
          </form>
        ) : (
          <>
            <h1>Xin chào, {name}</h1>
            <p>Tài khoản trải nghiệm</p>
            {account.map(([title, url, Icon]) => (
              <a key={url} href={url}>
                <Icon />
                {title}
                <ChevronRight />
              </a>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
function Extras({ offers }: { offers: boolean }) {
  return (
    <div className="shell browse">
      <Crumb name={offers ? "Ưu đãi" : "Bộ sưu tập"} />
      {offers ? (
        <div className="surface blank">
          <Gift size={36} />
          <h1>Ưu đãi</h1>
          <p>
            Nhập mã ENAB10 trong giỏ hàng để giảm 10%, tối đa 30.000₫ cho mỗi
            đơn trải nghiệm.
          </p>
          <a className="cta" href="/products?max=200000">
            Sản phẩm đến 200.000₫
          </a>
        </div>
      ) : (
        <>
          <h1>Bộ sưu tập</h1>
          <div className="stories">
            {[
              ["Góc sống mỗi ngày", "Gia dụng", "home"],
              ["Quà tặng thủ công", "Thủ công", "craft"],
              ["Chăm sóc bản thân", "Làm đẹp", "beauty"],
            ].map(([title, c, img]) => (
              <a key={c} href={category(c)}>
                <img alt="" src={"/" + img + ".jpg"} />
                <strong>
                  {title}
                  <ArrowRight />
                </strong>
              </a>
            ))}
          </div>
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
    [products, setProducts] = useState<Product[]>(remote ? [] : initial),
    [cart, setBag] = useState<Bag>({}),
    [fav, setFav] = useState<string[]>([]),
    [status, notify] = useState(""),
    [size, resize] = useState(100),
    [contrast, setContrast] = useState(false),
    [motion, setMotion] = useState(false),
    [loaded, ready] = useState(false),
    [error, fail] = useState(false);
  const [path, search] = route.split("?"),
    params = new URLSearchParams(search),
    p = products.find((x) => x.id === path.slice(9));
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
      .then(setProducts)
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
    const change = () => {
      open("");
      setRoute(location.pathname + location.search);
    };
    const sync = (e: StorageEvent) => {
      if (e.key === "enab.cart") setBag(read("cart", {}));
      if (e.key === "enab.published") load();
    };
    window.addEventListener("popstate", change);
    window.addEventListener("storage", sync);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      window.removeEventListener("popstate", change);
      window.removeEventListener("storage", sync);
    };
  }, []);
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
    if (location.pathname + location.search !== url)
      window.history.pushState(null, "", url);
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
    const qty = (cart[item.id] || 0) + n;
    if (qty > item.stock) {
      notify("Vượt số lượng có sẵn. Vui lòng kiểm tra giỏ hàng.");
      return;
    }
    setCart({ ...cart, [item.id]: qty });
    if (buy) {
      save("checkout-source", "personal");
      go("/checkout");
    } else notify("Đã thêm vào giỏ hàng");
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
    setProducts((old) => [result, ...old.filter((x) => x.id !== result.id)]);
  }
  const Wrapper = checkout || path === "/seller" ? "div" : "main";
  return (
    <Market.Provider value={{ go, open, products, fav, add, like, notify }}>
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
            <Home reducedMotion={motion} />
          ) : checkout ? (
            <Checkout {...{ path, cart, setCart, products, go }} />
          ) : path === "/seller" ? (
            <Seller {...{ go, publish }} />
          ) : [
              "/messages",
              "/business",
              "/academy",
              "/community",
              "/help",
              "/admin",
            ].includes(path) ? (
            <Portals path={route} go={go} products={products} />
          ) : ["/products", "/saved", "/stores"].includes(path) ? (
            <Listing
              key={JSON.stringify([path, params.get("q"), params.get("tab")])}
              path={path}
              params={params}
              replaceFilters={replaceFilters}
            />
          ) : path.startsWith("/product/") && p ? (
            <Detail key={p.id} p={p} />
          ) : path === "/store" ? (
            <Shop shop={params.get("shop") || ""} />
          ) : ["/account", "/profile"].includes(path) ? (
            <Account profile={path === "/profile"} />
          ) : ["/offers", "/collections"].includes(path) ? (
            <Extras offers={path === "/offers"} />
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
            <button onClick={() => open("trust")}>Nhãn xác minh</button>
            {path !== "/business" && <a href="/admin">Quản trị</a>}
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
                    : [...nav, ["Danh mục", "/products"]]),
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
