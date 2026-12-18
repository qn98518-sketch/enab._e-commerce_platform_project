"use client";
import { useRef, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  MessageCircle,
  ShieldCheck,
  Store,
  Handshake,
  PackageCheck,
} from "lucide-react";
import { normalize, remote, type Product } from "@/features/catalog/model";
import {
  businessCategory,
  businessProducts,
  matchesNeed,
  needs,
  supplierId,
} from "./businessCatalog";
import BusinessGuide from "./BusinessGuide";
import Quotes from "@/features/business/quotes/Quotes";
import "./business.css";

type Props = {
  products: Product[];
  params: URLSearchParams;
  go: (url: string) => void;
};
const link = (view: string, extra: Record<string, string> = {}) =>
  "/business?" + new URLSearchParams({ view, ...extra });
const shopLink = (product: Product) =>
  link("supplier", { shopId: supplierId(product) });
const ask = (product: string) => link("new", { product });
const skills: Record<string, string> = {
  "nha-may": "Đan thủ công, phối màu và đóng gói quà theo bộ.",
  "moc-studio": "Phối bộ gốm sứ và chuẩn bị văn phòng phẩm theo danh sách.",
  "goc-song": "Đóng hộp trà bánh và phối bộ đồ dùng gia đình.",
  "binh-minh-store": "Phối bộ đồ dùng cho văn phòng và không gian lưu trú.",
  "ket-noi-store": "Chuẩn bị bộ quà chăm sóc cá nhân theo ngân sách.",
};
const unique = (items: string[]) => Array.from(new Set(items));
const pageSize = 12;

function supplierGroups(products: Product[]) {
  const groups = new Map<string, Product[]>();
  for (const product of products) {
    const id = supplierId(product);
    const items = groups.get(id);
    if (items) items.push(product);
    else groups.set(id, [product]);
  }
  return groups;
}

function hasVerifiedShop(items: Product[]) {
  return items.some(
    (product) => product.verified && product.shopStatus !== "suspended",
  );
}

