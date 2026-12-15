"use client";
import { useState } from "react";
import {
  Accessibility,
  Menu,
  ArrowRight,
  ChevronRight,
  FileText,
  MessageCircle,
  Search,
  ShieldCheck,
  Store,
  ClipboardList,
  PackageCheck,
  MessagesSquare,
} from "lucide-react";
import { money, normalize, remote, type Product } from "./model";
import Quotes from "./Quotes";
import "./business.css";

type Props = {
  products: Product[];
  params: URLSearchParams;
  go: (url: string) => void;
};
const link = (view: string, extra: Record<string, string> = {}) =>
  "/business?" + new URLSearchParams({ view, ...extra });
const shopLink = (shop: string) => link("supplier", { shop });
const ask = (product: string) => link("new", { product });
const tabs = [
  ["home", "Tổng quan"],
  ["catalog", "Sản phẩm"],
  ["suppliers", "Nhà cung cấp"],
  ["requests", "Yêu cầu của tôi"],
];
const picks = ["1", "12", "13", "28"];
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
            href={"/product/" + p.id}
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
              <a href={"/product/" + p.id}>{p.name}</a>
            </h3>
            <p>
              <strong>{money(p.price)}</strong> / sản phẩm
            </p>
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
          <a key={name} href={shopLink(name)} className="pt-card biz-company">
            <div className="biz-strip">
              {items.slice(0, 3).map((p) => (
                <img key={p.id} src={p.image} alt="" />
              ))}
            </div>
            <h3>
              {name}
              <ChevronRight size={20} />
            </h3>
            <p>{unique(items.map((p) => p.category)).join(" · ")}</p>
            {items.some((p) => p.verified) && (
              <span className="biz-proof">
                <ShieldCheck size={17} />
                Đã xác minh gian hàng
              </span>
            )}
          </a>
        );
      })}
    </div>
  );
}
function Discovery({
  products,
  suppliers,
}: {
  products: Product[];
  suppliers: boolean;
}) {
  const [q, search] = useState(""),
    [category, filter] = useState(""),
    [verified, verify] = useState(false);
  const verifiedShops = new Set(
    products.filter((p) => p.verified).map((p) => p.shop),
  );
  const results = products.filter(
    (p) =>
      (!category || category === p.category) &&
      (!verified || verifiedShops.has(p.shop)) &&
      normalize([p.name, p.shop, p.category].join(" ")).includes(
        normalize(q.trim()),
      ),
  );
  const names = unique(results.map((p) => p.shop));
  return (
    <section className="biz-section">
      <h1>{suppliers ? "Nhà cung cấp" : "Sản phẩm cho doanh nghiệp"}</h1>
      <div className="biz-filters">
        <label>
          <Search size={19} />
          <input
            type="search"
            aria-label="Tìm sản phẩm hoặc nhà cung cấp"
            placeholder="Tìm sản phẩm, nhà cung cấp"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Ngành hàng"
          value={category}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">Tất cả ngành hàng</option>
          {unique(products.map((p) => p.category)).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={verified}
            onChange={(e) => verify(e.target.checked)}
          />
          Gian hàng đã xác minh
        </label>
      </div>
      <p role="status" className="biz-count">
        {suppliers
          ? names.length + " nhà cung cấp"
          : results.length + " sản phẩm · Giá bán lẻ chỉ để tham khảo"}
      </p>
      {!results.length ? (
        <div className="pt-card pt-panel">
          <h2>Chưa tìm thấy kết quả phù hợp</h2>
          <p>Thử từ khóa khác hoặc chọn thêm ngành hàng.</p>
          <button
            className="pt-button pt-primary"
            onClick={() => {
              filter("");
              search("");
              verify(false);
            }}
          >
            Xóa bộ lọc
          </button>
        </div>
      ) : suppliers ? (
        <Suppliers products={products} names={names} />
      ) : (
        <Products items={results} />
      )}
    </section>
  );
}
function Profile({ items, name }: { items: Product[]; name: string }) {
  const verified = items.some((p) => p.verified);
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
                    new URLSearchParams({ shop: name, product: items[0].id })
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
            Giá bán lẻ chỉ để tham khảo. Chọn sản phẩm để hỏi giá theo số lượng.
          </p>
          <Products items={items} />
        </>
      )}
    </section>
  );
}
export function BusinessHeader({
  view,
  open,
}: {
  view: string;
  open: (panel: "menu" | "access") => void;
}) {
  const active =
    view === "supplier" ? "suppliers" : view === "new" ? "requests" : view;
  return (
    <header className="mast biz-header">
      <div className="biz-bar">
        <a className="biz-brand" href="/business">
          <img src="/business-logo.png" alt="enab. Business" />
        </a>
        <nav aria-label="Mua hàng doanh nghiệp">
          {tabs.map(([key, title]) => (
            <a
              key={key}
              href={key === "home" ? "/business" : link(key)}
              aria-current={active === key ? "page" : undefined}
            >
              {title}
            </a>
          ))}
        </nav>
        <div className="biz-tools">
          <a href="/messages" aria-label="Tin nhắn" title="Tin nhắn">
            <MessageCircle size={21} />
          </a>
          <button
            aria-label="Trợ năng"
            title="Trợ năng"
            aria-haspopup="dialog"
            onClick={() => open("access")}
          >
            <Accessibility size={22} />
          </button>
          <button
            aria-label="Mở menu"
            title="Mở menu"
            aria-haspopup="dialog"
            onClick={() => open("menu")}
          >
            <Menu size={22} />
          </button>
        </div>
      </div>
    </header>
  );
}
export default function Business(props: Props) {
  const { params, products } = props,
    view = params.get("view") || "home",
    shop = params.get("shop") || "";
  const names = unique(products.map((p) => p.shop));
  const featured = [
    ...picks.flatMap((id) => products.filter((p) => p.id === id)),
    ...products.filter((p) => !picks.includes(p.id)),
  ].slice(0, 4);
  return (
    <div className="biz">
      {view === "catalog" || view === "suppliers" ? (
        <Discovery
          key={view}
          products={products}
          suppliers={view === "suppliers"}
        />
      ) : view === "supplier" ? (
        <Profile name={shop} items={products.filter((p) => p.shop === shop)} />
      ) : ["new", "requests", "inbox"].includes(view) ? (
        <Quotes {...props} key={view} />
      ) : (
        <>
          <section className="biz-hero">
            <div>
              <h1>
                Mua hàng cho
                <br />
                doanh nghiệp
              </h1>
              <p>
                Tìm nhà cung cấp và nhận báo giá theo số lượng, quy cách và lịch
                giao hàng của bạn.
              </p>
              <div className="biz-actions">
                <a href={link("new")} className="pt-button pt-primary">
                  <FileText size={18} />
                  Tạo yêu cầu báo giá
                </a>
                <a className="biz-link" href={link("suppliers")}>
                  Tìm nhà cung cấp <ArrowRight size={18} />
                </a>
              </div>
            </div>
            <img
              src="/portrait.jpg"
              alt="Người thợ đan giỏ tại xưởng thủ công"
            />
          </section>
          <section>
            <div className="biz-top">
              <h2>Gợi ý cho doanh nghiệp</h2>
              <a className="biz-link" href={link("catalog")}>
                Tất cả sản phẩm <ArrowRight size={18} />
              </a>
            </div>
            <p className="biz-count">
              Giá bán lẻ chỉ để tham khảo. Nhà cung cấp sẽ báo giá theo số
              lượng.
            </p>
            <Products items={featured} />
          </section>
          <section>
            <div className="biz-top">
              <h2>Khám phá nhà cung cấp</h2>
              <a className="biz-link" href={link("suppliers")}>
                Tất cả nhà cung cấp <ArrowRight size={18} />
              </a>
            </div>
            <Suppliers names={names.slice(0, 3)} products={products} />
          </section>
          <section className="biz-steps pt-card pt-panel">
            <h2>Cách nhận báo giá</h2>
            <div>
              {(
                [
                  [
                    ClipboardList,
                    "Gửi nhu cầu",
                    "Chọn sản phẩm, số lượng, địa điểm và ngày giao dự kiến.",
                  ],
                  [
                    PackageCheck,
                    "Xác nhận khả năng cung ứng",
                    "Nhà cung cấp kiểm tra số lượng, đơn giá và thời gian giao.",
                  ],
                  [
                    MessagesSquare,
                    "Thống nhất điều kiện",
                    "Xem phản hồi trong Yêu cầu của tôi và trao đổi trước khi đặt hàng.",
                  ],
                ] as const
              ).map(([Icon, title, text]) => (
                <div key={title}>
                  <Icon size={24} />
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
            <p>
              Yêu cầu báo giá không tạo đơn hàng hay nghĩa vụ thanh toán. Thông
              tin trong bản mẫu chỉ mang tính minh họa.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
