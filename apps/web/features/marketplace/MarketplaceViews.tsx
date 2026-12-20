"use client";
import { useState, useEffect } from "react";
import {
  ArrowRight,
  Heart,
  MessageCircle,
  ShoppingCart,
  Store,
  Search,
  SlidersHorizontal,
  Share2,
  Minus,
  Plus,
  Truck,
  RotateCcw,
} from "lucide-react";
import {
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
import {
  byPublication,
  bySales,
  salesPeriod,
} from "@/features/catalog/ranking";
import { resolveShop, storeUrl } from "@/features/catalog/shops";
import {
  availableNeeds,
  matchesNeed,
  needHref,
  shoppingNeeds,
} from "@/features/discovery/shoppingNeeds";
import { workspaceRequest } from "@/features/workspace/api";
import { currentAccount } from "@/lib/auth/session";
import { remote } from "@/features/catalog/model";
import { PublishedShopDetails } from "@/features/workspace/PublicHelp";
import { UnavailableFavorites } from "@/features/workspace/BuyerLibrary";
import EmptyState from "./EmptyState";
import OffersPage from "@/features/discovery/OffersPage";
import {
  CollectionGrid,
  StoryGrid,
  StoryDetail,
  Directory,
  ShopReviews,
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
import {
  VerifiedShop,
  ShopVerifications,
  MadeSampleProducts,
} from "@/features/verification/PublicVerification";
import {
  type Go,
  useMarket,
  activeCats,
  category,
  shops,
  shopName,
  Badge,
  Like,
  Cards,
  Heading,
  Stores,
  Empty,
  Crumb,
  Sheet,
} from "./MarketplacePrimitives";

export function Listing({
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
  const min = params.get("min") || "",
    minPrice = min && Number(min) >= 0 ? Number(min) : 0;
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
  const matchingBase = scope.filter(
    (p) =>
      (path !== "/saved" || fav.includes(p.id)) &&
      (!cat || p.category === cat) &&
      p.price >= minPrice &&
      p.price <= limit &&
      facets.every(([k]) => !params.get(k) || spec(p)[k] === params.get(k)) &&
      (!params.get("verified") || p.verified) &&
      (!params.get("rating") || p.rating >= Number(params.get("rating"))) &&
      (!params.has("stock") || p.stock > 0),
  );
  const matching = matchingBase.filter((p) => !made || p.made);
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
      {path === "/saved" && currentAccount() && <UnavailableFavorites />}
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
          <EmptyState
            icon={Heart}
            title="Chưa có sản phẩm yêu thích"
            description="Chạm vào biểu tượng trái tim trên sản phẩm bạn quan tâm để lưu lại và xem sau."
            actions={[{ label: "Khám phá sản phẩm", href: "/products" }]}
          />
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
              <span role="status">
                {all.length} {made ? "sản phẩm đã xác minh" : "sản phẩm"}
              </span>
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
              <MadeSampleProducts
                products={
                  made
                    ? selectedNeed
                      ? matchingBase.filter((p) => matchesNeed(p, selectedNeed))
                      : matchingBase
                    : []
                }
                fallback={
                  <EmptyState
                    icon={Search}
                    title={
                      made
                        ? "Chưa có sản phẩm phù hợp với nhãn này"
                        : q || params.size
                          ? "Chưa tìm thấy sản phẩm phù hợp"
                          : "Chưa có sản phẩm được công bố"
                    }
                    description={
                      min && Number(min) > limit
                        ? "Giá tối thiểu phải nhỏ hơn hoặc bằng giá tối đa."
                        : made
                          ? "Hiện chưa có sản phẩm có nhãn NKT sản xuất đang được công khai. Bạn có thể xem những sản phẩm khác hoặc tìm hiểu ý nghĩa của nhãn."
                          : "Hãy thử từ khóa ngắn hơn, thay đổi bộ lọc hoặc khám phá các sản phẩm khác trên enab."
                    }
                    actions={
                      made
                        ? [
                            { label: "Xem tất cả sản phẩm", href: "/products" },
                            { label: "Tìm hiểu nhãn", href: "/trust?id=made" },
                          ]
                        : [
                            { label: "Xem tất cả sản phẩm", href: "/products" },
                            { label: "Khám phá danh mục", href: "/categories" },
                          ]
                    }
                  />
                }
              />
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
export function Detail({ p, loaded }: { p: Product; loaded: boolean }) {
  const { add, open, products, notify } = useMarket();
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
  const [n, set] = useState(1),
    [zoom, z] = useState(false);
  return (
    <div className="shell browse">
      <Crumb name={p.name} categoryId={productCategoryId(p)} />
      <div className="surface detail">
        <div className="photo">
          <button aria-label="Phóng to ảnh" onClick={() => z(true)}>
            <img fetchPriority="high" src={p.image} alt={p.alt || p.name} />
          </button>
          <Like p={p} />
        </div>
        <div className="choices">
          <h1>{p.name}</h1>
          <strong>{money(p.price)}</strong>
          {p.rating > 0 && (
            <p>
              {p.rating}/5 · {spec(p).reviews} đánh giá minh họa
            </p>
          )}
          {p.made && <Badge made p={p} />}
          <p>
            Mã sản phẩm · {p.id}　
            {p.shopStatus === "suspended"
              ? "Gian hàng đang tạm ngừng bán"
              : p.stock
                ? "Còn " + p.stock + " sản phẩm"
                : "Hết hàng"}
          </p>
          {p.family && (
            <div className="variants">
              <span>Màu sắc</span>
              {products
                .filter((x) => x.family === p.family && x.shopId === p.shopId)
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
              disabled={!loaded || n > p.stock}
              className="cta outline"
              onClick={() => add(p, n)}
            >
              <ShoppingCart size={18} />
              Thêm vào giỏ
            </button>
            <button
              disabled={!loaded || n > p.stock}
              className="cta"
              onClick={() => add(p, n, true)}
            >
              Mua ngay
            </button>
          </div>
          <div className="merchant">
            <a href={storeUrl(p.shopId!)}>
              <Store size={20} />
              {p.shop}
            </a>
            {p.verified && <Badge p={p} />}
            <a
              href={
                "/messages?shop=" +
                encodeURIComponent(p.shop) +
                "&shopId=" +
                encodeURIComponent(p.shopId!) +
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
      <div className="ds-rail">
        <a href="/policy?id=shipping">Vận chuyển</a>
        <a href="/policy?id=returns">Đổi trả và hoàn tiền</a>
        <a href="/trust">Thông tin xác minh</a>
      </div>
      <ShopReviews items={[p]} />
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
export function Shop({ shop, tab }: { shop: string; tab: string }) {
  const { products, open, go, notify } = useMarket();
  const [following, set] = useState<string[]>([]);
  useEffect(() => {
    if (remote) {
      if (currentAccount())
        void workspaceRequest<{ id: string }[]>("/preferences/follows")
          .then((rows) => set(rows.map((r) => r.id)))
          .catch(() => {});
    } else set(read("following", []));
  }, []);
  const items = products.filter((p) => p.shopId === shop);
  const profile = items[0];
  const followed = following.some(
    (value) => (remote ? value : resolveShop(products, value)) === shop,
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
          {items.some((x) => x.verified) && <Badge />}
        </div>
        <button
          aria-pressed={followed}
          className="cta outline"
          onClick={async () => {
            if (remote) {
              if (!currentAccount()) {
                go("/account?view=signin");
                return;
              }
              try {
                await workspaceRequest("/preferences/follows/" + shop, {
                  method: followed ? "DELETE" : "POST",
                });
                set((v) =>
                  followed ? v.filter((x) => x !== shop) : [...v, shop],
                );
              } catch (e) {
                notify(e instanceof Error ? e.message : "Chưa theo dõi được.");
              }
              return;
            }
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
          href={
            "/messages?" +
            new URLSearchParams({ shop: profile.shop, shopId: profile.shopId! })
          }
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
          <PublishedShopDetails id={shop} />
          <h3>Giao hàng và đổi trả</h3>
          <p>
            {profile.shopPolicy || "Gian hàng chưa cập nhật chính sách riêng."}
          </p>
          <p>
            {items.length} sản phẩm ·{" "}
            {Array.from(new Set(items.map((p) => p.category))).join(", ")}
          </p>
          <ShopVerifications shopId={shop} />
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
    <VerifiedShop shopId={shop} />
  );
}
export function DiscoveryPage({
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
              <EmptyState
                title="Danh mục này chưa có sản phẩm"
                description="Bạn có thể khám phá các danh mục khác hoặc xem tất cả sản phẩm đang có trên enab."
                actions={[
                  { label: "Xem tất cả sản phẩm", href: "/products" },
                  { label: "Khám phá danh mục", href: "/categories" },
                ]}
              />
            )
          )}
        </>
      ) : (
        <>
          <h1>{title}</h1>
          {path === "/offers" ? (
            <OffersPage
              code={params.get("code") || ""}
              select={(code) =>
                replace(
                  code ? "/offers?code=" + encodeURIComponent(code) : "/offers",
                )
              }
            />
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
          ) : (
            <Empty />
          )}
        </>
      )}
    </div>
  );
}