function supplierDescription(items: Product[]) {
  const id = supplierId(items[0]);
  return (
    (!remote && Object.hasOwn(skills, id) && skills[id]) ||
    unique(items.map(businessCategory)).join(" · ")
  );
}
function Products({ items }: { items: Product[] }) {
  return (
    <div className="biz-grid">
      {items.map((p) => (
        <article className="biz-item pt-card" key={p.id}>
          <a
            className="biz-photo"
            href={link("product", { product: p.id })}
            aria-label={"Chi tiết " + p.name}
          >
            <img src={p.image} alt={p.alt || p.name} />
          </a>
          <div>
            <a className="biz-shop" href={shopLink(p)}>
              <Store size={16} />
              {p.shop}
            </a>
            <h3>
              <a href={link("product", { product: p.id })}>{p.name}</a>
            </h3>
            <p>Giá theo số lượng</p>
            <a
              className="pt-button pt-outline"
              aria-label={"Yêu cầu báo giá " + p.name}
              href={ask(p.id)}
            >
              Yêu cầu báo giá <ArrowRight size={17} />
            </a>
          </div>
        </article>
      ))}
    </div>
  );
}
function Suppliers({ groups }: { groups: Product[][] }) {
  return (
    <div className="biz-suppliers">
      {groups.map((items) => {
        const first = items[0];
        return (
          <article key={supplierId(first)} className="pt-card biz-company">
            <div className="biz-strip">
              {items.slice(0, 3).map((p) => (
                <img key={p.id} src={p.image} alt="" />
              ))}
            </div>
            <h3>
              <a className="biz-link" href={shopLink(first)}>
                {first.shop}
                <ChevronRight size={20} />
              </a>
            </h3>
            <p>{supplierDescription(items)}</p>
            {hasVerifiedShop(items) && (
              <span className="biz-proof">
                <ShieldCheck size={17} />
                Đã xác minh gian hàng
              </span>
            )}
            <p className="biz-capacity">Sản lượng và lịch giao cần xác nhận.</p>
            <div className="biz-supplier-actions">
              <a className="biz-link" href={shopLink(first)}>
                Hồ sơ năng lực
              </a>
              <a className="pt-button pt-outline" href={ask(first.id)}>
                Hỏi giá
              </a>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function DiscoveryResults({
  results,
  groups,
  clear,
}: {
  results: Product[];
  groups?: Product[][];
  clear: () => void;
}) {
  const [requestedPage, setPage] = useState(1);
  const count = groups?.length ?? results.length;
  const pages = Math.ceil(count / pageSize);
  const page = Math.min(requestedPage, Math.max(1, pages));
  const start = (page - 1) * pageSize;
  const end = Math.min(start + pageSize, count);
  const label = groups ? "nhà cung cấp" : "sản phẩm";
  const resultsStart = useRef<HTMLParagraphElement>(null);
  const firstButton = Math.max(1, Math.min(page - 2, pages - 4));

  function showPage(next: number) {
    if (next === page) return;
    setPage(next);
    resultsStart.current?.focus();
  }

  return (
    <>
      <p role="status" tabIndex={-1} ref={resultsStart} className="biz-count">
        <strong>
          {count} {label}
        </strong>
        {!groups && <span>Giá và số lượng tối thiểu cần xác nhận</span>}
      </p>
      {!count ? (
        <div className="pt-card pt-panel">
          <h2>
            {groups
              ? "Không tìm thấy nhà cung cấp phù hợp"
              : "Không tìm thấy sản phẩm phù hợp"}
          </h2>
          <p>Thử từ khóa khác hoặc thay đổi bộ lọc.</p>
          <button
            type="button"
            className="pt-button pt-primary"
            onClick={clear}
          >
            Xóa bộ lọc
          </button>
        </div>
      ) : groups ? (
        <Suppliers groups={groups.slice(start, end)} />
      ) : (
        <Products items={results.slice(start, end)} />
      )}
      {pages > 1 && (
        <nav aria-label="Phân trang" className="biz-pagination">
          <p role="status">
            Hiển thị {start + 1}–{end} trên {count} {label}
          </p>
          <div className="biz-pages">
            {page > 1 && (
              <button
                type="button"
                aria-label="Trang trước"
                onClick={() => showPage(page - 1)}
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
            )}
            {Array.from(
              { length: Math.min(5, pages) },
              (_, i) => firstButton + i,
            ).map((number) => (
              <button
                key={number}
                type="button"
                aria-label={"Trang " + number}
                aria-current={number === page ? "page" : undefined}
                onClick={() => showPage(number)}
              >
                {number}
              </button>
            ))}
            {page < pages && (
              <button
                type="button"
                aria-label="Trang sau"
                onClick={() => showPage(page + 1)}
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        </nav>
      )}
    </>
  );
}

function Discovery({
  go,
  products,
  suppliers,
  params,
}: {
  go: Props["go"];
  params: URLSearchParams;
  products: Product[];
  suppliers: boolean;
}) {
  const q = normalize(params.get("q")?.trim() || "");
  const initialNeed = params.get("need");
  const [need, setNeed] = useState(
    needs.some((item) => item.key === initialNeed) ? initialNeed! : "",
  );
  const [category, setCategory] = useState(params.get("category") || "");
  const [verified, setVerified] = useState(false);
  const groups = supplierGroups(products);
  const verifiedShops = new Set(
    [...groups].filter(([, items]) => hasVerifiedShop(items)).map(([id]) => id),
  );
  const categories = unique(products.map(businessCategory)).sort((a, b) =>
    a.localeCompare(b, "vi"),
  );
  const results = products.filter((product) => {
    const industry = businessCategory(product);
    return (
      matchesNeed(product, need) &&
      (!category || category === industry) &&
      (!verified || verifiedShops.has(supplierId(product))) &&
      normalize([product.name, product.shop, industry].join(" ")).includes(q)
    );
  });
  const supplierResults = suppliers
    ? unique(results.map(supplierId)).map((id) => groups.get(id)!)
    : undefined;

  function clear() {
    setNeed("");
    setCategory("");
    setVerified(false);
    if (params.size > 1) go(link(suppliers ? "suppliers" : "catalog"));
  }

  return (
    <section className="biz-section biz-discovery">
      <h1>{suppliers ? "Nhà cung cấp" : "Sản phẩm cho doanh nghiệp"}</h1>
      {!suppliers && (
        <div className="biz-need-field">
          <h2>Nhu cầu mua hàng</h2>
          <NeedPicker need={need} choose={setNeed} />
        </div>
      )}
      <div className="biz-filters">
        <label className="biz-industry">
          <span>Ngành hàng sản phẩm</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">Tất cả ngành hàng</option>
            {categories.map((industry) => (
              <option key={industry}>{industry}</option>
            ))}
          </select>
        </label>
        <label className="biz-verification">
          <input
            type="checkbox"
            checked={verified}
            onChange={(e) => setVerified(e.target.checked)}
          />
          Gian hàng đã xác minh
        </label>
      </div>
      <DiscoveryResults
        key={JSON.stringify([need, category, verified, q])}
        results={results}
        groups={supplierResults}
        clear={clear}
      />
    </section>
  );
}
function Profile({ items, name }: { items: Product[]; name: string }) {
  const verified = hasVerifiedShop(items);
  return (
    <section className="biz-section">
      <a className="biz-link" href={link("suppliers")}>
        Nhà cung cấp <ChevronRight size={16} />
      </a>
      {!items.length ? (
        <h1>Không tìm thấy nhà cung cấp</h1>
      ) : (
        <>
          <div className="biz-profile pt-card pt-panel">
            <div>
              <h1>{name}</h1>
              {verified && (
                <span className="biz-proof">
                  <ShieldCheck size={18} />
                  Đã xác minh gian hàng
                </span>
              )}
              <p>{supplierDescription(items)}</p>
              <div className="biz-actions">
                <a className="pt-button pt-primary" href={ask(items[0].id)}>
                  Yêu cầu báo giá
                </a>
                <a
                  className="pt-button pt-outline"
                  href={
                    "/messages?" +
                    new URLSearchParams({
                      shop: name,
                      shopId: supplierId(items[0]),
                      product: items[0].id,
                      source: "business",
                    })
                  }
                >
                  <MessageCircle size={18} />
                  Nhắn tin
                </a>
              </div>
            </div>
            <div>
              <h2>Khả năng cung ứng</h2>
              <p>{unique(items.map(businessCategory)).join(" · ")}</p>
              <p>
                Vui lòng xác nhận sản lượng, mẫu thử, hóa đơn và lịch giao với
                nhà cung cấp.
              </p>
              <details>
                <summary>Phạm vi xác minh</summary>
                <p>
                  {verified
                    ? "Danh tính và quyền bán của gian hàng đã được kiểm tra trong bản mẫu. Việc xác minh không bảo đảm chất lượng, năng lực hay thời hạn giao hàng."
                    : "Chưa có thông tin xác minh công khai."}
                </p>
              </details>
            </div>
          </div>
          <div className="biz-top">
            <h2>Sản phẩm của {name}</h2>
          </div>
          <p className="biz-count">
            Chọn sản phẩm để hỏi giá theo số lượng, quy cách và lịch giao.
          </p>
          <Products items={items} />
        </>
      )}
    </section>
  );
}
function BusinessHome({ products }: { products: Product[] }) {
  const [need, setNeed] = useState("");
  const matches = products.filter((p) => matchesNeed(p, need));
  const showcase =
    !remote && !need
      ? [
          "biz-bags",
          "biz-supplies",
          "biz-basket",
          "biz-gifts",
          "biz-paper",
        ].flatMap((id) => matches.filter((item) => item.id === id))
      : matches.slice(0, 5);
  const featuredSuppliers = [...supplierGroups(products).values()].slice(0, 3);
  return (
    <>
      <section className="biz-hero">
        <div className="biz-intro">
          <h1>
            Mỗi đơn hàng.
            <br />
            <span>Thêm một cơ hội.</span>
          </h1>
          <p>
            Tìm nguồn hàng từ những xưởng có người khuyết tật tham gia sản xuất.
            Trao đổi trực tiếp về mẫu mã, số lượng và lịch giao.
          </p>
          <div className="biz-actions">
            <a href="#biz-needs" className="pt-button">
              Khám phá nguồn cung <ArrowRight size={19} />
            </a>
            <a href={link("new")} className="biz-link">
              Gửi yêu cầu báo giá <ArrowRight size={17} />
            </a>
          </div>
        </div>
        <div className="biz-mosaic">
          <img
            src="/business/tailor.webp"
            alt="Người thợ sử dụng xe lăn đang may túi tại xưởng"
          />
          <img src="/business/sewing.webp" alt="Đường may trên túi vải" />
          <img src="/business/impact.webp" alt="Nhóm thợ đan giỏ tại xưởng" />
          <small>Ảnh minh họa</small>
        </div>
      </section>
      <div className="biz-rail">
        <a className="biz-teaser" href="/community?story=may">
          <img src="/business/weave.webp" alt="" />
          <div>
            <small>Câu chuyện làm nghề</small>
            <h2>Từ sợi mây đến chiếc giỏ</h2>
            <span>
              Đọc câu chuyện <ArrowRight size={16} />
            </span>
          </div>
        </a>
        <div className="biz-principles">
          <a href={link("suppliers")}>
            <ShieldCheck />
            <span>Nguồn cung minh bạch</span>
          </a>
          <a href="#biz-solutions">
            <PackageCheck />
            <span>Đặt hàng theo nhu cầu</span>
          </a>
          <a href="#biz-impact">
            <Handshake />
            <span>Mua sắm hòa nhập</span>
          </a>
        </div>
      </div>
      <section id="biz-needs" className="business-block">
        <div className="biz-top">
          <h2>Mua sắm theo nhu cầu</h2>
          <a className="biz-link" href={link("catalog")}>
            Tất cả sản phẩm <ArrowRight size={18} />
          </a>
        </div>
        <div className="biz-needs">
          {needs.map((n) => (
            <a key={n.key} href={link("catalog", { need: n.key })}>
              <img src={"/business/" + n.photo} alt="" />
              <span>
                {n.title}
                <ChevronRight size={17} />
              </span>
            </a>
          ))}
        </div>
      </section>
      <section className="business-block">
        <div className="biz-top">
          <h2>Nguồn hàng nổi bật</h2>
          <a href={link("catalog", need ? { need } : {})} className="biz-link">
            Xem danh mục B2B <ArrowRight size={18} />
          </a>
        </div>
        <NeedPicker
          need={need}
          choose={(next) => setNeed(next === need ? "" : next)}
        />
        <p className="biz-count" role="status">
          {matches.length > 5 ? "5 trong số " : ""}
          {matches.length} sản phẩm · Giá và số lượng tối thiểu do nhà cung cấp
          xác nhận.
        </p>
        <Products items={showcase} />
      </section>
      <section className="business-block">
        <div className="biz-top">
          <h2>Nhà cung cấp nổi bật</h2>
          <a href={link("suppliers")} className="biz-link">
            Tất cả nhà cung cấp <ArrowRight size={18} />
          </a>
        </div>
        <Suppliers groups={featuredSuppliers} />
      </section>
      <details className="biz-fair">
        <summary>
          <img src="/business/fair.webp" alt="" />
          <span>
            <small>Gặp gỡ nhà cung cấp</small>Phiên chợ thủ công enab.
          </span>
          <ChevronDown />
        </summary>
        <div>
          <p>
            Khám phá các xưởng đan, may và làm gốm. Chọn mẫu trong danh mục và
            hỏi người bán về cách xem mẫu trực tiếp. Đây là phiên chợ trực tuyến
            minh họa.
          </p>
          <a
            className="biz-link"
            href={link("catalog", { category: "Thủ công" })}
          >
            Xem sản phẩm thủ công <ArrowRight size={17} />
          </a>
        </div>
      </details>
      <BusinessGuide />
    </>
  );
}
function NeedPicker({
  need,
  choose,
}: {
  need: string;
  choose: (next: string) => void;
}) {
  return (
    <div className="biz-need-picker" role="group" aria-label="Nhu cầu mua hàng">
      {[{ key: "", title: "Tất cả" }, ...needs].map((n) => (
        <button
          key={n.key}
          type="button"
          aria-pressed={need === n.key}
          onClick={() => choose(n.key)}
        >
          {n.title}
        </button>
      ))}
    </div>
  );
}
function SupplyDetail({ product }: { product?: Product }) {
  if (!product)
    return (
      <section>
        <h1>Không tìm thấy sản phẩm</h1>
        <a className="biz-link" href={link("catalog")}>
          Xem danh mục B2B
        </a>
      </section>
    );
  return (
    <section className="biz-section">
      <a className="biz-link" href={link("catalog")}>
        Danh mục B2B <ChevronRight size={16} />
      </a>
      <div className="biz-supply">
        <img src={product.image} alt={product.alt || product.name} />
        <div>
          <a className="biz-link" href={shopLink(product)}>
            <Store size={17} />
            {product.shop}
          </a>
          <h1>{product.name}</h1>
          <p>{product.description}</p>
          <dl>
            <dt>Đơn giá và số lượng tối thiểu</dt>
            <dd>Theo báo giá của nhà cung cấp</dd>
            <dt>Mẫu thử và ngày giao</dt>
            <dd>Thống nhất trước khi đặt hàng</dd>
          </dl>
          <a className="pt-button pt-primary" href={ask(product.id)}>
            Yêu cầu báo giá <ArrowRight size={18} />
          </a>
        </div>
      </div>
    </section>
  );
}
export default function Business(props: Props) {
  const { params } = props,
    view = params.get("view") || "home",
    shop = params.get("shopId") || params.get("shop") || "";
  const products = businessProducts(props.products);
  let profile: Product[] = [];
  if (view === "supplier") {
    const groups = supplierGroups(products);
    const matchingIds = unique(
      products.filter((p) => p.shop === shop).map(supplierId),
    );
    profile =
      groups.get(shop) ??
      (!params.has("shopId") && matchingIds.length === 1
        ? groups.get(matchingIds[0])!
        : []);
  }
  return (
    <div className="biz">
      {view === "catalog" || view === "suppliers" ? (
        <Discovery
          key={JSON.stringify([
            view,
            params.get("need"),
            params.get("category"),
          ])}
          go={props.go}
          params={params}
          products={products}
          suppliers={view === "suppliers"}
        />
      ) : view === "product" ? (
        <SupplyDetail
          product={products.find((p) => p.id === params.get("product"))}
        />
      ) : view === "supplier" ? (
        <Profile name={profile[0]?.shop || ""} items={profile} />
      ) : ["new", "requests", "inbox"].includes(view) ? (
        <Quotes {...props} products={products} key={view} />
      ) : (
        <BusinessHome products={products} />
      )}
    </div>
  );
}
