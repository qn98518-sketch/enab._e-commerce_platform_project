"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { Search, RefreshCw, Inbox, X } from "lucide-react";
import { sellerToolsRequest, workspaceRequest } from "@/features/workspace/api";
import { capacityLeft, cell, column, type Row } from "./operationsModel";
import { sellerHref } from "./sellerHubModel";
import s from "./operations.module.css";

function day() {
  return new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  });
}
const notes: Record<string, string> = {
  stock: "Sản phẩm đang bán. Tồn khả dụng đã trừ số lượng đang giữ.",
  capacity:
    "Công suất và thời gian chuẩn bị được thiết lập theo SKU trong hồ sơ sản phẩm.",
  allocation:
    "Mỗi kỳ bắt đầu từ ngày chọn và kéo dài theo số ngày đã đặt cho SKU. Đơn B2B đã xác nhận đến hạn trong kỳ được tính cả khi đã hoàn tất.",
  check:
    "Kiểm tra từng SKU trước khi nhận đơn. Kết quả tham khảo, không giữ hàng.",
  plans: "Các đơn B2B đã xác nhận hoặc đang sản xuất, sắp xếp theo hạn giao.",
  productStats:
    "Đơn hoàn tất trong 30 ngày gần nhất. Tiền hàng đã trừ phần giảm giá được phân bổ.",
  revenue: "Các khoản bán hàng đã ghi sổ, theo ngày phát sinh.",
  fees: "Phí, hoàn tiền và điều chỉnh đã ghi sổ.",
  performance: "Số đơn B2B phát sinh trong 90 ngày gần nhất, phân theo SKU.",
  inbox:
    "Hội thoại của gian hàng đang chọn. Mở từng cuộc trò chuyện để xem và trả lời.",
  rfq: "Yêu cầu còn hạn, khớp với SKU, giới hạn lô và chào bán đã duyệt.",
  handoff:
    "Các chào bán đã duyệt có SKU hoạt động và quyền cung ứng còn hiệu lực.",
  governance:
    "Quyền bị hạn chế, dừng, thu hồi hoặc hết hạn trong vòng 30 ngày.",
  audit: "Các thao tác của bạn được ghi nhận tại gian hàng này.",
  eligible: "Chọn SKU thuộc phạm vi quyền cung ứng còn hiệu lực.",
  acceptance:
    "Theo dõi đơn đã bàn giao, kết quả nghiệm thu và tranh chấp. Bên mua xác nhận nhận hàng.",
};
const fields: Record<string, string[]> = {
  stock: ["code", "title", "stock", "held", "available"],
  capacity: ["code", "title", "lead_days", "capacity", "capacity_period_days"],
  check: [
    "code",
    "title",
    "available",
    "capacity",
    "lead_days",
    "capacity_period_days",
    "remaining",
  ],
  allocation: [
    "code",
    "available",
    "capacity_period_days",
    "capacity",
    "committed",
    "remaining",
  ],
};
type List = { items: Row[]; hasMore: boolean };
export default function OperationsTable({
  shopId,
  view,
  title,
  initialLow = false,
}: {
  shopId: string;
  view: string;
  title: string;
  initialLow?: boolean;
}) {
  const ui = useTranslation();
  const inventory = Object.hasOwn(fields, view);
  const [page, setPage] = useState(0),
    [search, setSearch] = useState(""),
    [low, setLow] = useState(initialLow),
    [start, setStart] = useState(day),
    [list, setList] = useState<List>(),
    [error, setError] = useState(""),
    [version, reload] = useState(0),
    [row, select] = useState<Row>(),
    [message, notify] = useState(""),
    [create, setCreate] = useState(false);
  const query = new URLSearchParams({
    shopId,
    view: inventory ? "stock" : view,
    offset: String(page * 50),
    search,
    low: low ? "1" : "0",
    start: start || day(),
  }).toString();
  useEffect(() => {
    let active = true;
    setError("");
    setList(undefined);
    sellerToolsRequest<List>("/operations?" + query)
      .then((v) => {
        if (active) setList(v);
      })
      .catch((e) => {
        if (active) setError(e.message || "Không tải được dữ liệu.");
      });
    return () => {
      active = false;
    };
  }, [query, version]);
  const rows = list?.items || [],
    keys = inventory
      ? fields[view]
      : Object.keys(rows[0] || {}).filter((k) => !k.startsWith("_"));
  const actions =
    inventory ||
    ["eligible", "rfq", "production"].includes(view) ||
    rows[0]?._order ||
    rows[0]?._chat;
  const order = (r: Row) => sellerHref(shopId, "orders") + "&order=" + r._order;
  const button = (r: Row) =>
    r._chat ? (
      <a href={"/messages?conversation=" + r._chat}>{ui("Mở hội thoại")}</a>
    ) : r._order ? (
      <a href={order(r)}>{ui("Xử lý đơn")}</a>
    ) : ["capacity", "allocation"].includes(view) ? (
      <a href={sellerHref(shopId, "products") + "&focus=draft-" + r._product}>
        {ui("Chỉnh sửa")}
      </a>
    ) : (
      <button onClick={() => select(r)}>
        {view === "stock"
          ? ui("Cập nhật tồn")
          : view === "check"
            ? ui("Kiểm tra")
            : view === "eligible"
              ? ui("Tạo chào bán")
              : view === "rfq"
                ? ui("Báo giá")
                : r.status === "confirmed"
                  ? ui("Bắt đầu sản xuất")
                  : ui("Bàn giao")}
      </button>
    );
  return (
    <>
      {view === "offers" && (
        <>
          <button aria-expanded={create} onClick={() => setCreate(!create)}>
            {create ? ui("Đóng danh sách SKU") : ui("Tạo chào bán")}
          </button>
          {create && (
            <OperationsTable
              shopId={shopId}
              title={ui("SKU có quyền cung ứng")}
              view="eligible"
              key="eligible"
            />
          )}
        </>
      )}
      <section className={s.card}>
        <div className={s.line}>
          <h2>{ui(title)}</h2>
          <button aria-label={ui("Tải lại")} onClick={() => reload((v) => v + 1)}>
            <RefreshCw size={16} />
            {ui("Tải lại")}
          </button>
        </div>
        {notes[view] && <p>{ui(notes[view])}</p>}
        <div className={s.tools}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(String(new FormData(e.currentTarget).get("q")).trim());
              setPage(0);
            }}
          >
            <input
              type="search"
              name="q"
              maxLength={90}
              placeholder={ui("Tìm trong danh sách")}
              aria-label={ui("Tìm trong danh sách")}
            />
            <button>
              <Search size={17} />
              {ui("Tìm")}
            </button>
          </form>
          {view === "stock" && (
            <label>
              <input
                type="checkbox"
                checked={low}
                onChange={(e) => {
                  setLow(e.target.checked);
                  setPage(0);
                }}
              />{" "}
              {ui("Khả dụng dưới 10")}
            </label>
          )}
          {["allocation", "check"].includes(view) && (
            <label>
              {ui("Ngày đầu kỳ")}{" "}
              <input
                type="date"
                value={start}
                onChange={(e) => {
                  setStart(e.target.value);
                  setPage(0);
                }}
                onBlur={() => {
                  if (!start) setStart(day());
                }}
              />
            </label>
          )}
        </div>
        {message && <p role="status">{message}</p>}
        {error ? (
          <p role="alert">{error}</p>
        ) : !list ? (
          <p role="status">{ui("Đang tải…")}</p>
        ) : !rows.length ? (
          <div className={s.empty}>
            <Inbox size={30} />
            {search || low
              ? ui("Không tìm thấy kết quả phù hợp.")
              : ui("Chưa có dữ liệu cho mục này.")}
          </div>
        ) : (
          <>
            {view === "stock" && (
              <div className={s.metrics}>
                {["stock", "held", "available"].map((k) => (
                  <div key={k}>
                    {ui(column(k))} · {rows.length} {ui("SKU trên trang")}
                    <strong>
                      {rows
                        .reduce((n, r) => n + Number(r[k]), 0)
                        .toLocaleString("vi-VN")}
                    </strong>
                  </div>
                ))}
              </div>
            )}
            <div
              className={s.scroll}
              role="region"
              aria-label={ui(title)}
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    {keys.map((k) => (
                      <th key={k}>{ui(column(k))}</th>
                    ))}
                    {actions && <th>{ui("Thao tác")}</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}>
                      {keys.map((k) => (
                        <td key={k}>
                          {k === "status" || k === "allowed" ? (
                            <span className={s.badge}>{cell(k, r[k], ui)}</span>
                          ) : (
                            cell(k, k === "remaining" ? capacityLeft(r) : r[k], ui)
                          )}
                        </td>
                      ))}
                      {actions && <td>{button(r)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {(page > 0 || list?.hasMore) && (
          <div className={s.pager}>
            <button disabled={!page} onClick={() => setPage(page - 1)}>
              {ui("Trước")}
            </button>{" "}
            Trang {page + 1}{" "}
            <button disabled={!list?.hasMore} onClick={() => setPage(page + 1)}>
              {ui("Tiếp")}
            </button>
          </div>
        )}
        {row && (
          <OperationForm
            {...{ row, view, shopId, start }}
            close={(msg) => {
              select(undefined);
              if (msg) {
                notify(msg);
                reload((v) => v + 1);
              }
            }}
          />
        )}
      </section>
    </>
  );
}

function OperationForm({
  row: r,
  view,
  shopId,
  start,
  close,
}: {
  row: Row;
  view: string;
  shopId: string;
  start: string;
  close: (msg?: string) => void;
}) {
  const ui = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null),
    last = useRef({ payload: "", key: "" });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [result, setResult] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const action =
    view === "eligible" ? "offer" : view === "rfq" ? "quote" : view;
  const title =
    action === "stock"
      ? "Cập nhật tồn kho"
      : action === "check"
        ? "Kiểm tra năng lực"
        : action === "offer"
          ? "Gửi duyệt chào bán"
          : action === "quote"
            ? "Gửi báo giá"
            : r.status === "confirmed"
              ? "Bắt đầu sản xuất"
              : "Xác nhận bàn giao";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget),
      num = (k: string) => Number(f.get(k)),
      date = (k: string) => new Date(String(f.get(k))).toISOString();
    setError("");
    if (action === "check") {
      const days =
        (Date.parse(String(f.get("date"))) - Date.parse(start || day())) /
        86400000;
      const preparationDays =
        (Date.parse(String(f.get("date"))) - Date.parse(day())) / 86400000;
      const free = capacityLeft(r);
      const qty = num("quantity");
      setResult(
        qty <= Number(r.available)
          ? "Đủ tồn khả dụng. Kiểm tra thêm thời gian giao hàng."
          : free == null || r.lead_days == null
            ? "Chưa đủ thông tin công suất và thời gian chuẩn bị."
            : days >= Number(r.capacity_period_days)
              ? "Ngày giao nằm ngoài kỳ. Hãy chọn lại ngày đầu kỳ."
              : preparationDays < Number(r.lead_days)
                ? "Không đủ thời gian chuẩn bị."
                : qty <= free
                  ? "Đủ công suất trong kỳ. Cần xác nhận nguyên liệu trước khi nhận đơn."
                  : "Vượt công suất còn lại trong kỳ.",
      );
      return;
    }
    setBusy(true);
    try {
      if (action === "stock") {
        await workspaceRequest(
          "/products/" + r._product + "/stock?shopId=" + shopId,
          {
            method: "PATCH",
            body: JSON.stringify({ sku: r.code, stock: num("stock") }),
          },
        );
      } else {
        const data =
          action === "offer"
            ? {
                grantId: r._grant,
                skuId: r._sku,
                price: num("price"),
                moq: num("moq"),
                maxLot: num("maxLot"),
                leadDays: num("leadDays"),
              }
            : action === "quote"
              ? {
                  rfqId: r._rfq,
                  offerId: r._offer,
                  unitPrice: num("unitPrice"),
                  shipping: num("shipping"),
                  expiresAt: date("expiresAt"),
                  deliveryAt: date("deliveryAt"),
                  paymentDueAt: date("paymentDueAt"),
                  terms: f.get("terms"),
                }
              : {
                  orderId: r.reference,
                  next: r.status === "confirmed" ? "producing" : "handed_over",
                };
        const payload = JSON.stringify(data);
        if (last.current.payload !== payload)
          last.current = { payload, key: crypto.randomUUID() };
        await sellerToolsRequest("/operations", {
          method: "POST",
          body: JSON.stringify({
            shopId,
            action,
            data: { ...data, requestKey: last.current.key },
          }),
        });
      }
      close(
        action === "offer"
          ? "Đã gửi chào bán để duyệt."
          : action === "quote"
            ? "Đã gửi báo giá."
            : "Đã cập nhật " + r.code + ".",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chưa lưu được thay đổi.");
      setBusy(false);
    }
  }
  const number = (k: string, label: string, v?: number, min = 1) => (
    <label>
      {ui(label)}
      <input
        name={k}
        type="number"
        required
        min={min}
        max={k === "stock" ? 1000000 : k === "leadDays" ? 730 : undefined}
        defaultValue={v}
      />
    </label>
  );
  return (
    <dialog
      className={s.dialog}
      ref={dialog}
      aria-labelledby="operation-title"
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else close();
      }}
    >
      <div className={s.line}>
        <h2 id="operation-title">{ui(title)}</h2>
        <button aria-label={ui("Đóng")} disabled={busy} onClick={() => close()}>
          <X size={18} />
        </button>
      </div>
      <p>
        {r.code} · {r.title || r.capability || r.reference}
      </p>
      <form data-seller-unsaved={action !== "check"} onSubmit={submit}>
        {action === "stock" &&
          number("stock", "Tồn thực tế", Number(r.stock), Number(r.held))}
        {action === "check" && (
          <>
            {number("quantity", "Số lượng cần cung cấp")}
            <label>
              {ui("Ngày giao")}
              <input
                name="date"
                type="date"
                required
                min={start > day() ? start : day()}
              />
            </label>
          </>
        )}
        {action === "offer" && (
          <>
            {number("price", "Đơn giá (₫)")}
            {number("moq", "Lô tối thiểu")}
            {number("maxLot", "Lô tối đa")}
            {number("leadDays", "Ngày chuẩn bị")}
          </>
        )}
        {action === "production" && (
          <p>
            {ui("Số lượng")} {r.quantity} {ui("· Hạn giao")}{" "}
            {cell("delivery_at", r.delivery_at)}{ui(". Chỉ xác nhận sau khi thực hiện.")}
          </p>
        )}
        {action === "quote" && (
          <>
            <p>
              {r.quantity} {ui("sản phẩm · Chuẩn bị")} {r.lead_days} {ui("ngày")}
            </p>
            {number("unitPrice", "Đơn giá (₫)", Number(r.price))}
            {number("shipping", "Phí giao (₫)", 0, 0)}
            <label>
              {ui("Hiệu lực đến")}
              <input name="expiresAt" type="datetime-local" required />
            </label>
            <label>
              {ui("Ngày giao")}
              <input name="deliveryAt" type="datetime-local" required />
            </label>
            <label>
              {ui("Hạn thanh toán")}
              <input name="paymentDueAt" type="datetime-local" required />
            </label>
            <label>
              {ui("Điều khoản")}
              <textarea name="terms" required maxLength={10000} />
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        {result && <p role="status">{result}</p>}
        <button disabled={busy} className={s.primary}>
          {busy ? ui("Đang lưu…") : title}
        </button>
      </form>
    </dialog>
  );
}
