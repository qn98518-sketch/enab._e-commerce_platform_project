"use client";
import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  ChevronLeft,
  Users,
  Package,
  ShoppingBag,
  ShieldCheck,
  Store,
  BookOpen,
  MessagesSquare,
  ChevronRight,
} from "lucide-react";
import { type Product, normalize, read, save, remote } from "./model";
import records from "./storyRecords.json";
import roots from "./taxonomy.json";
import codes from "./mapping.json";
import specs from "./specs.json";
import "./discovery.css";

type Node = [string, string, Node[]];
export const tree = roots as Node[];
function flatten(nodes: Node[]): Node[] {
  return nodes.flatMap((n) => [n, ...flatten(n[2])]);
}
export const nodes = flatten(tree);
export const taxon = (p: Product) =>
  (!remote && codes[Number(p.id)]) ||
  (
    {
      "Thủ công": "C07-02",
      "Quà tặng": "C07-03",
      "Văn phòng phẩm": "C06",
      "Thời trang": "C01",
      "Làm đẹp": "C02",
      "Gia dụng": "C03",
      "Công nghệ": "C04",
      "Thực phẩm": "C05",
    } as Record<string, string>
  )[p.category] ||
  "";
export const spec = (p: Product): Record<string, string | number> =>
  remote
    ? {}
    : (specs as Record<string, Record<string, string | number>>)[p.id] || {};
export const claims: Record<string, string[]> = remote
  ? {}
  : {
      owned: ["Nhà Mây", "Mộc Studio", "Bình Minh Store"],
      benefiting: ["Góc Sống"],
    };
