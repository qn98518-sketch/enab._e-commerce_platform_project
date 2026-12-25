"use client";
import { useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  MessageCircle,
  ShieldCheck,
  Store,
  Handshake,
  PackageCheck,
} from "lucide-react";
import { remote, type Product } from "@/features/catalog/model";
import {
  businessProducts,
  matchesNeed,
  needs,
  filterBusinessProducts,
  businessPage,
} from "./businessCatalog";
import {
  marketplaceIndustries,
  categoryNode,
  marketplaceCategoryId,
} from "@/features/catalog/categories";
import BusinessGuide from "./BusinessGuide";
import Quotes from "@/features/business/quotes/Quotes";
import "./business.css";
import { LabelBadge } from "@/features/verification/PublicVerification";
import { hasValidClaim } from "@/features/catalog/shops";
const verifiedSupplier = (items: Product[]) =>
  new Set(items.map((p) => p.shopId)).size === 1 &&
  items.some((p) => hasValidClaim(p, "verified"));

type Props = {
  products: Product[];
  params: URLSearchParams;
  go: (url: string) => void;
};
const link = (view: string, extra: Record<string, string> = {}) =>
  "/business?" + new URLSearchParams({ view, ...extra });
const shopLink = (shop: string) => link("supplier", { shop });
const ask = (product: string) => link("new", { product });
const skills: Record<string, string> = {
  "Nhà Mây": "Đan thủ công, phối màu và đóng gói quà theo bộ.",
  "Mộc Studio": "Phối bộ gốm sứ và chuẩn bị văn phòng phẩm theo danh sách.",
  "Góc Sống": "Đóng hộp trà bánh và phối bộ đồ dùng gia đình.",
  "Bình Minh Store": "Phối bộ đồ dùng cho văn phòng và không gian lưu trú.",
  "Kết Nối Store": "Chuẩn bị bộ quà chăm sóc cá nhân theo ngân sách.",
};
const unique = (items: string[]) => Array.from(new Set(items));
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
            <a className="biz-shop" href={shopLink(p.shop)}>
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
function Suppliers({
  names,
  products,
}: {
  names: string[];
  products: Product[];
}) {
  return (
    <div className="biz-suppliers">
      {names.map((name) => {
        const items = products.filter((p) => p.shop === name);
        return (
          <article key={name} className="pt-card biz-company">
            <div className="biz-strip">
              {items.slice(0, 3).map((p) => (
                <img key={p.id} src={p.image} alt="" />
              ))}
            </div>
            <h3>
              <a className="biz-link" href={shopLink(name)}>
                {name}
                <ChevronRight size={20} />
              </a>
            </h3>
            <p>
              {(!remote && Object.hasOwn(skills, name) && skills[name]) ||
                unique(items.map((p) => p.category)).join(" · ")}
            </p>
            {verifiedSupplier(items) && (
              <LabelBadge
                kind="verified"
                claim={items
                  .flatMap((p) => p.verificationClaims ?? [])
                  .find((c) => c.kind === "verified")}
              />
            )}
            <p className="biz-capacity">Sản lượng và lịch giao cần xác nhận.</p>
            <div className="biz-supplier-actions">
              <a className="biz-link" href={shopLink(name)}>
                Hồ sơ năng lực
              </a>
              <a className="pt-button pt-outline" href={ask(items[0].id)}>
                Hỏi giá
              </a>
            </div>
          </article>
        );
      })}
    </div>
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
  const [query, setQuery] = useState(params.get("q") || "");
  const [need, setNeed] = useState(() =>
    needs.some((n) => n.key === params.get("need")) ? params.get("need")! : "",
  );
  const [category, setCategory] = useState(() => {
    const value = params.get("category") || "";
    return categoryNode(value) ? value : marketplaceCategoryId(value);
  });
  const [verified, setVerified] = useState(false);
  const [page, setPage] = useState(1);
  const results = filterBusinessProducts(products, {
    need,
    category,
    verified,
    query,
  });
  const names = unique(results.map((p) => p.shop));
  const productPage = businessPage(results, page);
  const supplierPage = businessPage(names, page);
  const current = suppliers ? supplierPage : productPage;
  const total = suppliers ? names.length : results.length;
  const clear = () => {
    setNeed("");
    setCategory("");
    setVerified(false);
    setQuery("");
    setPage(1);
    go(link(suppliers ? "suppliers" : "catalog"));
  };
  return (
    <section className="biz-section">
      <h1>{suppliers ? "Nhà cung cấp" : "Sản phẩm cho doanh nghiệp"}</h1>
      {!suppliers && (
        <>
          <h2 className="biz-filter-title">Nhu cầu mua hàng</h2>
          <NeedPicker
            need={need}
            choose={(value) => {
              setNeed(value);
              setPage(1);
            }}
          />
        </>
      )}
      <div className="biz-filters">
        <label className="biz-industry">
          Ngành hàng sản phẩm
          <select
            aria-label="Ngành hàng"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả ngành hàng</option>
            {marketplaceIndustries.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={verified}
            onChange={(event) => {
              setVerified(event.target.checked);
              setPage(1);
            }}
          />
          Gian hàng đã xác minh
        </label>
        {(need || category || verified || query) && (
          <button
            type="button"
            className="pt-button pt-outline biz-clear"
            onClick={clear}
          >
            Xóa bộ lọc
          </button>
        )}
      </div>
      <p
        role="status"
        className="biz-count"
        aria-live="polite"
        aria-atomic="true"
      >
        <strong>
          {suppliers
            ? names.length + " nhà cung cấp"
            : results.length + " sản phẩm"}
        </strong>
        {!suppliers && <span> · Giá và số lượng tối thiểu cần xác nhận</span>}
      </p>
      {!results.length ? (
        <div className="pt-card pt-panel biz-no-results">
          <PackageCheck size={36} aria-hidden="true" />
          <h2>
            {suppliers
              ? "Không tìm thấy nhà cung cấp phù hợp"
              : "Không tìm thấy sản phẩm phù hợp"}
          </h2>
          <p>
            Thử nhu cầu mua hàng hoặc ngành hàng khác để khám phá thêm sản phẩm.
          </p>
          <button className="pt-button pt-primary" onClick={clear}>
            Xóa bộ lọc
          </button>
        </div>
      ) : (
        <>
          {suppliers ? (
            <Suppliers products={products} names={supplierPage.items} />
          ) : (
            <Products items={productPage.items} />
          )}
          <nav
            className="biz-pagination"
            aria-label={
              suppliers ? "Phân trang nhà cung cấp" : "Phân trang sản phẩm"
            }
          >
            <p>
              Hiển thị {current.from}–{current.to} trên {total}{" "}
              {suppliers ? "nhà cung cấp" : "sản phẩm"}
            </p>
            {current.pages > 1 && (
              <div>
                <button
                  type="button"
                  aria-label="Trang trước"
                  disabled={current.page === 1}
                  onClick={() => setPage(current.page - 1)}
                >
                  <ChevronLeft size={20} />
                </button>
                {Array.from({ length: current.pages }, (_, index) => index + 1)
                  .filter(
                    (value) =>
                      value === 1 ||
                      value === current.pages ||
                      Math.abs(value - current.page) <= 1,
                  )
                  .map((value, index, visible) => (
                    <span key={value}>
                      {index > 0 && visible[index - 1] !== value - 1 && (
                        <span className="biz-page-gap" aria-hidden="true">
                          …
                        </span>
                      )}
                      <button
                        type="button"
                        aria-label={"Trang " + value}
                        aria-current={
                          value === current.page ? "page" : undefined
                        }
                        onClick={() => setPage(value)}
                      >
                        {value}
                      </button>
                    </span>
                  ))}
                <button
                  type="button"
                  aria-label="Trang sau"
                  disabled={current.page === current.pages}
                  onClick={() => setPage(current.page + 1)}
                >
                  <ChevronRight size={20} />
                </button>
              </div>
            )}
          </nav>
        </>
      )}
    </section>
  );
}
function Profile({ items, name }: { items: Product[]; name: string }) {
  const verified = verifiedSupplier(items);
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
                <LabelBadge
                  kind="verified"
                  claim={items
                    .flatMap((p) => p.verificationClaims ?? [])
                    .find((c) => c.kind === "verified")}
                />
              )}
              <p>
                {(!remote && Object.hasOwn(skills, name) && skills[name]) ||
                  unique(items.map((p) => p.category)).join(" · ")}
              </p>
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
              <p>{unique(items.map((p) => p.category)).join(" · ")}</p>
              <p>
                Vui lòng xác nhận sản lượng, mẫu thử, hóa đơn và lịch giao với
                nhà cung cấp.
              </p>
              <details>
                <summary>Phạm vi xác minh</summary>
                <p>
                  {verified
                    ? "Danh tính và quyền bán của gian hàng đã được kiểm tra theo hồ sơ được duyệt. Việc xác minh không bảo đảm chất lượng, năng lực hay thời hạn giao hàng."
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
  const names = unique(products.map((p) => p.shop));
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
        <NeedPicker need={need} choose={setNeed} />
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
        <Suppliers names={names.slice(0, 3)} products={products} />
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
          <a className="biz-link" href={shopLink(product.shop)}>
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
    shop = params.get("shop") || "";
  const products = businessProducts(props.products);
  return (
    <div className="biz">
      {view === "catalog" || view === "suppliers" ? (
        <Discovery
          key={JSON.stringify([
            view,
            params.get("need"),
            params.get("category"),
            params.get("q"),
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
        <Profile name={shop} items={products.filter((p) => p.shop === shop)} />
      ) : ["new", "requests", "inbox"].includes(view) ? (
        <Quotes {...props} products={products} key={view} />
      ) : (
        <BusinessHome products={products} />
      )}
    </div>
  );
}
