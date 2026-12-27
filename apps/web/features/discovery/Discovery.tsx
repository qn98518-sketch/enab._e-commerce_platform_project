"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useManagedContent } from "@/features/cms/useManagedContent";
import type { PublicCms } from "@enab/shared/cms";
import PublicBuyerReviews from "@/features/account/PublicBuyerReviews";
import { useState, useEffect, useRef, useId } from "react";
import {
  ArrowRight,
  ChevronsLeft,
  ChevronsRight,
  Users,
  Package,
  ShoppingBag,
  Store,
  BookOpen,
  MessagesSquare,
  ChevronRight,
} from "lucide-react";
import {
  type Product,
  normalize,
  read,
  save,
  remote,
  money,
} from "@/features/catalog/model";
import { publicCollections } from "./collections";
import { hasValidClaim } from "@/features/catalog/shops";
import records from "@/features/discovery/data/storyRecords.json";
import {
  belongsToCategory,
  categoryHref,
  categoryNodes,
  categoryTree,
  type CategoryNode,
} from "@/features/catalog/categories";
import specs from "@/features/catalog/data/specs.json";
import { needHref, type shoppingNeeds } from "./shoppingNeeds";
import "./discovery.css";
import EmptyState from "@/features/marketplace/EmptyState";
import {
  InclusionValues,
  type InclusionValueKind,
} from "@/features/verification/InclusionPresentation";
import {
  vouchers as voucherOffers,
  isVoucherExpired,
  expiredVoucherReason,
} from "@/features/checkout/vouchers";

export const spec = (p: Product): Record<string, string | number> =>
  remote
    ? {}
    : (specs as Record<string, Record<string, string | number>>)[p.id] || {};
export function CollectionGrid({
  items,
}: {
  items: ReturnType<typeof publicCollections>;
}) {
  const ui = useTranslation();
  if (!items.length)
    return (
      <EmptyState
        icon={Package}
        title={ui("Chưa có bộ sưu tập được công bố")}
        description={ui("Trong lúc này, bạn có thể tìm sản phẩm theo danh mục hoặc khám phá các gian hàng trên enab.")}
        actions={[
          { label: "Khám phá danh mục", href: "/categories" },
          { label: "Xem gian hàng", href: "/stores" },
        ]}
      />
    );
  return (
    <div className="ds-collections">
      {items.map(({ id, title, image }) => (
        <a key={id} href={"/collections/detail?id=" + id}>
          <img loading="lazy" src={image} alt="" />
          <strong>
            {ui(title)}
            <ChevronRight size={18} />
          </strong>
        </a>
      ))}
    </div>
  );
}
const publishedStories = Object.entries(records)
  .filter(([, story]) => story.status === "published")
  .map(([key, story]) => ({ ...story, key }));

export function publishedStory(id: string) {
  return publishedStories.find((story) => story.key === id);
}

