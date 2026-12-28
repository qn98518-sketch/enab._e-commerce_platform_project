"use client";
import { useLanguage, useTranslation } from "@/features/language/LanguageProvider";
import { sectionMenu, sectionSearch } from "./sectionNavigation";
import SiteFooter from "./SiteFooter";
import navigation from "./sectionNavigation.module.css";
import LanguageSwitch from "@/features/language/LanguageSwitch";
import { useManagedContent } from "@/features/cms/useManagedContent";
import { workspaceRequest } from "@/features/workspace/api";
import { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import {
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Mic,
  Menu,
  MessageCircle,
  Bell,
  Heart,
  ShoppingCart,
  FileText,
  Store,
  CircleHelp,
  Accessibility,
  Search,
  House,
  LayoutGrid,
  Package,
  Building2,
  BookOpen,
  BookmarkCheck,
  Video,
  CalendarDays,
  Newspaper,
  Users,
  Radio,
  UserCheck,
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
import {
  announceCart,
  cartChanged,
  commerceRequest,
} from "@/features/checkout/commerce-api";
import type { CartSnapshot } from "@enab/shared/checkout";
import ShoppingAccess from "@/features/checkout/ShoppingAccess";
import { useNoticeCount } from "@/features/portals/notice-count";
import Portals from "@/features/portals/Portals";
import {
  HomeClose,
  NeedsRail,
  Entrances,
  InclusiveLinks,
  Journey,
  CollectionGrid,
  Offer,
  StoryResults,
  usePublishedStories,
} from "@/features/discovery/Discovery";
import { categoryHref } from "@/features/catalog/categories";
import { businessNeedOptions } from "@enab/shared/workspace";
import { homepageSlides, type CampaignSlide } from "./homepageSlides";
import BuyerAccountMenu from "@/features/account/BuyerAccountMenu";
import categoryPopup from "./category-popup.module.css";
import InclusiveMenu from "./InclusiveMenu";
import {
  VerificationCenter,
  VerificationDirectory,
} from "@/features/verification/PublicVerification";
import { VerificationReport } from "@/features/verification/VerificationReport";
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
import { Listing, Shop, Detail, DiscoveryPage } from "./MarketplaceViews";
import dynamic from "next/dynamic";
import RouteLoading from "./RouteLoading";
import { needsCatalog, warmRoute } from "./routeResources";
import { useSectionMotion } from "./useSectionMotion";
const AdminPortal = dynamic(() => import("@/features/admin/AdminPortal"), {
  loading: RouteLoading,
});
const WorkspacePage = dynamic(
  () => import("@/features/workspace/WorkspacePage"),
  { loading: RouteLoading },
);
const WorkspacePolicyPage = dynamic(
  () =>
    import("@/features/workspace/Policies").then((m) => m.WorkspacePolicyPage),
  { loading: RouteLoading },
);
const ContentConsent = dynamic(() => import("@/features/cms/ContentConsent"), {
  loading: RouteLoading,
});
const SellerEntry = dynamic(() => import("@/features/seller/SellerEntry"), {
  loading: RouteLoading,
});
const BuyerAccount = dynamic(() => import("@/features/account/BuyerAccount"), {
  loading: RouteLoading,
});
const BuyerPurchases = dynamic(
  () => import("@/features/account/BuyerPurchases"),
  { loading: RouteLoading },
);
const Checkout = dynamic(() => import("@/features/checkout/Checkout"), {
  loading: RouteLoading,
});
const CloudCheckout = dynamic(
  () => import("@/features/checkout/CloudCheckout"),
  { loading: RouteLoading },
);
const Information = dynamic(
  () => import("@/features/information/Information"),
  { loading: RouteLoading },
);
type Bag = Record<string, number>;
function prepareLink(event: React.SyntheticEvent) {
  if (!(event.target instanceof Element)) return;
  const a = event.target.closest("a");
  if (
    a &&
    !a.target &&
    !a.hasAttribute("download") &&
    a.origin === location.origin &&
    a.pathname !== location.pathname
  ) {
    warmRoute(a.pathname, true);
  }
}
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
const needImages = {
  gift: "/categories/biz-gift.webp",
  office: "/categories/biz-office.webp",
  event: "/categories/biz-event.webp",
  equipment: "/categories/biz-equipment.webp",
  wholesale: "/categories/biz-wholesale.webp",
} as const;

function BusinessCategories() {
  const ui = useTranslation();
  return (
    <nav aria-label={ui("Nhu cầu mua hàng")}>
      <div className={"catrow " + categoryPopup.needs}>
        {businessNeedOptions.map(({ key, title }) => (
          <a key={key} href={"/business?view=catalog&need=" + key}>
            <span>
              <img
                src={needImages[key]}
                alt=""
                loading="lazy"
                decoding="async"
              />
            </span>
            {ui(title)}
          </a>
        ))}
      </div>
      <div className={categoryPopup.actions}>
        <a href="/business?view=catalog">{ui("Tất cả sản phẩm B2B")}</a>
      </div>
    </nav>
  );
}

function Categories() {
  const ui = useTranslation();
  return (
    <div className="catrow">
      {activeCats.map(({ name, image, id }) => (
        <a key={id} href={categoryHref(id)}>
          <span>
            <img src={image} alt="" loading="lazy" decoding="async" />
          </span>
          {ui(name)}
        </a>
      ))}
    </div>
  );
}
function ServiceSwitcher({ path }: { path: string }) {
  const ui = useTranslation();
  const active =
    ecosystem
      .slice(1)
      .find((x) => path === x[1] || path.startsWith(x[1] + "/"))?.[1] ?? "/";
  return (
    <>
      <a className="skip" href="#main">
        {ui("Bỏ qua điều hướng")}
      </a>
      <nav
        className={path === "/business" ? "eco biz-switcher" : "eco"}
        aria-label={ui("Hệ sinh thái")}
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
              {ui(name)}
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
  const ui = useTranslation();
  const { go, open, notify, products } = useMarket();
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => setRecent(read("recentSearch", [])), []);

  const { language } = useLanguage();
  const business = path === "/business";
  const unread = useNoticeCount(path === "/messages");
  const section = sectionMenu(path,params);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const bar = strip.current;
    const current = bar?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!bar || !current || bar.scrollWidth <= bar.clientWidth) return;
    const item = current.getBoundingClientRect();
    const bounds = bar.getBoundingClientRect();
    if(item.left < bounds.left || item.right > bounds.right) {
      bar.scrollLeft += item.left - bounds.left - (bounds.width - item.width)/2;
    }
  },[section?.active,language]);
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
      next.delete("page");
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
    api.lang = language === "en" ? "en-US" : "vi-VN";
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
            href={section ? path : business ? "/business" : "/"}
            aria-label={section ? "enab. " + (path === "/academy" ? "Academy" : "Community") : business ? "enab. Business" : ui("enab. Trang chủ")}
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
              const destination = sectionSearch(path, query, params);
              if (destination) {
                setQuery(query.trim());
                go(destination);
                return;
              }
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
              list={business || section ? undefined : "search-suggestions"}
              maxLength={section?.maxLength}
              type="search"
              aria-label={
                section ? ui(section.placeholder) : business
                  ? ui("Tìm sản phẩm, nhà cung cấp")
                  : ui("Tìm sản phẩm, gian hàng")
              }
              value={query}
              onChange={(e) => updateQuery(e.target.value)}
              placeholder={
                listening
                  ? ui("Đang nghe…")
                  : section ? ui(section.placeholder) : compact
                    ? business
                      ? ui("Tìm hàng B2B…")
                      : ui("Tìm sản phẩm…")
                    : business
                      ? ui("Tìm sản phẩm, nhà cung cấp…")
                      : ui("Tìm sản phẩm, gian hàng…")
              }
            />
            {!business && !section && (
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
                aria-label={listening ? ui("Dừng nghe") : ui("Tìm bằng giọng nói")}
                aria-pressed={listening}
                onClick={dictate}
              >
                <Mic size={20} />
              </button>
            )}
            <button className="submit" aria-label={ui("Tìm kiếm")}>
              <span>{ui("Tìm kiếm")}</span>
              <Search size={21} />
            </button>
          </form>
          <div className={section ? "quick " + navigation.actions : "quick"}>
            <a href="/messages" aria-label={ui("Tin nhắn")}>
              <MessageCircle />
              <span>{ui("Tin nhắn")}</span>
            </a>
            <a
              className={navigation.bell}
              href="/messages?tab=notifications"
              aria-label={unread ? ui("Thông báo chưa đọc:") + " " + unread : ui("Thông báo")}
            >
              <Bell />
              <span>{ui("Thông báo")}</span>
              {!!unread && <b aria-hidden="true">{unread > 99 ? "99+" : unread}</b>}
            </a>
            <BuyerAccountMenu placement="header" />
            {!business && !section && (
              <a href="/saved" aria-label={ui("Yêu thích")} aria-current={path === "/saved" ? "page" : undefined}>
                <Heart />
                <span>{ui("Yêu thích")}</span>
              </a>
            )}
            {business ? (
              <a href="/business?view=new" aria-label={ui("Yêu cầu báo giá")}>
                <FileText />
                <span>{ui("Yêu cầu báo giá")}</span>
              </a>
            ) : !section && (
              <a href="/cart" aria-label={ui("Giỏ hàng") + " " + count}>
                <ShoppingCart />
                <span>{ui("Giỏ hàng")}</span>{" "}
                <b aria-live="polite">{count}</b>
              </a>
            )}
            <button aria-label={ui("Mở menu")} onClick={() => open("menu")}>
              <Menu />
            </button>
          </div>
        </div>
        <nav
          className={section ? "shopnav " + navigation.sectionNav : "shopnav"}
          aria-label={section ? ui(section.name) : business ? ui("Mua hàng doanh nghiệp") : ui("Mua sắm")}
        >
          <div ref={strip} className={"shell " + navigation.links}>
            {section ? section.links.map(([name, url]) => (
              <a key={url} href={url} aria-current={url===section.active ? "page" : undefined}>
                {ui(name)}
              </a>
            )) : (
              <>
            <button aria-haspopup="dialog" onClick={() => open("cats")}>
              <Menu size={20} />
              {business ? ui("Danh mục B2B") : ui("Danh mục")}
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
                      (business ? key === active : (url === path || (url === "/products?sort=new" && path === "/products" && params.get("sort")==="new") || (path.startsWith(url + "/")))) ? "page" : undefined
                    }
                  >
                    {ui(name)}
                  </a>
                ),
            )}
              </>
            )}
            <LanguageSwitch />
          </div>
        </nav>
      </header>
      <nav className="bottomnav" aria-label={ui("Điều hướng nhanh")}>
        {business ? (
          <>
            <a aria-current={active === "home" ? "page" : undefined} href="/business">
              <House />
              {ui("Tổng quan")}
            </a>
            <button type="button" onClick={() => open("cats")}>
              <LayoutGrid />
              {ui("Danh mục")}
            </button>
            <a
              aria-current={active === "catalog" ? "page" : undefined}
              href="/business?view=catalog"
            >
              <Package />
              {ui("Sản phẩm")}
            </a>
            <a
              aria-current={active === "suppliers" ? "page" : undefined}
              href="/business?view=suppliers"
            >
              <Building2 />
              {ui("Cung ứng")}
            </a>
            <a
              aria-current={active === "requests" ? "page" : undefined}
              href="/business?view=requests"
            >
              <FileText />
              {ui("Báo giá")}
            </a>
            <BuyerAccountMenu placement="bottom" />
          </>
        ) : path === "/academy" ? (
          <>
            <a
              aria-current={section?.active === "/academy?view=courses" ? "page" : undefined}
              href="/academy?view=courses"
            >
              <BookOpen />
              {ui("Khóa học")}
            </a>
            <a
              aria-current={section?.active === "/academy?view=my" ? "page" : undefined}
              href="/academy?view=my"
            >
              <BookmarkCheck />
              {ui("Của tôi")}
            </a>
            <a
              aria-current={section?.active === "/academy?view=events" ? "page" : undefined}
              href="/academy?view=events"
            >
              <Video />
              {ui("Workshop")}
            </a>
            <a
              aria-current={section?.active === "/academy?view=schedule" ? "page" : undefined}
              href="/academy?view=schedule"
            >
              <CalendarDays />
              {ui("Lịch học")}
            </a>
            <a
              aria-current={section?.active === "/academy?view=support" ? "page" : undefined}
              href="/academy?view=support"
            >
              <CircleHelp />
              {ui("Hỗ trợ")}
            </a>
            <BuyerAccountMenu placement="bottom" />
          </>
        ) : path === "/community" ? (
          <>
            <a
              aria-current={section?.active === "/community" ? "page" : undefined}
              href="/community"
            >
              <Newspaper />
              {ui("Bảng tin")}
            </a>
            <a
              aria-current={section?.active === "/community?view=groups" ? "page" : undefined}
              href="/community?view=groups"
            >
              <Users />
              {ui("Nhóm")}
            </a>
            <a
              aria-current={section?.active === "/community?view=live" ? "page" : undefined}
              href="/community?view=live"
            >
              <Radio />
              {ui("Livestream")}
            </a>
            <a
              aria-current={section?.active === "/community?view=mentors" ? "page" : undefined}
              href="/community?view=mentors"
            >
              <UserCheck />
              {ui("Mentor")}
            </a>
            <a
              aria-current={section?.active === "/community?view=events" ? "page" : undefined}
              href="/community?view=events"
            >
              <CalendarDays />
              {ui("Sự kiện")}
            </a>
            <BuyerAccountMenu placement="bottom" />
          </>
        ) : (
          <>
            <a aria-current={path === "/" ? "page" : undefined} href="/">
              <House />
              {ui("Trang chủ")}
            </a>
            <button type="button" onClick={() => open("cats")}>
              <LayoutGrid />
              {ui("Danh mục")}
            </button>
            <button
              type="button"
              onClick={() => {
                window.scrollTo(0, 0);
                document.getElementById("query")?.focus();
              }}
            >
              <Search />
              {ui("Tìm kiếm")}
            </button>
            <a href="/saved" aria-current={path === "/saved" ? "page" : undefined}>
              <Heart />
              {ui("Yêu thích")}
            </a>
            <a href="/cart" aria-current={path === "/cart" ? "page" : undefined}>
              <ShoppingCart />
              {ui("Giỏ hàng")} {count || ""}
            </a>
            <BuyerAccountMenu placement="bottom" />
          </>
        )}
      </nav>
    </>
  );
}
const slideIntervalMs = 5000;
function Hero({
  reducedMotion,
  slides,
}: {
  reducedMotion: boolean;
  slides: CampaignSlide[];
}) {
  const ui = useTranslation();
  const [paused, setPaused] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touching, setTouching] = useState(false);
  const [hidden, setHidden] = useState(false);
  const canRotate = slides.length > 1;
  const playing = canRotate && !paused && !hovered && !focused && !touching && !hidden;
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
      slideIntervalMs,
    );
    return () => window.clearTimeout(timer);
  }, [playing, index, slides.length]);
  const activeIndex = Math.min(index, slides.length - 1);
  const s = slides[activeIndex];
  const nextImage = slides[(activeIndex + 1) % slides.length][5];
  useEffect(() => {
    if (!playing) return;
    const image = new Image();
    image.fetchPriority = "low";
    image.src = nextImage;
  }, [playing, nextImage]);
  const step = (n: number) =>
    set((i) => (i + n + slides.length) % slides.length);
  return (
    <section
      aria-label={ui("Bộ sưu tập nổi bật")}
      className="campaign"
      aria-roledescription={canRotate ? "Trình chiếu" : undefined}
      tabIndex={canRotate ? 0 : undefined}
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch") setHovered(true);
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
        setTouching(true);
        start.current = e.touches[0].clientX;
      }}
      onTouchCancel={() => {
        setTouching(false);
        start.current = null;
      }}
      onTouchEnd={(e) => {
        if (canRotate && start.current !== null) {
          const dx = e.changedTouches[0].clientX - start.current;
          if (Math.abs(dx) > 65) step(dx < 0 ? 1 : -1);
        }
        setTouching(false);
        start.current = null;
      }}
    >
      <div className="campaignPhoto">
        <img key={index} src={s[5]} alt={ui(s[6])} fetchPriority="high" />
      </div>
      <div
        className="copy"
        aria-live={playing ? "off" : "polite"}
        aria-atomic="true"
      >
        <h1>
          {ui(s[0])}
          {s[1] && (
            <>
              <br />
              <span>{ui(s[1])}</span>
            </>
          )}
        </h1>
        <p>
          {slides.map((slide, i) => (
            <span key={i} aria-hidden={i !== activeIndex}>
              {ui(slide[2])}
            </span>
          ))}
        </p>
        <a href={s[4]} className="cta amber">
          {ui(s[3])}
          <ArrowRight size={20} />
        </a>
      </div>
      {canRotate && (
        <div className="pager">
          {slides.map((slide, i) => (
            <button
              key={i}
              aria-label={ui(slide[0])}
              aria-pressed={i === activeIndex}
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
            aria-label={paused ? ui("Phát trình chiếu") : ui("Tạm dừng trình chiếu")}
            title={paused ? ui("Phát khi con trỏ và tiêu điểm rời banner") : ui("Tạm dừng trình chiếu")}
            onClick={(event) => {
              // Pointer activation can leave focus stuck on the play button.
              // Keep keyboard focus and pause while the pointer is over the hero.
              if (paused && event.detail > 0) event.currentTarget.blur();
              setPaused((value) => !value);
            }}
          >
            {paused ? <Play size={19} /> : <Pause size={19} />}
          </button>
          <button aria-label={ui("Ảnh trước")} onClick={() => step(-1)}>
            <ChevronLeft />
          </button>
          <button aria-label={ui("Ảnh sau")} onClick={() => step(1)}>
            <ChevronRight />
          </button>
        </div>
      )}
    </section>
  );
}
function Home({ reducedMotion, pending }: { reducedMotion: boolean; pending: boolean }) {
  const ui = useTranslation();
  const { products } = useMarket();
  const banners = useManagedContent("banner");
  const stories = usePublishedStories();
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
  const collections = usePublicCollections();
  if (pending) return <RouteLoading />;
  const availableCollections = (collections.items ?? []).filter(
    (collection) => collectionProducts(collection, products).length > 0,
  );
  const featuredCollections = availableCollections.slice(0, 4);
  const moreCollections = availableCollections.slice(4);
  const featuredShops = shops(products).slice(0, 3);
  const fallbackSlides = homepageSlides({
    hasMade: madeProducts.length > 0,
    hasPlates: products.some((p) => normalize(p.name).includes("dia")),
    hasStory: (id) => stories.items.some((story) => story.key === id),
  });
  const slides: CampaignSlide[] = banners.managedKinds.includes("banner")
    ? banners.items
        .filter((b) => b.data.slot === "homepage-hero")
        .map((b) => [
          b.title,
          "",
          b.data.summary,
          b.data.buttonLabel,
          b.data.href,
          b.data.image,
          b.data.alt,
        ])
    : remote && (banners.loading || banners.error)
      ? []
      : fallbackSlides;
  return (
    <div className="shell landing">
      {banners.loading ? (
        <div className="banner-loading" role="status">{ui("Đang tải…")}</div>
      ) : slides.length > 0 ? (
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
          <Heading title={ui("Khám phá danh mục")} href="/categories" />
          <Categories />
        </>
      )}
      {madeProducts.length > 0 && (
        <>
          <Heading
            title={ui("Sản phẩm do người khuyết tật làm ra")}
            href="/products?made=1"
          />
          <Cards items={madeProducts} />
        </>
      )}
      {stories.items.length > 0 && (
        <>
          <Heading title={ui("Mỗi sản phẩm, một câu chuyện.")} href="/stories" />
          <StoryResults home feed={stories} />
        </>
      )}
      {!remote && <Offer />}
      {recommended.length > 0 && (
        <>
          <Heading title={ui("Lựa chọn cho mỗi ngày")} href="/products" />
          <Cards items={recommended} />
        </>
      )}
      {featuredCollections.length > 0 && (
        <>
          <Heading title={ui("Bộ sưu tập dành cho bạn")} href="/collections" />
          <CollectionGrid items={featuredCollections} />
        </>
      )}
      {moreCollections.length > 0 && (
        <>
          <Heading title={ui("Khám phá thêm")} href="/collections" />
          <CollectionGrid items={moreCollections} />
        </>
      )}
      <Journey />
      <NeedsRail items={shoppingNeeds} />
      {period && (
        <>
          <Heading title={ui("Bán chạy")} href="/products?sort=best" />
          <p className="sales-period">{ui("Theo số lượng bán hợp lệ ·")} {period}</p>
          <Cards items={bySales(products).slice(0, 5)} />
        </>
      )}
      {newest.length > 0 && (
        <>
          <Heading title={ui("Hàng mới")} href="/products?sort=new" />
          <Cards items={newest} />
        </>
      )}
      <InclusiveLinks products={products} />
      {featuredShops.length > 0 && (
        <>
          <Heading title={ui("Gian hàng nổi bật")} href="/stores" />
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
export default function Marketplace(props: {initialRoute:string}) {
  return <MarketplaceContent {...props}/>;
}
function MarketplaceContent({
  initialRoute,
}: {
  initialRoute: string;
}) {
  const ui = useTranslation();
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
    [spacing, setSpacing] = useState(false),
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
  const menu = sectionMenu(path,params);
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
  const catalogRequired = remote
    ? needsCatalog(path, params)
    : path !== "/seller";
  const lastCatalogRead = useRef(0);
  const fetching = useRef(false);
  const [settingsReady, setSettingsReady] = useState(false);
  const load = useCallback((background = false) => {
    if (fetching.current) return;
    fetching.current = true;
    if (!background) fail(false);
    void gateway
      .list()
      .then((items) => {
        setProducts(publicCatalog(items));
        lastCatalogRead.current = Date.now();
        fail(false);
      })
      .catch(() => {
        if (!background) fail(true);
        else
          setProducts((previous) =>
            publicCatalog(
              previous.map((p) => ({ ...p, verificationClaims: [] })),
            ),
          );
      })
      .finally(() => {
        fetching.current = false;
        ready(true);
      });
  }, []);
  useSectionMotion(path, params, motion);
  useEffect(() => {
    setBag(remote ? {} : read("cart", {}));
    setFav(remote ? [] : read("favorites", []));
    if (remote && currentAccount())
      void workspaceRequest<{ product_id: string }[]>("/preferences/favorites")
        .then((rows) => setFav(rows.map((r) => r.product_id)))
        .catch(() => {});
    resize(read("size", 100));
    setContrast(read("contrast", false));
    setSpacing(read("spacing", false));
    setMotion(read("motion", false));
    setSettingsReady(true);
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
      if (!remote && e.key === "enab.favorites") setFav(read("favorites", []));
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
    const reloadCatalog = () => load();
    window.addEventListener("enab:shop-updated", reloadCatalog);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      stopAuth();
      window.removeEventListener(cartChanged, updateCart);
      window.removeEventListener(
        "enab:accessibility-changed",
        applyAccessibility,
      );
      window.removeEventListener(sessionChanged, resetSessionViews);
      window.removeEventListener("pageshow", restorePage);
      window.removeEventListener("popstate", change);
      window.removeEventListener("storage", sync);
      window.removeEventListener("enab:shop-updated", reloadCatalog);
      window.history.scrollRestoration = previousScrollRestoration;
    };
  }, [load]);
  useEffect(() => {
    if (!catalogRequired) return;
    if (!loaded) {
      if (remote) warmRoute(path);
      load();
    } else if (
      remote &&
      lastCatalogRead.current &&
      Date.now() - lastCatalogRead.current > 60000
    ) {
      load(true);
    }
    if (!remote || !loaded) return;
    const refresh = () => {
      if (!document.hidden) load(true);
    };
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 60000);
    return () => {
      window.removeEventListener("focus", refresh);
      clearInterval(timer);
    };
  }, [catalogRequired, path, loaded, load]);
  useLayoutEffect(() => {
    if (backScroll.current === null) return;
    window.scrollTo({ top: backScroll.current, behavior: "instant" });
    backScroll.current = null;
  }, [route]);
  useEffect(() => {
    document.documentElement.style.fontSize = size + "%";
    document.body.classList.toggle("contrast", contrast);
    document.body.classList.toggle("reading-space", spacing);
    document.body.classList.toggle("still", motion);
    if (settingsReady) {
      try {
        save("size", size);
        save("contrast", contrast);
        save("spacing", spacing);
        save("motion", motion);
      } catch {
        notify("Không thể lưu tùy chọn trên thiết bị");
      }
    }
  }, [size, contrast, motion, spacing, settingsReady]);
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
  function go(url: string, productHeading?: string) {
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
    if (!productHeading) window.scrollTo(0, 0);
    requestAnimationFrame(() => {
      const section = productHeading && document.getElementById(productHeading);
      if (section) {
        const mast = document.querySelector(".mast");
        const top = window.scrollY + section.getBoundingClientRect().top;
        window.scrollTo({
          top: top - (mast?.getBoundingClientRect().height ?? 0) - 16,
          behavior: "instant",
        });
        section.focus({ preventScroll: true });
        return;
      }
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
          rows.includes(id) ? rows.filter((v) => v !== id) : [id, ...rows],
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
  const Wrapper =
    checkout || path === "/seller" || path === "/admin" ? "div" : "main";
  return (
    <Market.Provider
      key={sessionRevision}
      value={{ go, open, products, fav, add, like, notify }}
    >
      <div
        className="site"
        onPointerOver={prepareLink}
        onFocus={prepareLink}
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
            go(a.pathname + a.search, a.dataset.productHeading);
          }
        }}
      >
        {path !== "/seller" && path !== "/admin" && (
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
        <button
          type="button"
          className="access-bubble"
          aria-label={ui("Trợ năng")}
          title={ui("Trợ năng")}
          aria-haspopup="dialog"
          onClick={() => open("access")}
        >
          <Accessibility size={28} aria-hidden="true" />
        </button>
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
            <WorkspacePolicyPage
              id={params.get("version") ?? undefined}
              section={params.get("id") ?? params.get("section") ?? undefined}
            />
          ) : ["/account", "/profile"].includes(path) ? (
            <BuyerAccount
              key={path === "/account" && !params.get("view") ? route + sessionRevision : route}
              params={params}
              products={products}
              go={go}
              favorites={fav}
              openAccess={() => open("access")}
              profile={path === "/profile"}
            />
          ) : error && catalogRequired && !checkout && path !== "/messages" ? (
            <div role="alert" className="surface blank">
              {ui("Không tải được dữ liệu.")}{" "}
              <button className="cta" onClick={() => load()}>
                {ui("Thử lại")}
              </button>
            </div>
          ) : path === "/" ? (
            <Home reducedMotion={motion} pending={remote && !loaded} />
          ) : !loaded && catalogRequired && path !== "/messages" && path !== "/shared" &&
            path !== "/stories/detail" &&
            !(path === "/business" && (params.get("view") ?? "home") === "home") &&
            (remote || checkout || (path.startsWith("/product/") && !p)) ? (
            <RouteLoading />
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
              key={path}
              params={params}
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
              <a href="/trust">{ui("Trung tâm xác minh")}</a>
              <h1>{ui("Báo cáo thông tin xác minh")}</h1>
              <VerificationReport params={params} />
            </section>
          ) : path === "/content/consent" ? (
            <ContentConsent id={params.get("id") ?? ""} />
          ) : path === "/admin" ? (
            <AdminPortal
              params={params}
              openAccessibility={() => open("access")}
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
              replace={replaceFilters}
              catalogPending={remote && !loaded}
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
        {path !== "/seller" && path !== "/admin" && <SiteFooter />}
        {sheet && (
          <Sheet key={sheet} title={titles[sheet]} close={() => open("")}>
            {sheet === "cats" && path === "/business" ? (
              <BusinessCategories />
            ) : sheet === "cats" ? (
              <>
                <Categories />
                <nav
                  className={categoryPopup.actions}
                  aria-label={ui("Khám phá danh mục và sản phẩm")}
                >
                  <a href="/categories">{ui("Tất cả danh mục")}</a>
                  <a href="/products">{ui("Tất cả sản phẩm")}</a>
                </nav>
              </>
            ) : sheet === "menu" ? (
              <div className="menuLinks">
                <LanguageSwitch placement="menu" />
                {path === "/business" && (
                  <button
                    type="button"
                    className={categoryPopup.menuTrigger}
                    aria-haspopup="dialog"
                    onClick={() => open("cats")}
                  >
                    {ui("Danh mục B2B")}
                    <ChevronRight size={18} />
                  </button>
                )}
                {[
                  ...(menu ? menu.links : path === "/business"
                    ? [
                        ...businessNav,
                        ["Yêu cầu báo giá", "/business?view=new"],
                      ]
                    : []),
                  ...ecosystem.filter(
                    ([, url]) => path !== "/business" || url !== "/business",
                  ),
                  ...(path === "/business" || menu
                    ? []
                    : [...availableNav(products), ["Danh mục", "/categories"]]),
                  ["Thông báo", "/messages?tab=notifications"],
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
                    <a key={n} href={u} aria-current={menu?.active===u ? "page" : undefined}>
                      {ui(n)}
                      <ChevronRight size={18} />
                    </a>
                  ),
                )}
              </div>
            ) : sheet === "access" ? (
              <div className="preferences">
                <fieldset>
                  <legend>{ui("Cỡ chữ")}</legend>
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
                  {ui("Tăng độ tương phản")}
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={motion}
                    onChange={(e) => setMotion(e.target.checked)}
                  />
                  {ui("Giảm chuyển động")}
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={spacing}
                    onChange={(e) => setSpacing(e.target.checked)}
                  />
                  {ui("Giãn chữ, giãn dòng và mở rộng thẻ sản phẩm")}
                </label>
                <button
                  className="cta outline"
                  onClick={() => {
                    resize(accessibilityDefaults.fontScale);
                    setContrast(false);
                    setMotion(false);
                    setSpacing(false);
                  }}
                >
                  {ui("Đặt lại mặc định")}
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
                  {ui("Hoàn tất")}
                </button>
              </div>
            ) : sheet === "share" ? (
              <input
                aria-label={ui("Liên kết")}
                readOnly
                onFocus={(e) => e.target.select()}
                value={location.href}
              />
            ) : (
              <>
                <p>
                  {ui("Nhãn theo người bán và nhãn theo SKU có phạm vi riêng. NKT là người khuyết tật.")}
                </p>
                <Badge />
                <p>
                  {ui("Danh tính và quyền bán của gian hàng đã được kiểm tra. Nhãn này không đảm bảo chất lượng sản phẩm.")}
                </p>
                <Badge made />
                <p>
                  {ui("Người khuyết tật tham gia sản xuất mặt hàng cụ thể. Nhãn không áp dụng cho mọi sản phẩm của gian hàng.")}
                </p>
                <a className="ds-link" href="/trust">
                  {ui("Trung tâm xác minh")}
                </a>
              </>
            )}
          </Sheet>
        )}
        <div role="status" className={"toast " + (status ? "show" : "")}>
          {status && (
            <>
              {status}
              {status.includes("giỏ hàng") && <a href="/cart">{ui("Xem giỏ")}</a>}
              <button aria-label={ui("Đóng thông báo")} onClick={() => notify("")}>
                <X size={18} />
              </button>
            </>
          )}
        </div>
      </div>
    </Market.Provider>
  );
}