const categories = ["C07", "C01", "C03", "C02", "C04", "C05", "C06", "C07"];
export function categoryLink(i: number) {
  return (
    "/category?categoryId=" +
    (i === 0 ? "C07-02" : i === 7 ? "C07-03" : categories[i])
  );
}
export const collections = [
  ["Góc công nghệ", "Công nghệ", "tech"],
  ["Nhà đẹp, sống tiện nghi", "Gia dụng", "home"],
  ["Phong cách hằng ngày", "Thời trang", "fashion"],
  ["Thủ công & mỹ nghệ", "Thủ công", "craft"],
  ["Chăm sóc bản thân", "Làm đẹp", "beauty"],
  ["Góc làm việc", "Văn phòng phẩm", "office"],
  ["Quà tặng tinh tế", "Quà tặng", "gift"],
  ["Bữa ăn & không gian bếp", "Thực phẩm", "food"],
];
export function CollectionGrid({
  start = 0,
  end = 8,
}: {
  start?: number;
  end?: number;
}) {
  return (
    <div className="ds-collections">
      {collections.slice(start, end).map(([name, cat, image]) => (
        <a
          key={cat}
          href={"/collections/detail?category=" + encodeURIComponent(cat)}
        >
          <img loading="lazy" src={"/" + image + ".jpg"} alt="" />
          <strong>
            {name}
            <ChevronRight size={18} />
          </strong>
        </a>
      ))}
    </div>
  );
}
const storyData = Object.entries(records).map(([key, v], i) => ({
  ...v,
  key,
  image: i === 3 ? "/journey.svg" : "/story" + (i + 1) + ".jpg",
}));
export function StoryGrid({
  q = "",
  home = false,
}: {
  q?: string;
  home?: boolean;
}) {
  const results = storyData
    .slice(0, home ? 3 : 4)
    .filter((s) =>
      normalize(
        [s.title, s.intro, s.person, s.location, ...s.paragraphs].join(" "),
      ).includes(normalize(q)),
    );
  return results.length ? (
    <div className="stories">
      {results.map((s) => (
        <a key={s.key} href={"/stories/detail?id=" + s.key}>
          <img src={s.image} alt="" />
          <strong>
            {s.title}
            <ArrowRight size={20} />
          </strong>
        </a>
      ))}
    </div>
  ) : (
    <p role="status">
      Chưa có câu chuyện phù hợp.{" "}
      <a className="ds-link" href="/stories">
        Xem tất cả câu chuyện
      </a>
    </p>
  );
}
export function StoryDetail({
  id,
  related,
}: {
  id: string;
  related: (ids: number[]) => React.ReactNode;
}) {
  const s = storyData.find((s) => s.key === id);
  if (!s)
    return (
      <a className="ds-link" href="/stories">
        Xem tất cả câu chuyện
      </a>
    );
  return (
    <>
      <article className="ds-article">
        <a className="ds-link" href="/stories">
          Câu chuyện làm nghề
        </a>
        <h1>{s.title}</h1>
        <p>
          {s.person} · {s.location}
        </p>
        <img src={s.image} alt="" />
        <p>
          <strong>{s.intro}</strong>
        </p>
        {s.paragraphs.map((t) => (
          <p key={t}>{t}</p>
        ))}
        <h2>Nguồn bài viết</h2>
        {s.sources.map((r) => (
          <p key={r.url}>
            <a className="ds-link" href={r.url}>
              {r.name} · {r.date} · {r.title}
            </a>
          </p>
        ))}
        <small>
          Hình ảnh minh họa. Câu chuyện không xác nhận nhân vật đang bán hàng
          trên enab.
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
  return (
    <>
      <div className="ds-pair">
        <section className="ds-impact" id="impact">
          <div>
            <span className="ds-kicker">Giá trị xã hội</span>
            <h2>Cùng mở thêm cơ hội.</h2>
            <p>
              enab. hướng đến giao dịch thực chất, quyền tự chủ và thu nhập bền
              vững cho người bán khuyết tật.
            </p>
            <a href="/impact" className="cta">
              Tìm hiểu cách xác minh
            </a>
          </div>
          <div>
            <div className="ds-metrics">
              {metrics.map(([Icon, title, body]) => (
                <article key={title}>
                  <Icon size={26} />
                  <h3>{title}</h3>
                  <p>{body}</p>
                </article>
              ))}
            </div>
            <small>
              Chỉ số định hướng · Chưa có dữ liệu tác động đã kiểm chứng để công
              bố.
            </small>
          </div>
        </section>
        <section className="ds-business" id="business">
          <div>
            <span className="ds-kicker">enab. Business</span>
            <h2>
              Mua hàng doanh nghiệp
              <br /> với thông tin rõ ràng.
            </h2>
            <p>
              Khám phá danh mục, gửi yêu cầu báo giá theo số lượng và thời gian
              giao hàng mong muốn. Năng lực cung ứng do người bán xác nhận.
            </p>
            <div className="ds-row">
              <a className="cta" href="/business?view=catalog">
                Xem catalogue
              </a>
              <a className="cta outline" href="/business?view=new">
                Yêu cầu báo giá
              </a>
            </div>
          </div>
          <div className="ds-art">
            <img src="/business/promo-gift.jpeg" alt="Hộp quà minh họa" />
            <img
              src="/business/promo-notebook.jpeg"
              alt="Bộ sổ tay và bút minh họa"
            />
          </div>
        </section>
      </div>
      <section className="ds-ecosystem">
        <span className="ds-kicker">Learn. Connect. Earn.</span>
        <h2>Một hệ sinh thái. Nhiều cơ hội.</h2>
        <div className="ds-links">
          {(
            [
              [Store, "Marketplace", "Tìm sản phẩm và gian hàng", "/products"],
              [BookOpen, "Academy", "Học kỹ năng bán hàng", "/academy"],
              [
                MessagesSquare,
                "Community",
                "Kết nối với người bán và cố vấn",
                "/community",
              ],
            ] as const
          ).map(([Icon, name, desc, url]) => (
            <a key={url} href={url}>
              <Icon />
              <span>
                <strong>{name}</strong>
                {desc}
              </span>
              <ArrowRight size={18} />
            </a>
          ))}
        </div>
        <a className="ds-link" href="/sell">
          Đăng ký bán hàng <ArrowRight size={18} />
        </a>
      </section>
    </>
  );
}
export function Entrances() {
  return (
    <nav className="ds-links" aria-label="Ba cách khám phá enab.">
      {(
        [
          [Package, "Mua sản phẩm NKT sản xuất", "/products?made=1"],
          [Users, "Câu chuyện phía sau sản phẩm", "/stories"],
          [Store, "Mua hàng doanh nghiệp", "/business"],
        ] as const
      ).map(([Icon, name, url]) => (
        <a href={url} key={url}>
          <Icon />
          <strong>{name}</strong>
          <ArrowRight size={18} />
        </a>
      ))}
    </nav>
  );
}
export function InclusiveLinks() {
  return (
    <div className="ds-values">
      <div className="ds-row">
        <ShieldCheck />
        <strong>Khám phá giá trị hòa nhập</strong>
        <a href="/trust" className="ds-link">
          Hiểu các nhãn
        </a>
      </div>
      <div className="ds-links">
        {[
          [
            "Sản phẩm NKT sản xuất",
            "Người khuyết tật trực tiếp tham gia sản xuất.",
            "/products?made=1",
          ],
          [
            "Gian hàng NKT làm chủ",
            "Người khuyết tật sở hữu và điều hành gian hàng.",
            "/inclusive/owned",
          ],
          [
            "Doanh nghiệp Vì NKT",
            "Có cơ chế tạo lợi ích kinh tế cho người khuyết tật.",
            "/inclusive/benefiting",
          ],
        ].map(([name, desc, url]) => (
          <a href={url} key={url}>
            <span>
              <strong>{name}</strong>
              {desc}
            </span>
            <ChevronRight size={18} />
          </a>
        ))}
      </div>
    </div>
  );
}
export function Journey() {
  return (
    <section className="ds-journey">
      <img alt="" src="/journey.svg" />
      <div>
        <span className="ds-kicker">Kinh doanh trực tuyến · Thanh Niên</span>
        <h2>{records.business.title}.</h2>
        <p>{records.business.intro}</p>
        <a className="ds-link" href="/stories/detail?id=business">
          Khám phá hành trình <ArrowRight size={18} />
        </a>
      </div>
    </section>
  );
}
export function Offer({ details = false }: { details?: boolean }) {
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(false);
  useEffect(
    () => setSaved(read<string[]>("vouchers", []).includes("ENAB10")),
    [],
  );
  return (
    <section className="ds-offer">
      <div>
        <span className="ds-kicker">Ưu đãi trải nghiệm · ENAB10</span>
        <h2>Giảm 10% đến 30.000₫</h2>
        {details && (
          <p>
            Nhập ENAB10 trong giỏ hàng. Mã áp dụng một lần trên mỗi đơn trải
            nghiệm, tính trên tiền hàng trước phí vận chuyển.
          </p>
        )}
      </div>
      {!details ? (
        <a className="cta outline" href="/offers">
          Xem điều kiện
        </a>
      ) : (
        <div className="ds-row">
          {saved ? (
            <a className="cta outline" href="/account?view=vouchers">
              Voucher của tôi
            </a>
          ) : (
            <button
              className="cta outline"
              onClick={() => {
                try {
                  save(
                    "vouchers",
                    Array.from(
                      new Set([...read<string[]>("vouchers", []), "ENAB10"]),
                    ),
                  );
                  setSaved(true);
                } catch {
                  setError(true);
                }
              }}
            >
              Lưu mã ENAB10
            </button>
          )}
          <a href="/cart" className="cta">
            Đến giỏ hàng
          </a>
          {error && <p role="alert">Không lưu được mã trên thiết bị.</p>}
        </div>
      )}
    </section>
  );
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
  const q = params.get("q") || "",
    selected = tree.find((n) => n[0] === params.get("selected")) || tree[3];
  const matches = nodes.filter((n) => normalize(n[1]).includes(normalize(q)));
  function item(n: Node) {
    return (
      <a key={n[0]} href={"/category?categoryId=" + n[0]}>
        {n[1]} <ChevronRight size={16} />
      </a>
    );
  }
  return (
    <>
      <h1>Tất cả danh mục</h1>
      <input
        className="ds-input"
        aria-label="Tìm danh mục"
        type="search"
        placeholder="Tìm danh mục, ví dụ tai nghe"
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
          <p role="status">{matches.length} danh mục phù hợp</p>
          <div className="ds-branches">{matches.map(item)}</div>
        </>
      ) : (
        <div className="ds-directory">
          <nav aria-label="Ngành hàng">
            {tree.map(([id, name]) => (
              <button
                key={id}
                aria-pressed={id === selected[0]}
                onClick={() => replace("/categories?selected=" + id)}
              >
                {name}
                <ChevronRight size={16} />
              </button>
            ))}
          </nav>
          <section>
            <h2>{item(selected)}</h2>
            <p>
              {products.filter((p) => taxon(p).startsWith(selected[0])).length}{" "}
              sản phẩm trong ngành hàng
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
  const [reviews, setReviews] = useState<
    { productId: string; rating: number; text: string; name: string }[]
  >([]);
  useEffect(() => setReviews(read("reviews", [])), []);
  const list = reviews.filter((r) => items.some((p) => p.id === r.productId));
  return (
    <section className="surface ds-review">
      <h2>Đánh giá của người mua</h2>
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
        <p>Chưa có đánh giá từ đơn hàng trên thiết bị này.</p>
      )}
    </section>
  );
}