export const hasPublishedStories = publishedStories.length > 0;
export function usePublishedStories() {
  const feed = useManagedContent("story");
  const managed = feed.managedKinds.includes("story");
  const items =
    remote && (feed.loading || feed.error)
      ? []
      : managed
        ? feed.items.map((entry) => ({
            key: entry.slug,
            title: entry.title,
            image: entry.data.image,
            imageAlt: entry.data.alt,
            intro: entry.data.summary,
            paragraphs: [entry.body],
            managed: entry,
          }))
        : publishedStories.map((entry) => ({
            ...entry,
            managed: undefined as PublicCms | undefined,
          }));
  return { items, loading: feed.loading, error: feed.error };
}
export function StoryGrid({ q = "" }: { q?: string }) {
  const feed = usePublishedStories();
  return <StoryResults q={q} feed={feed} />;
}
export function StoryResults({
  feed,
  q = "",
  home = false,
}: {
  q?: string;
  home?: boolean;
  feed: ReturnType<typeof usePublishedStories>;
}) {
  const ui = useTranslation();
  const matches = !q ? feed.items : feed.items.filter((s) =>
    normalize([s.title, s.intro, ...s.paragraphs].flatMap(x=>[x,ui(x)]).join(" ")).includes(
      normalize(q),
    ),
  );
  const results = home ? matches.slice(0, 3) : matches;
  if (feed.loading) return <p role="status">Đang tải câu chuyện…</p>;
  if (feed.error)
    return <p role="alert">Chưa tải được câu chuyện. Vui lòng thử lại sau.</p>;
  return results.length ? (
    <div className="stories">
      {results.map((s) => (
        <a key={s.key} href={"/stories/detail?id=" + encodeURIComponent(s.key)}>
          {s.image && (
            <img
              src={s.image}
              alt={ui(s.imageAlt)}
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          )}
          <strong>
            {ui(s.title)}
            <ArrowRight size={20} />
          </strong>
        </a>
      ))}
    </div>
  ) : (
    <EmptyState
      icon={BookOpen}
      title={
        q
          ? ui("Chưa tìm thấy câu chuyện phù hợp")
          : ui("Chưa có câu chuyện được công bố")
      }
      description={
        q
          ? "Thử một từ khóa khác hoặc xem tất cả câu chuyện trên enab."
          : "Bạn có thể khám phá sản phẩm và các gian hàng trong lúc này."
      }
      actions={[
        {
          label:
            q && feed.items.length
              ? "Xem tất cả câu chuyện"
              : "Khám phá sản phẩm",
          href: q && feed.items.length ? "/stories" : "/products",
        },
      ]}
    />
  );
}
export function StoryDetail({
  id,
  related,
}: {
  id: string;
  related: (ids: number[]) => React.ReactNode;
}) {
  const ui = useTranslation();
  const feed = usePublishedStories();
  const found = feed.items.find((story) => story.key === id);
  if (feed.loading) return <p role="status">Đang tải câu chuyện…</p>;
  if (feed.error)
    return <p role="alert">Chưa tải được câu chuyện. Vui lòng thử lại sau.</p>;
  if (!found)
    return (
      <>
        <h1>{ui("Câu chuyện không có sẵn")}</h1>
        <a className="ds-link" href="/stories">
          {ui("Xem tất cả câu chuyện")}
        </a>
      </>
    );
  if (found.managed) {
    const s = found.managed;
    return (
      <article className="ds-article">
        <a className="ds-link" href="/stories">
          {ui("Câu chuyện làm nghề")}
        </a>
        <h1>{ui(s.title)}</h1>
        {s.data.image && (
          <figure>
            <img
              src={s.data.image}
              alt={s.data.alt}
              referrerPolicy="no-referrer"
            />
            <figcaption>{s.data.imageCredit}</figcaption>
          </figure>
        )}
        <p>
          <strong>{s.data.summary}</strong>
        </p>
        {s.body
          .split(/\n\s*\n/)
          .filter(Boolean)
          .map((text, i) => (
            <p key={i} style={{ whiteSpace: "pre-line" }}>
              {text}
            </p>
          ))}
        {s.data.sourceLabel && (
          <p>
            Nguồn:{" "}
            {s.data.sourceUrl ? (
              <a
                className="ds-link"
                href={s.data.sourceUrl}
                rel="noopener noreferrer"
              >
                {s.data.sourceLabel}
              </a>
            ) : (
              s.data.sourceLabel
            )}
          </p>
        )}
      </article>
    );
  }
  const s = publishedStory(id)!;
  return (
    <>
      <article className="ds-article">
        <a className="ds-link" href="/stories">
          {ui("Câu chuyện làm nghề")}
        </a>
        <h1>{ui(s.title)}</h1>
        <p>
          {ui(s.person)} · {ui(s.location)}
        </p>
        <img src={s.image} alt={ui(s.imageAlt)} />
        <p>
          <strong>{ui(s.intro)}</strong>
        </p>
        {s.paragraphs.map((t) => (
          <p key={t}>{ui(t)}</p>
        ))}
        <h2>{ui("Nguồn bài viết")}</h2>
        {s.sources.map((r) => (
          <p key={r.url}>
            <a className="ds-link" href={r.url}>
              {r.name} · {r.date} · {ui(r.title)}
            </a>
          </p>
        ))}
        <small>
          {ui("Hình ảnh minh họa. Câu chuyện không xác nhận nhân vật đang bán hàng trên enab.")}
        </small>
      </article>
      {!remote && s.ids.length > 0 && related(s.ids)}
    </>
  );
}
const metrics = [
  [Users, "Cơ hội kinh doanh", "Người bán có hoạt động kinh doanh thực tế."],
  [
    Package,
    "Sản phẩm được bán",
    "Giao dịch hoàn tất, phân biệt nhóm NKT sản xuất.",
  ],
  [
    ShoppingBag,
    "Thu nhập người bán",
    "Theo dõi giá trị kinh tế, không đồng nhất doanh thu với thu nhập.",
  ],
] as const;
export function HomeClose() {
  const ui = useTranslation();
  return (
    <>
      <div className="ds-pair">
        <section className="ds-impact" id="impact">
          <div>
            <span className="ds-kicker">{ui("Giá trị xã hội")}</span>
            <h2>{ui("Cùng mở thêm cơ hội.")}</h2>
            <p>
              {ui("enab. hướng đến giao dịch thực chất, quyền tự chủ và thu nhập bền vững cho người bán khuyết tật.")}
            </p>
            <a href="/impact" className="cta">
              {ui("Tìm hiểu cách xác minh")}
            </a>
          </div>
          <div>
            <div className="ds-metrics">
              {metrics.map(([Icon, title, body]) => (
                <article key={title}>
                  <Icon size={26} />
                  <h3>{ui(title)}</h3>
                  <p>{ui(body)}</p>
                </article>
              ))}
            </div>
            <small>
              {ui("Chỉ số định hướng · Chưa có dữ liệu tác động đã kiểm chứng để công bố.")}
            </small>
          </div>
        </section>
        <section className="ds-business" id="business">
          <div>
            <span className="ds-kicker">enab. Business</span>
            <h2>
              {ui("Mua hàng doanh nghiệp")}
              <br /> {ui("với thông tin rõ ràng.")}
            </h2>
            <p>
              {ui("Khám phá danh mục, gửi yêu cầu báo giá theo số lượng và thời gian giao hàng mong muốn. Năng lực cung ứng do người bán xác nhận.")}
            </p>
            <div className="ds-row">
              <a className="cta" href="/business?view=catalog">
                Xem catalogue
              </a>
              <a className="cta outline" href="/business?view=new">
                {ui("Yêu cầu báo giá")}
              </a>
            </div>
          </div>
          <div className="ds-art">
            <img loading="lazy" src="/business/promo-gift.jpeg" alt={ui("Hộp quà minh họa")} />
            <img
              loading="lazy" src="/business/promo-notebook.jpeg"
              alt={ui("Bộ sổ tay và bút minh họa")}
            />
          </div>
        </section>
      </div>
      <section className="ds-ecosystem" aria-labelledby="home-ecosystem-title">
        <span className="ds-kicker">Learn. Connect. Earn.</span>
        <h2 id="home-ecosystem-title">{ui("Một hệ sinh thái. Nhiều cơ hội.")}</h2>
        <div className="ds-ecosystem-cards">
          {(
            [
              [
                "marketplace",
                Store,
                "Marketplace",
                "Tìm sản phẩm và gian hàng",
                "/products",
              ],
              [
                "academy",
                BookOpen,
                "Academy",
                "Học kỹ năng bán hàng",
                "/academy",
              ],
              [
                "community",
                MessagesSquare,
                "Community",
                "Kết nối với người bán và cố vấn",
                "/community",
              ],
            ] as const
          ).map(([variant, Icon, name, desc, url]) => (
            <a key={url} href={url} data-ecosystem={variant}>
              <span className="ds-ecosystem-icon">
                <Icon size={28} aria-hidden="true" />
              </span>
              <span className="ds-ecosystem-title">
                <strong>{ui(name)}</strong>
                <ArrowRight size={24} aria-hidden="true" />
              </span>
              <span className="ds-ecosystem-description">{ui(desc)}</span>
            </a>
          ))}
        </div>
        <div className="ds-ecosystem-actions">
          <a className="cta amber ds-ecosystem-sell" href="/sell">
            {ui("Đăng ký bán hàng")} <ArrowRight size={24} aria-hidden="true" />
          </a>
        </div>
      </section>
    </>
  );
}
export function Entrances({ hasMadeProducts }: { hasMadeProducts: boolean }) {
  const ui = useTranslation();
  return (
    <nav className="ds-links ds-home-entrances" aria-label={ui("Khám phá enab.")}>
      {(
        [
          [
            Package,
            "Mua sản phẩm NKT sản xuất",
            "/products?made=1",
            "Do người khuyết tật tham gia sản xuất",
          ],
          [
            BookOpen,
            "Câu chuyện phía sau sản phẩm",
            "/stories",
            "Hiểu thêm về những người lao động và kinh doanh",
          ],
          [
            Store,
            "Mua hàng doanh nghiệp",
            "/business",
            "Khám phá giải pháp mua hàng cho doanh nghiệp",
          ],
          [
            Users,
            "Gặp gỡ người bán",
            "/stores",
            "Khám phá các gian hàng hòa nhập",
          ],
        ] as const
      )
        .filter(([, , url]) => {
          if (url === "/products?made=1") return hasMadeProducts;
          if (url === "/stories") return hasPublishedStories;
          return true;
        })
        .map(([Icon, name, url, description]) => (
          <a href={url} key={url}>
            <div className="ds-entrance-icon">
              <Icon aria-hidden="true" />
            </div>
            <div className="ds-entrance-copy">
              <strong>{ui(name)}</strong>
              <span>{ui(description)}</span>
            </div>
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        ))}
    </nav>
  );
}
export function InclusiveLinks({ products }: { products?: Product[] }) {
  const kinds: InclusionValueKind[] = (
    ["made", "owned", "benefit"] as const
  ).filter(
    (kind) =>
      !products ||
      products.some((p) => (kind === "made" ? p.made : hasValidClaim(p, kind))),
  );
  return <InclusionValues kinds={kinds} />;
}
export function Journey() {
  const ui = useTranslation();
  const story = publishedStory("business");
  if (!story) return null;
  return (
    <section className="ds-journey">
      <img loading="lazy" alt={ui(story.imageAlt)} src={story.image} />
      <div>
        <span className="ds-kicker">{ui("Kinh doanh trực tuyến · Thanh Niên")}</span>
        <h2>{ui(story.title)}.</h2>
        <p>{ui(story.intro)}</p>
        <a className="ds-link" href="/stories/detail?id=business">
          {ui("Khám phá hành trình")} <ArrowRight size={18} />
        </a>
      </div>
    </section>
  );
}
export function Offer({ details = false }: { details?: boolean }) {
  const ui = useTranslation();
  const [saved, setSaved] = useState<string[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => setSaved(read("vouchers", [])), []);

  return (details ? voucherOffers : voucherOffers.slice(0, 1)).map((offer) => {
    const expired = isVoucherExpired(offer);
    const discount = `${ui("Giảm")} ${offer.rate}% ${ui("đến")} ${money(offer.cap)}`;
    return (
      <section
        className="ds-offer"
        key={offer.code}
        aria-labelledby={`voucher-${offer.code}`}
      >
        <div>
          <span className="ds-kicker">{ui("Ưu đãi trải nghiệm ·")} {offer.code}</span>
          <h2 id={`voucher-${offer.code}`}>{discount}</h2>
          {expired && (
            <p>
              <strong>{expiredVoucherReason}</strong>
            </p>
          )}
          {details && (
            <dl className="ds-voucher-terms">
              <dt>{ui("Hạn sử dụng")}</dt>
              <dd>{ui("Hết ngày")} {offer.expiresOn} {ui("(giờ Việt Nam)")}</dd>
              <dt>{ui("Đơn tối thiểu")}</dt>
              <dd>{ui("Không yêu cầu")}</dd>
              <dt>{ui("Trần giảm")}</dt>
              <dd>{money(offer.cap)} {ui("trên tiền hàng trước phí giao hàng")}</dd>
              <dt>{ui("Đối tượng")}</dt>
              <dd>{ui("Mọi người mua đặt đơn trải nghiệm")}</dd>
              <dt>{ui("Kết hợp")}</dt>
              <dd>{ui("Mỗi đơn dùng một mã. Không cộng dồn với mã khác.")}</dd>
            </dl>
          )}
        </div>
        {!details ? (
          <a className="cta outline" href="/offers">
            {ui("Xem điều kiện")}
          </a>
        ) : (
          !expired && (
            <div className="ds-row">
              {saved.includes(offer.code) ? (
                <a className="cta outline" href="/account?view=vouchers">
                  {ui("Voucher của tôi")}
                </a>
              ) : (
                <button
                  className="cta outline"
                  onClick={() => {
                    try {
                      const codes = [
                        ...new Set([
                          ...read<string[]>("vouchers", []),
                          offer.code,
                        ]),
                      ];
                      save("vouchers", codes);
                      setSaved(codes);
                      setError(false);
                    } catch {
                      setError(true);
                    }
                  }}
                >
                  {ui("Lưu mã")} {offer.code}
                </button>
              )}
              <a href="/cart" className="cta">
                {ui("Đến giỏ hàng")}
              </a>
              {error && <p role="alert">{ui("Không lưu được mã trên thiết bị.")}</p>}
            </div>
          )
        )}
      </section>
    );
  });
}
export function Directory({
  products,
  params,
  replace,
}: {
  products: Product[];
  params: URLSearchParams;
  replace: (s: string) => void;
}) {
  const ui = useTranslation();
  const q = params.get("q") || "";
  const selected =
    categoryTree.find(([id]) => id === (params.get("selected") || "C04")) ||
    categoryTree[0];
  if (!selected) {
    return (
      <>
        <h1>{ui("Tất cả danh mục")}</h1>
        <EmptyState
          icon={Package}
          title={ui("Chưa có danh mục để hiển thị")}
          description={ui("Bạn có thể xem tất cả sản phẩm hoặc ghé thăm các gian hàng trên enab.")}
          actions={[
            { label: "Xem tất cả sản phẩm", href: "/products" },
            { label: "Xem gian hàng", href: "/stores" },
          ]}
        />
      </>
    );
  }
  const matches = categoryNodes.filter((n) =>
    normalize(n[1]+" "+ui(n[1])).includes(normalize(q)),
  );
  function item(n: CategoryNode) {
    return (
      <a key={n[0]} href={categoryHref(n[0])}>
        {ui(n[1])} <ChevronRight size={16} />
      </a>
    );
  }
  return (
    <>
      <h1>{ui("Tất cả danh mục")}</h1>
      <input
        className="ds-input"
        aria-label={ui("Tìm danh mục")}
        type="search"
        placeholder={ui("Tìm danh mục, ví dụ tai nghe")}
        value={q}
        onChange={(e) =>
          replace(
            "/categories?" +
              new URLSearchParams({ selected: selected[0], q: e.target.value }),
          )
        }
      />
      {q.trim() ? (
        <>
          <p role="status">{matches.length} {ui("danh mục phù hợp")}</p>
          {matches.length ? (
            <div className="ds-branches">{matches.map(item)}</div>
          ) : (
            <EmptyState
              icon={Package}
              title={ui("Chưa tìm thấy danh mục phù hợp")}
              description={ui("Hãy thử tên danh mục khác hoặc quay lại danh sách để tiếp tục khám phá.")}
              actions={[{ label: "Xem tất cả danh mục", href: "/categories" }]}
            />
          )}
        </>
      ) : (
        <div className="ds-directory">
          <nav aria-label={ui("Ngành hàng")}>
            {categoryTree.map(([id, name]) => (
              <button
                key={id}
                aria-pressed={id === selected[0]}
                onClick={() => replace("/categories?selected=" + id)}
              >
                {ui(name)}
                <ChevronRight size={16} />
              </button>
            ))}
          </nav>
          <section>
            <h2>{item(selected)}</h2>
            <p>
              {products.filter((p) => belongsToCategory(p, selected[0])).length}{" "}
              {ui("sản phẩm trong ngành hàng")}
            </p>
            <div className="ds-branches">
              {selected[2].map((n) => (
                <section key={n[0]}>
                  <h3>{item(n)}</h3>
                  {n[2].map(item)}
                </section>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
export function ShopReviews({ items }: { items: Product[] }) {
  return remote ? (
    <PublicBuyerReviews
      skus={items.flatMap((p) => (p.skuId ? [p.skuId] : []))}
    />
  ) : (
    <PrototypeShopReviews items={items} />
  );
}
function PrototypeShopReviews({ items }: { items: Product[] }) {
  const ui = useTranslation();
  const [reviews, setReviews] = useState<
    { productId: string; rating: number; text: string; name: string }[]
  >([]);
  useEffect(() => setReviews(read("reviews", [])), []);
  const list = reviews.filter((r) => items.some((p) => p.id === r.productId));
  return (
    <section className="surface ds-review">
      <h2>{ui("Đánh giá của người mua")}</h2>
      {list.length ? (
        list.map((r, i) => (
          <article key={i}>
            <strong>
              {r.name} · {r.rating}/5
            </strong>
            <p>{r.text}</p>
          </article>
        ))
      ) : (
        <p>{ui("Chưa có đánh giá từ đơn hàng trên thiết bị này.")}</p>
      )}
    </section>
  );
}

export function NeedsRail({ items }: { items: typeof shoppingNeeds }) {
  const ui = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const controls = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const [edges, setEdges] = useState([true, true]);
  useEffect(() => {
    const row = ref.current!;
    const sync = () => {
      const start = row.scrollLeft <= 1;
      const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
      setEdges((previous) =>
        previous[0] === start && previous[1] === end ? previous : [start, end],
      );
      // Keep keyboard focus on a visible card when its arrow disappears.
      const active = document.activeElement;
      if (start && active === controls.current[0])
        (row.firstElementChild as HTMLElement | null)?.focus({
          preventScroll: true,
        });
      else if (end && active === controls.current[1])
        (row.lastElementChild as HTMLElement | null)?.focus({
          preventScroll: true,
        });
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(row);
    Array.from(row.children).forEach((card) => observer.observe(card));
    row.addEventListener("scroll", sync, { passive: true });
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", sync);
    };
  }, [items]);
  return (
    <section className="ds-need" aria-labelledby={id + "-title"}>
      <h2 id={id + "-title"}>{ui("Khám phá theo nhu cầu")}</h2>
      <div className="ds-need-track">
        {[ChevronsLeft, ChevronsRight].map((Icon, i) => (
          <button
            key={i}
            ref={(button) => {
              controls.current[i] = button;
            }}
            className={
              "ds-need-arrow " + (i ? "ds-need-next" : "ds-need-previous")
            }
            hidden={edges[i]}
            disabled={edges[i]}
            aria-label={i ? ui("Nhu cầu tiếp theo") : ui("Nhu cầu trước")}
            aria-controls={id + "-cards"}
            onClick={() => {
              const row = ref.current!;
              const card = row.firstElementChild;
              if (card)
                row.scrollBy({
                  left:
                    (i ? 1 : -1) *
                    (card.getBoundingClientRect().width +
                      (parseFloat(getComputedStyle(row).columnGap) || 0)),
                });
            }}
          >
            <Icon size={28} aria-hidden="true" />
          </button>
        ))}
        <div className="ds-scroll" ref={ref} id={id + "-cards"}>
          {items.map(({ id, label, image }) => (
            <a key={id} href={needHref("/products", id)}>
              <img src={"/" + image + ".jpg"} alt="" loading="lazy" />
              <strong>{ui(label)}</strong>
              <span>
                {ui("Xem sản phẩm")} <ArrowRight size={16} aria-hidden="true" />
              </span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
