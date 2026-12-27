"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useState, useRef, useEffect } from "react";
import {
  Wallet,
  Package,
  ClipboardList,
  Star,
  ChevronRight,
  ArrowRight,
  Plus,
  Eye,
  ShoppingCart,
  Truck,
  MessageCircle,
  ShieldCheck,
  Warehouse,
} from "lucide-react";
import { storeUrl } from "@/features/catalog/shops";
import { sellerToolsRequest, workspaceRequest } from "@/features/workspace/api";
import {
  sellerHref,
  type SellerSection,
  type SellerShop,
} from "./sellerHubModel";
import s from "./seller-hub.module.css";
type Day = { day: string; amount: string };
type Order = {
  id: string;
  number: string;
  amount: string;
  customer: string;
  status: string;
  business: boolean;
  created_at: string;
};
type Report = {
  inventory: {
    id: string;
    productId: string;
    code: string;
    title: string;
    stock: number;
    capacity: number | null;
    available: number;
  }[];
  tasks: Record<string, number | undefined>;
  daily: Day[] | null;
  settled: string | null;
  recent: Order[] | null;
  grant: string | null;
  listing: boolean;
  assessment: Record<string, string> | null;
};
const gates = [
  ["performance", "Hiệu suất giao hàng và chất lượng"],
  ["identity", "Xác minh danh tính và tư cách bán"],
  ["capacity", "Năng lực sản xuất và cung ứng"],
  ["commitment", "Cam kết thực hiện đơn doanh nghiệp"],
];
const labels: Record<string, string> = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  processing: "Đang chuẩn bị",
  shipping: "Đang giao",
  failed_delivery: "Giao chưa thành công",
  delivered: "Đã giao",
  completed: "Hoàn tất",
  cancelled: "Đã hủy",
  unpaid: "Chưa thanh toán",
  producing: "Đang sản xuất",
  handed_over: "Đã bàn giao",
  disputed: "Tranh chấp",
  submitted: "Đang thẩm định",
  approved: "Đã duyệt hồ sơ",
  active: "Đang hoạt động",
  pilot: "Đang thử nghiệm",
  rejected: "Bị từ chối",
  needs_info: "Cần bổ sung",
  pass: "Đạt",
  fail: "Chưa đạt",
};
const money = (v?: string | null) =>
  v == null ? "—" : BigInt(v).toLocaleString("vi-VN") + " ₫";