export function NeedsRail() {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState([true, false]);
  useEffect(() => {
    const row = ref.current!;
    const sync = () =>
      setEdges([
        row.scrollLeft < 1,
        row.scrollLeft + row.clientWidth >= row.scrollWidth - 1,
      ]);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(row);
    row.addEventListener("scroll", sync);
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", sync);
    };
  }, []);
  return (
    <section className="ds-need">
      <div className="ds-arrows">
        {[ChevronLeft, ChevronRight].map((Icon, i) => (
          <button
            key={i}
            disabled={edges[i]}
            aria-label={i ? "Nhu cầu tiếp theo" : "Nhu cầu trước"}
            onClick={() => {
              const row = ref.current!;
              row.scrollBy({
                left: (i ? 1 : -1) * (row.firstElementChild!.clientWidth + 16),
              });
            }}
          >
            <Icon size={20} />
          </button>
        ))}
      </div>
      <div className="ds-scroll" ref={ref}>
        {[
          ["Công nghệ", "Nâng cấp trải nghiệm số", "tech"],
          ["Thời trang", "Phong cách của riêng bạn", "fashion"],
          ["Thủ công", "Tinh tế từ chất liệu", "craft"],
          ["Gia dụng", "Sống đẹp mỗi ngày", "home"],
          ["Làm đẹp", "Chăm sóc bản thân", "beauty"],
          ["Quà tặng", "Trao điều ý nghĩa", "gift"],
        ].map(([cat, name, photo]) => (
          <a key={cat} href={"/products?category=" + encodeURIComponent(cat)}>
            <img src={"/" + photo + ".jpg"} alt="" loading="lazy" />
            <strong>{name}</strong>
            <span>
              {cat} <ArrowRight size={16} />
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}