const date = (v: string) => v.split("-").reverse().join("/");
function start(end: string, n: number) {
  return new Date(Date.parse(end) - (n - 1) * 86400000)
    .toISOString()
    .slice(0, 10);
}
function Chart({ days }: { days: Day[] }) {
  const ui = useTranslation();
  const high = Math.max(1, ...days.map((d) => Number(d.amount)));
  const [index, select] = useState(days.length - 1);
  const point = (i: number) => [
    days.length === 1 ? 300 : 12 + (576 * i) / (days.length - 1),
    148 - (128 * Number(days[i].amount)) / high,
  ];
  const current = days[index] || days.at(-1)!;
  return (
    <div className={s.plot}>
      <output>
        {date(current.day)} · <strong>{money(current.amount)}</strong>
      </output>
      <svg
        viewBox="0 0 600 168"
        role="img"
        aria-label={ui("Doanh thu từng ngày trong kỳ")}
      >
        {[20, 52, 84, 116, 148].map((y) => (
          <path
            key={y}
            d={"M12 " + y + " H588"}
            stroke="#dceae6"
            strokeDasharray="5 4"
          />
        ))}
        <polyline
          points={days.map((_, i) => point(i).join(",")).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        {days.map((d, i) => (
          <g
            key={d.day}
            onPointerEnter={() => select(i)}
            onClick={() => select(i)}
          >
            <circle
              cx={point(i)[0]}
              cy={point(i)[1]}
              r={i === index ? 6 : days.length > 30 ? 1.5 : 4}
              fill="white"
              stroke="currentColor"
              strokeWidth={2.5}
            />
            <rect
              x={point(i)[0] - 288 / Math.max(1, days.length - 1)}
              width={576 / Math.max(1, days.length - 1)}
              height="168"
              fill="transparent"
            >
              <title>
                {date(d.day)} · {money(d.amount)}
              </title>
            </rect>
          </g>
        ))}
      </svg>
      <div>
        {days.map((d, i) =>
          i % Math.ceil(days.length / 7) === 0 || i === days.length - 1 ? (
            <button key={d.day} onClick={() => select(i)}>
              {date(d.day).slice(0, 5)}
            </button>
          ) : null,
        )}
      </div>
      <details>
        <summary>{ui("Xem số liệu từng ngày")}</summary>
        {days.map((d) => (
          <p key={d.day}>
            {date(d.day)} · {money(d.amount)}
          </p>
        ))}
      </details>
    </div>
  );
}
function Registration({
  report,
  shopId,
  reload,
}: {
  report: Report;
  shopId: string;
  reload: () => void;
}) {
  const ui = useTranslation();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const last = useRef({ data: "", key: "" });
  return (
    <section className={s.block}>
      <h2>{ui("Điều kiện nhà cung cấp")}</h2>
      {gates.map(([key, label]) => (
        <div className={s.row} key={key}>
          <span>{ui(label)}</span>
          <strong>
            {labels[report.assessment?.[key] || ""] || ui("Chưa đánh giá")}
          </strong>
        </div>
      ))}
      {!report.listing ? (
        <p>{ui("Bạn cần quyền gửi hồ sơ của gian hàng.")}</p>
      ) : report.grant || report.assessment?.status === "submitted" ? (
        <a href="/business?view=inbox">{ui("Xem yêu cầu báo giá")}</a>
      ) : !report.inventory.length ? (
        <p>{ui("Cần sản phẩm đang bán để đăng ký.")}</p>
      ) : !open ? (
        <button className={s.primary} onClick={() => setOpen(true)}>
          {ui("Đăng ký nhà cung cấp doanh nghiệp")}
        </button>
      ) : (
        <form
          className={s.form}
          data-seller-unsaved="true"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const form = new FormData(e.currentTarget);
            const data = {
              shopId,
              skuIds: form.getAll("sku"),
              capability: form.get("capability"),
              moq: Number(form.get("moq")),
              maxLot: Number(form.get("maxLot")),
              capacity: Number(form.get("capacity")),
              leadDays: Number(form.get("leadDays")),
              evidence: form.get("evidence"),
            };
            if (data.moq > data.maxLot || data.maxLot > data.capacity) {
              setError(
                "Số lượng tối thiểu không vượt lô tối đa và lô tối đa không vượt công suất.",
              );
              return;
            }
            if (last.current.data !== JSON.stringify(data))
              last.current = {
                data: JSON.stringify(data),
                key: crypto.randomUUID(),
              };
            setBusy(true);
            setError("");
            try {
              await workspaceRequest(
                "/assessments",
                {
                  method: "POST",
                  body: JSON.stringify({ data, requestKey: last.current.key }),
                },
                "b2b",
              );
              setOpen(false);
              reload();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Chưa gửi được hồ sơ.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            {ui("Sản phẩm")}
            <select name="sku" required>
              {report.inventory.map((p) => (
                <option key={p.id} value={p.id}>
                  {ui(p.title)} · {p.code}
                </option>
              ))}
            </select>
          </label>
          <label>
            {ui("Năng lực cung ứng")}
            <input name="capability" required maxLength={80} />
          </label>
          {[
            ["moq", "Số lượng tối thiểu"],
            ["maxLot", "Lô tối đa"],
            ["capacity", "Công suất"],
            ["leadDays", "Thời gian chuẩn bị (ngày)"],
          ].map(([k, l]) => (
            <label key={k}>
              {l}
              <input
                type="number"
                min={1}
                max={k === "leadDays" ? 730 : undefined}
                name={k}
                required
              />
            </label>
          ))}
          <label>
            {ui("Thông tin minh chứng")}
            <textarea name="evidence" required maxLength={10000} />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className={s.primary} disabled={busy}>
            {ui("Gửi hồ sơ đăng ký")}
          </button>
        </form>
      )}
    </section>
  );
}
export default function SellerOverview({
  shop,
  go,
  seller,
  simple,
  section,
  params,
}: {
  shop: SellerShop;
  go: (url: string) => void;
  seller: string;
  simple: boolean;
  section: string;
  params: URLSearchParams;
}) {
  const ui = useTranslation();
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  const [from, setFrom] = useState(start(today, 7)),
    [to, setTo] = useState(today),
    [period, setPeriod] = useState("7"),
    [channel, setChannel] = useState("all"),
    [retry, refresh] = useState(0),
    [report, setReport] = useState<Report>(),
    [error, fail] = useState(""),
    [low, filter] = useState(params.get("filter") === "low"),
    [creating, create] = useState(false),
    [details, show] = useState<Order>();
  const dialog = useRef<HTMLDialogElement>(null),
    request = useRef("");
  useEffect(() => {
    if (simple) {
      setPeriod("7");
      setFrom(start(today, 7));
      setTo(today);
      setChannel("all");
    }
  }, [simple, today]);
  const valid =
    from && to && from <= to && to <= today && from >= start(to, 93);
  useEffect(() => {
    let live = true;
    setReport(undefined);
    fail("");
    if (!valid) return;
    void sellerToolsRequest<Report>(
      "/dashboard?" +
        new URLSearchParams({ shopId: shop.id, from, to, channel }),
    )
      .then((r) => {
        if (live) setReport(r);
      })
      .catch((e) => {
        if (live) fail(e.message || "Chưa tải được báo cáo.");
      });
    return () => {
      live = false;
    };
  }, [shop.id, from, to, channel, retry, valid]);
  const href = (id: SellerSection, extra = "") =>
    sellerHref(shop.id, id) + extra;
  const tasks = report?.tasks || {},
    items = report?.inventory || [],
    limited = items.filter((p) => p.available < 10);
  const count = (key: string) => tasks[key] ?? "—";
  const work =
    tasks.pending == null ? "—" : tasks.pending + (tasks.packing || 0);
  const business = (
    <section className={s.block}>
      <h2>Business B2B</h2>
      <p>{ui("Đăng ký tự nguyện để cung ứng đơn hàng doanh nghiệp.")}</p>
      <div className={s.row}>
        {ui("Trạng thái")}{" "}
        <strong>
          {!report
            ? "—"
            : !report.listing
              ? ui("Không có quyền")
              : labels[report.grant || report.assessment?.status || ""] ||
                ui("Chưa đăng ký")}
        </strong>
      </div>
      <div className={s.row}>
        {ui("Tiêu chí đạt")}{" "}
        <strong>
          {report?.listing
            ? gates.filter(([key]) => report.assessment?.[key] === "pass")
                .length +
              " / " +
              gates.length
            : "—"}
        </strong>
      </div>
      {section !== "business" && (
        <a className={s.secondary} href={href("business")}>
          <ArrowRight size={17} /> {ui("Xem điều kiện")}
        </a>
      )}
    </section>
  );
  const feedback = !valid ? (
    <p role="alert">
      {ui("Chọn khoảng từ 1 đến 93 ngày, kết thúc không sau hôm nay.")}
    </p>
  ) : error ? (
    <p role="alert">
      {error}{" "}
      <button className={s.secondary} onClick={() => refresh(retry + 1)}>
        {ui("Thử lại")}
      </button>
    </p>
  ) : !report ? (
    <p role="status">{ui("Đang tải dữ liệu gian hàng…")}</p>
  ) : null;
  if (section === "business")
    return (
      <>
        <h1>{ui("Nhà cung cấp doanh nghiệp")}</h1>
        {feedback}
        <div className={s.dashboardGrid}>
          {business}
          {report && (
            <Registration
              shopId={shop.id}
              report={report}
              reload={() => refresh(retry + 1)}
            />
          )}
        </div>
      </>
    );
  if (section === "inventory")
    return (
      <>
        <h1>{ui("Tồn kho & công suất")}</h1>
        {feedback}
        <section className={s.block}>
          <label>
            <input
              type="checkbox"
              checked={low}
              onChange={(e) => filter(e.target.checked)}
            />{" "}
            {ui("Chỉ hiện SKU khả dụng dưới 10 (")}{limited.length})
          </label>
          {(low ? limited : items).map((p) => (
            <div className={s.row} key={p.id}>
              <div>
                <strong>
                  {ui(p.title)} · {p.code}
                </strong>
                <p>
                  {ui("Tồn kho")} {p.stock} {ui("· Khả dụng")} {p.available} {ui("· Công suất")}{" "}
                  {p.capacity ?? ui("Chưa thiết lập")}
                </p>
              </div>
              <a href={href("products", "&focus=draft-" + p.productId)}>
                {ui("Chỉnh sửa")}
              </a>
            </div>
          ))}
          {report && !(low ? limited : items).length && (
            <p>{ui("Không có sản phẩm phù hợp.")}</p>
          )}
        </section>
      </>
    );
  const totals = report?.daily?.reduce(
    (v, d) => v + BigInt(d.amount),
    BigInt(0),
  );
  const queues = [
    [
      "Đơn cần xác nhận",
      count("pending"),
      href("orders", "&queue=pending"),
      ShoppingCart,
    ],
    [
      "Đơn cần đóng gói",
      count("packing"),
      href("orders", "&queue=packing"),
      Truck,
    ],
    [
      "Tồn kho thấp",
      report ? limited.length : "—",
      href("inventory", "&filter=low"),
      Warehouse,
    ],
    ["Hồ sơ cần bổ sung", count("claims"), href("claims"), ShieldCheck],
    ["Hội thoại chưa đọc", count("unread"), "/messages", MessageCircle],
  ] as const;
  return (
    <>
      <div className={s.pageHead}>
        <div>
          <h1>{ui("Tổng quan")}</h1>
          <p>
            {ui(shop.name)} · {date(from)} – {date(to)}
          </p>
        </div>
        <div className={s.filters}>
          <label>
            {ui("Kênh")}
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
            >
              <option value="all">{ui("Tất cả kênh")}</option>
              <option value="market">Marketplace</option>
              {(report?.grant || channel === "business") && (
                <option value="business">Business B2B</option>
              )}
            </select>
          </label>
          <label>
            {ui("Kỳ báo cáo")}
            <select
              value={period}
              onChange={(e) => {
                const value = e.target.value;
                setPeriod(value);
                if (value !== "custom") {
                  setFrom(start(today, Number(value)));
                  setTo(today);
                }
              }}
            >
              <option value="7">{ui("7 ngày qua")}</option>
              <option value="30">{ui("30 ngày qua")}</option>
              <option value="custom">{ui("Tùy chọn")}</option>
            </select>
          </label>
          {period === "custom" && (
            <>
              <label>
                {ui("Từ ngày")}
                <input
                  type="date"
                  max={today}
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label>
                {ui("Đến ngày")}
                <input
                  type="date"
                  max={today}
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
            </>
          )}
          <button
            className={s.primary}
            disabled={creating}
            onClick={async () => {
              create(true);
              request.current ||= crypto.randomUUID();
              const route = location.href;
              try {
                const d = await workspaceRequest<{ id: string }>("/drafts", {
                  method: "POST",
                  body: JSON.stringify({
                    requestKey: request.current,
                    data: {
                      name: "",
                      category: "",
                      description: "",
                      image: "",
                      alt: "",
                      sku: "",
                      price: 0,
                      stock: 0,
                      madeToOrderCapacity: 0,
                    },
                  }),
                });
                if (location.href === route)
                  go(href("products", "&focus=draft-" + d.id));
              } catch (e) {
                fail(
                  e instanceof Error ? e.message : "Không tạo được bản nháp.",
                );
              } finally {
                create(false);
              }
            }}
          >
            <Plus size={17} />
            {ui("Thêm sản phẩm")}
          </button>
        </div>
      </div>
      <section className={s.welcome}>
        <div>
          <h2>{ui("Xin chào,")} {seller}!</h2>
          <p>
            {tasks.pending != null
              ? ui("Bạn có") + " " +
                tasks.pending +
                " " + ui("đơn cần xác nhận và") + " " +
                tasks.packing +
                " " + ui("đơn cần chuẩn bị.")
              : ui("Kiểm tra các công việc của gian hàng.")}
          </p>
          <div className={s.actions}>
            <a className={s.amber} href={href("orders", "&queue=awaiting")}>
              <ShoppingCart size={18} />
              {ui("Xử lý đơn hàng")}
            </a>
            <a className={s.welcomeLink} href={storeUrl(shop.id)}>
              <Eye size={18} />
              {ui("Xem gian hàng")}
            </a>
          </div>
        </div>
        {!simple && <img className={s.bannerPhoto} src="/story3.jpg" alt="" />}
      </section>
      {feedback}
      {!simple && (
        <div className={s.stats}>
          {(
            [
              [
                "Doanh thu kỳ này",
                money(totals?.toString()),
                "Đơn đã hoàn tất",
                Wallet,
                href("growth"),
              ],
              [
                "Đơn cần xử lý",
                work,
                "Marketplace · Hiện tại",
                ClipboardList,
                href("orders", "&queue=awaiting"),
              ],
              [
                "Sản phẩm đang bán",
                report ? new Set(items.map((p) => p.productId)).size : "—",
                "Toàn gian hàng",
                Package,
                href("products"),
              ],
              [
                "Đánh giá hợp lệ",
                tasks.rating
                  ? Number(tasks.rating).toLocaleString("vi-VN") + " / 5"
                  : "—",
                count("reviews") + " đánh giá công khai · 90 ngày",
                Star,
                href("customers"),
              ],
            ] as const
          ).map(([title, value, note, Icon, url]) => (
            <a className={s.stat} key={title} href={url}>
              <div className={s.statTop}>
                {ui(title)}
                <span>
                  <Icon size={18} />
                </span>
              </div>
              <strong>{value}</strong>
              <small>{note}</small>
            </a>
          ))}
        </div>
      )}
      <div className={s.dashboardGrid}>
        {!simple && (
          <section className={s.block}>
            <h2>
              {ui("Doanh thu theo kỳ")}{" "}
              <a href={href("growth")}>{ui("Chi tiết doanh thu →")}</a>
            </h2>
            {report?.daily ? (
              <Chart days={report.daily} />
            ) : (
              report && <p>{ui("Bạn cần quyền xem tài chính.")}</p>
            )}
            <small>
              {channel !== "business" &&
                "Marketplace tính tiền hàng đã thu đủ theo ngày hoàn tất. "}
              {report?.grant &&
                channel !== "market" &&
                "Đơn B2B hoàn tất tính theo ngày tạo."}
            </small>
          </section>
        )}
        <section className={s.block}>
          <h2>{ui("Việc cần làm")}</h2>
          {queues.map(([label, n, url, Icon]) => (
            <a className={s.taskRow} key={label} href={url}>
              <Icon size={19} />
              <span>{ui(label)}</span>
              <strong>{n}</strong>
              <ChevronRight size={16} />
            </a>
          ))}
        </section>
        {!simple && (
          <>
            <section className={s.block}>
              <h2>
                {ui("Đơn gần đây")} <a href={href("orders")}>{ui("Đơn Marketplace →")}</a>
              </h2>
              <div className={s.tableWrap}>
                <table>
                  <thead>
                    <tr>
                      {["Mã đơn", "Khách hàng", "Giá trị", "Trạng thái"].map(
                        (v) => (
                          <th key={v}>{ui(v)}</th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {report?.recent?.map((o) => (
                      <tr key={o.id}>
                        <td>
                          {o.business ? (
                            <button
                              onClick={() => {
                                show(o);
                                dialog.current?.showModal();
                              }}
                            >
                              {o.number}
                            </button>
                          ) : (
                            <a href={href("orders", "&order=" + o.id)}>
                              {o.number}
                            </a>
                          )}
                        </td>
                        <td>{o.customer || "—"}</td>
                        <td>{money(o.amount)}</td>
                        <td>
                          <span className={s.pill} data-status={o.status}>
                            {ui(labels[o.status] || o.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {report && !report.recent?.length && (
                <p>
                  {report.recent
                    ? ui("Không có đơn trong kỳ này.")
                    : ui("Bạn cần quyền quản lý đơn hàng.")}
                </p>
              )}
              <dialog className={s.chooser} ref={dialog}>
                {details && (
                  <div className={s.block}>
                    <h2>{ui("Đơn")} {details.number}</h2>
                    <p>
                      {details.customer} ·{" "}
                      {new Date(details.created_at).toLocaleDateString("vi-VN")}
                    </p>
                    <p>
                      {money(details.amount)} · {ui(labels[details.status])}
                    </p>
                    <button
                      className={s.secondary}
                      onClick={() => dialog.current?.close()}
                    >
                      {ui("Đóng")}
                    </button>
                  </div>
                )}
              </dialog>
            </section>
            {business}
          </>
        )}
      </div>
      <section className={s.block}>
        <h2>{ui("Công việc cần xử lý nhanh")}</h2>
        <div className={s.actions}>
          {[
            ["Đơn chờ xác nhận", queues[0][2]],
            ["Đơn chờ đóng gói", queues[1][2]],
            ["Đối soát chênh lệch", href("finance", "&filter=disputed")],
            ["Xem điều kiện B2B", href("business")],
          ].map(([label, url]) => (
            <a className={s.secondary} href={url} key={label}>
              {ui(label)}
            </a>
          ))}
        </div>
        {!simple && (
          <div className={s.summary}>
            <a href={href("products", "&focus=drafts")}>
              {ui("Bản nháp sản phẩm ·")} {count("drafts")}
            </a>
            <a href={href("orders", "&queue=overdue")}>
              {ui("Đơn quá hạn ·")} {count("overdue")}
            </a>
            {channel !== "business" && (
              <a href={href("finance")}>
                {ui("Tiền hàng đã đối soát ·")} {money(report?.settled)}
              </a>
            )}
          </div>
        )}
      </section>
    </>
  );
}
