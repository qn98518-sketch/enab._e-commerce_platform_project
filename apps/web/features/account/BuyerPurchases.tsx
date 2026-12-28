"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { recipientAddress } from "@enab/shared/checkout";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type {
  BuyerCase,
  BuyerDetail,
  BuyerOrderPage,
  BuyerReview,
  BuyerList,
} from "@enab/shared/buyer";
import { buyerReturn, buyerReview, buyerCaseAction } from "@enab/shared/buyer";
import {
  commerceRequest,
  CommerceError,
} from "@/features/checkout/commerce-api";
import { currentAccount } from "@/lib/auth/session";
import type { BuyerOrder } from "@enab/shared/checkout";
import { money } from "@/features/catalog/model";
import FilePicker from "@/features/seller/FilePicker";
import "./buyer-purchases.css";
const names: Record<string, string> = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  processing: "Đang chuẩn bị",
  shipping: "Đang giao",
  delivered: "Đã giao",
  completed: "Hoàn tất",
  cancelled: "Đã hủy",
  failed_delivery: "Giao không thành công",
  opened: "Đã tiếp nhận",
  reviewing: "Đang xem xét",
  needs_info: "Cần bổ sung",
  approved: "Đã chấp thuận",
  rejected: "Từ chối",
  received: "Đã nhận hàng trả",
  closed: "Đóng hồ sơ",
  disputed: "Đang khiếu nại",
  unpaid: "Chưa thanh toán",
  succeeded: "Thành công",
  failed: "Thất bại",
  public: "Công khai",
  hidden: "Đã ẩn",
  refund: "Hoàn tiền",
  return: "Trả hàng",
  exchange: "Đổi hàng",
};
export function BuyerOrderFilters({
  query,
  status,
  onQueryChange,
  onStatusChange,
  onApply,
}: {
  query: string;
  status: string;
  onQueryChange: (value: string) => void;
  onStatusChange: (value: string) => void;
  onApply: (filters: { q: string; status: string }) => void;
}) {
  const ui = useTranslation();
  return (
    <form
      className="bp-filters"
      aria-label={ui("Lọc đơn mua")}
      onSubmit={(event) => {
        event.preventDefault();
        onApply({ q: query, status });
      }}
    >
      <label>
        {ui("Mã đơn")}
        <input
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          maxLength={80}
          placeholder={ui("EN-18, nhấn Enter")}
        />
      </label>
      <label>
        {ui("Trạng thái")}
        <select
          value={status}
          onChange={(event) => {
            const next = event.target.value;
            onStatusChange(next);
            onApply({ q: query, status: next });
          }}
        >
          {[
            "all",
            "pending",
            "confirmed",
            "processing",
            "shipping",
            "delivered",
            "completed",
            "cancelled",
            "failed_delivery",
          ].map((value) => (
            <option key={value} value={value}>
              {value === "all" ? ui("Tất cả") : names[value]}
            </option>
          ))}
        </select>
      </label>
    </form>
  );
}
const date = (v: string | null) =>
  v ? new Date(v).toLocaleString("vi-VN") : "Chưa có";
const orderUrl = (id: string, view = "detail", item?: string) =>
  "/orders?" + new URLSearchParams({ view, id, ...(item ? { item } : {}) });
const caseUrl = (id: string) =>
  "/account?" + new URLSearchParams({ view: "request", case: id });
function OrderLink({ order }: { order: BuyerOrder }) {
  return (
    <a className="bp-order-link" href={orderUrl(order.id)}>
      <span>
        <strong>
          EN-{order.number} · {order.shopName}
        </strong>
        <small>
          {date(order.createdAt)} · {names[order.status] ?? order.status}
        </small>
      </span>
      <strong>{money(order.total)}</strong>
    </a>
  );
}
export function BuyerOverview() {
  const ui = useTranslation();
  const [data, setData] = useState<BuyerOrderPage>(),
    [error, setError] = useState(false);
  const [n, retry] = useState(0);
  useEffect(() => {
    let live = true;
    commerceRequest<BuyerOrderPage>("/buyer/orders")
      .then((d) => {
        if (live) {
          setData(d);
          setError(false);
        }
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [n]);
  return (
    <section className="ck-panel bp-overview">
      <h2>{ui("Tổng quan đơn mua")}</h2>
      {error ? (
        <p role="alert">
          {ui("Chưa thể tải tổng quan.")}{" "}
          <button onClick={() => retry(n + 1)}>{ui("Thử lại")}</button>
        </p>
      ) : !data ? (
        <p role="status">{ui("Đang tải tổng quan…")}</p>
      ) : (
        <>
          <nav className="bp-stats" aria-label={ui("Việc cần xử lý")}>
            <a href="/orders">{data.summary.total} {ui("đơn mua")}</a>
            <a href="/orders?status=pending">
              {data.summary.pending} {ui("đơn chờ xác nhận")}
            </a>
            <a href="/orders?status=shipping">
              {data.summary.shipping} {ui("đơn đang giao")}
            </a>
            <a href="/account?view=reviews">
              {data.summary.reviewCount} {ui("đánh giá đã gửi")}
            </a>
            <a href="/account?view=returns&status=needs_info">
              {data.summary.needsInfo} {ui("hồ sơ cần bổ sung")}
            </a>
          </nav>
          <h3>{ui("Đơn gần đây")}</h3>
          {data.items.slice(0, 3).map((o) => (
            <OrderLink key={o.id} order={o} />
          ))}
          {!data.items.length && <p>{ui("Bạn chưa có đơn mua.")}</p>}
          <div className="bp-actions">
            <a href="/profile">{ui("Hồ sơ cá nhân")}</a>
            <a href="/help">{ui("Trợ giúp")}</a>
          </div>
        </>
      )}
    </section>
  );
}
export default function BuyerPurchases({
  params,
  view = "orders",
  embedded = false,
  onFiltersChange,
}: {
  params: URLSearchParams;
  view?: string;
  embedded?: boolean;
  onFiltersChange?: (url: string) => void;
}) {
  const ui = useTranslation();
  const mode =
    (
      {
        order: "detail",
        tracking: "tracking",
        return: "return",
        review: "review",
        request: "request",
        returns: "returns",
        reviews: "reviews",
      } as Record<string, string>
    )[view] ?? view;
  const id = params.get("id") ?? "",
    caseId = params.get("case") ?? "",
    initial = params.get("item") ?? "";
  const [page, setPage] = useState<BuyerOrderPage>(),
    [detail, setDetail] = useState<BuyerDetail>(),
    [cases, setCases] = useState<BuyerCase[]>([]),
    [selected, setSelected] = useState<BuyerCase>(),
    [reviews, setReviews] = useState<
      (BuyerReview & { name: string; orderId: string; number: string })[]
    >([]);
  const [meta, setMeta] = useState({ total: 0, hasMore: false });
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [q, setQ] = useState(params.get("q") ?? ""),
    [status, setStatus] = useState(params.get("status") ?? "all"),
    [version, setVersion] = useState(0);
  const [item, setItem] = useState(initial),
    [quantity, setQuantity] = useState<number | "">(1),
    [reason, setReason] = useState(""),
    [text, setText] = useState(""),
    [resolution, setResolution] = useState("return"),
    [stars, setStars] = useState(0),
    [action, setAction] = useState("supplement"),
    [file, setFile] = useState<{ name: string; mime: string; data: string }>(),
    [fileBusy, setFileBusy] = useState(false),
    [cancelling, setCancelling] = useState(false);
  const request = useRef(""),
    lastPayload = useRef(""),
    loadSeq = useRef(0);
  function nextRequestKey(payload: unknown) {
    const serialized = JSON.stringify(payload);
    if (!request.current || lastPayload.current !== serialized) {
      request.current = crypto.randomUUID();
      lastPayload.current = serialized;
    }
    return request.current;
  }
  async function load() {
    const seq = ++loadSeq.current;
    setLoading(true);
    try {
      if (mode === "orders") {
        const nextPage = await commerceRequest<BuyerOrderPage>(
          "/buyer/orders?" +
            new URLSearchParams({
              q: params.get("q") ?? "",
              status: params.get("status") ?? "all",
              offset: params.get("offset") ?? "0",
            }),
        );
        if (seq !== loadSeq.current) return;
        setPage(nextPage);
      } else if (mode === "returns") {
        const r = await commerceRequest<BuyerList<BuyerCase>>(
          "/buyer/cases?" +
            new URLSearchParams({
              status: params.get("status") ?? "all",
              offset: params.get("offset") ?? "0",
            }),
        );
        if (seq !== loadSeq.current) return;
        setCases(r.items);
        setMeta(r);
      } else if (mode === "request") {
        const c = await commerceRequest<BuyerCase>("/buyer/cases/" + caseId);
        if (seq !== loadSeq.current) return;
        setSelected(c);
        setAction(
          ["opened", "reviewing", "needs_info", "disputed"].includes(c.status)
            ? "supplement"
            : "appeal",
        );
      } else if (mode === "reviews") {
        const r = await commerceRequest<BuyerList<(typeof reviews)[number]>>(
          "/buyer/reviews?" +
            new URLSearchParams({ offset: params.get("offset") ?? "0" }),
        );
        if (seq !== loadSeq.current) return;
        setReviews(r.items);
        setMeta(r);
      } else {
        const d = await commerceRequest<BuyerDetail>("/buyer/orders/" + id);
        if (seq !== loadSeq.current) return;
        setDetail(d);
        if (!item) {
          const first =
            d.lines.find((l) =>
              mode === "return" ? l.remaining > 0 : l.canReview,
            ) ?? d.lines[0];
          if (first) setItem(first.id);
        }
        const r = d.reviews.find((r) => r.itemId === (item || d.lines[0]?.id));
        if (mode === "review" && r) {
          setStars(r.stars);
          setText(r.body);
          setVersion(r.version);
        }
      }
    } catch (e) {
      if (seq === loadSeq.current)
        setError(e instanceof Error ? e.message : "Chưa thể tải dữ liệu.");
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }
  useEffect(() => {
    setQ(params.get("q") ?? "");
    setStatus(params.get("status") ?? "all");
    void load();
    return () => {
      loadSeq.current++;
    };
  }, [mode, id, caseId, params.toString()]);
  async function fileChange(f?: File) {
    setFile(undefined);
    if (!f) return;
    if (
      f.size > 1048576 ||
      !["image/jpeg", "image/png", "image/webp"].includes(f.type)
    ) {
      setError("Chọn ảnh JPG, PNG hoặc WebP tối đa 1 MB.");
      return;
    }
    setFileBusy(true);
    try {
      const value = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(",")[1]);
        r.onerror = reject;
        r.readAsDataURL(f);
      });
      setFile({ name: f.name, mime: f.type, data: value });
    } catch {
      setError("Chưa thể đọc ảnh.");
    } finally {
      setFileBusy(false);
    }
  }
  function checked(schema: { safeParse: (v: unknown) => any }, value: unknown) {
    const r = schema.safeParse(value);
    if (!r.success)
      throw Error(
        r.error.issues
          .map(
            (i: { path: string[]; message: string }) =>
              `${i.path.join(".")}: ${i.message}`,
          )
          .join(" "),
      );
    return r.data;
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || fileBusy) return;
    setBusy(true);
    setError("");
    try {
      if (mode === "return") {
        const draft = {
          itemId: item,
          quantity,
          reason,
          detail: text,
          resolution,
          ...(file ? { file } : {}),
        };
        const result = await commerceRequest<{ id: string }>(
          "/buyer/cases",
          "POST",
          checked(buyerReturn, {
            requestKey: nextRequestKey(draft),
            ...draft,
          }),
        );
        request.current = "";
        lastPayload.current = "";
        location.assign(caseUrl(result.id));
      } else if (mode === "review") {
        await commerceRequest(
          "/buyer/reviews/" + item,
          "POST",
          checked(buyerReview, { version, stars, body: text }),
        );
        setNotice(
          "Đã lưu đánh giá. Mỗi dòng hàng chỉ có một đánh giá hiện hành.",
        );
        await load();
      } else if (mode === "request") {
        const draft = {
          caseId,
          action,
          message: text,
          ...(file ? { file } : {}),
        };
        await commerceRequest(
          "/buyer/cases/" + caseId + "/action",
          "POST",
          checked(buyerCaseAction, {
            requestKey: nextRequestKey(draft),
            action,
            message: text,
            ...(file ? { file } : {}),
          }),
        );
        request.current = "";
        lastPayload.current = "";
        setText("");
        setFile(undefined);
        setNotice("Đã gửi nội dung vào hồ sơ gốc.");
        await load();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa thể gửi yêu cầu.");
    } finally {
      setBusy(false);
    }
  }
  async function cancel(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await commerceRequest("/orders/" + id + "/cancel", "POST", { reason });
      setCancelling(false);
      setNotice("Đã hủy đơn; giữ tồn và voucher được xử lý trên máy chủ.");
      await load();
    } catch (e) {
      await load();
      setError(e instanceof Error ? e.message : "Chưa thể hủy đơn.");
    } finally {
      setBusy(false);
    }
  }
  async function evidence(eventId: string) {
    try {
      const blob = await commerceRequest<Blob>(
          "/buyer/evidence/" + eventId,
          "GET",
          undefined,
          true,
        ),
        url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = "chung-cu.webp";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được chứng cứ.");
    }
  }
  const selectedLine = detail?.lines.find((l) => l.id === item),
    currentReview = detail?.reviews.find((r) => r.itemId === item),
    now = detail ? Date.parse(detail.serverNow) : Date.now(),
    canReturn =
      !!detail?.returnUntil &&
      now < Date.parse(detail.returnUntil) &&
      ["delivered", "completed"].includes(detail.order.status);
  const Tag = embedded ? "section" : "main",
    Heading = embedded ? "h2" : "h1";
  const title =
    (
      {
        orders: "Đơn hàng của tôi",
        detail: "Chi tiết đơn mua",
        tracking: "Vận đơn và tiến độ",
        return: "Yêu cầu đổi/trả hoặc hoàn tiền",
        review: "Đánh giá dòng hàng",
        returns: "Yêu cầu hậu mãi",
        request: "Chi tiết hồ sơ hậu mãi",
        reviews: "Đánh giá của tôi",
      } as Record<string, string>
    )[mode] ?? "Đơn mua";
  const fileInput = (
    <label>
      {ui("Ảnh chứng cứ (tùy chọn)")}
      <FilePicker
        accept="image/jpeg,image/png,image/webp"
        disabled={busy || fileBusy}
        onChange={(e) => void fileChange(e.target.files?.[0])}
      />
      <small>
        Ảnh riêng tư · JPG/PNG/WebP tối đa 1 MB. Chỉ người tham gia được tải.
      </small>
      {fileBusy && <span role="status">{ui("Đang đọc ảnh…")}</span>}
    </label>
  );
  function CaseCard({ c }: { c: BuyerCase }) {
    return (
      <article className="ck-panel bp-case">
        <div className="bp-heading">
          <h3>
            <a href={caseUrl(c.id)}>{ui("Hồ sơ")} {c.id.slice(0, 8)}</a>
          </h3>
          <span className="ck-chip">{names[c.status] ?? c.status}</span>
        </div>
        <p>
          EN-{c.orderNumber} · {c.name} × {c.quantity} · {names[c.resolution]}
        </p>
        <p>{c.reason}</p>
        <small>
          {ui("Gửi lúc")} {date(c.createdAt)} ·{" "}
          {c.appealStatus === "open"
            ? ui("Khiếu nại đang xem xét")
            : c.appealStatus === "resolved"
              ? ui("Đã xử lý khiếu nại")
              : ""}
        </small>
        <p>
          <a href={orderUrl(c.orderId)}>{ui("Xem đơn gốc")}</a>
        </p>
      </article>
    );
  }
  return (
    <Tag
      className={`checkout ck-container buyer-purchases ${embedded ? "bp-embedded" : ""}`}
    >
      <a className="ck-back" href={mode === "orders" ? "/account" : "/orders"}>
        ← {mode === "orders" ? ui("Tài khoản") : ui("Đơn mua")}
      </a>
      <Heading>{ui(title)}</Heading>
      <button
        type="button"
        className="ck-button ck-secondary"
        disabled={loading || busy}
        onClick={() => void load()}
      >
        {ui("Cập nhật trạng thái")}
      </button>
      <p className="ck-feedback" role="status">
        {ui(notice)}
      </p>
      {error && (
        <p className="ck-alert" role="alert">
          {ui(error)}{" "}
          <button
            onClick={() => {
              setError("");
              void load();
            }}
          >
            {ui("Tải lại trạng thái")}
          </button>
        </p>
      )}
      {loading ? (
        <p role="status">{ui("Đang tải từ máy chủ…")}</p>
      ) : (
        <>
          {mode === "orders" && page && (
            <>
              <BuyerOrderFilters
                query={q}
                status={status}
                onQueryChange={setQ}
                onStatusChange={setStatus}
                onApply={(filters) => {
                  const url = "/orders?" + new URLSearchParams(filters);
                  if (onFiltersChange) onFiltersChange(url);
                  else location.assign(url);
                }}
              />
              <p role="status">{page.total} {ui("đơn phù hợp")}</p>
              {page.items.map((o) => (
                <OrderLink key={o.id} order={o} />
              ))}
              {!page.items.length && (
                <section className="ck-panel">
                  <h2>{ui("Chưa có đơn phù hợp")}</h2>
                  <a href="/orders">{ui("Bỏ bộ lọc")}</a>
                </section>
              )}
              <nav className="bp-actions" aria-label={ui("Trang đơn hàng")}>
                {Number(params.get("offset") ?? 0) > 0 && (
                  <a
                    href={
                      "/orders?" +
                      new URLSearchParams({
                        q: params.get("q") ?? "",
                        status: params.get("status") ?? "all",
                        offset: String(
                          Math.max(0, Number(params.get("offset")) - 25),
                        ),
                      })
                    }
                  >
                    {ui("Trang trước")}
                  </a>
                )}
                {page.hasMore && (
                  <a
                    href={
                      "/orders?" +
                      new URLSearchParams({
                        q: params.get("q") ?? "",
                        status: params.get("status") ?? "all",
                        offset: String(Number(params.get("offset") ?? 0) + 25),
                      })
                    }
                  >
                    {ui("Trang tiếp")}
                  </a>
                )}
              </nav>
            </>
          )}
          {detail && ["detail", "tracking"].includes(mode) && (
            <>
              <section className="ck-panel">
                <div className="bp-heading">
                  <h2>EN-{detail.order.number}</h2>
                  <span className="ck-chip">
                    {names[detail.order.status] ?? detail.order.status}
                  </span>
                </div>
                <p>
                  {detail.order.shopName} · {date(detail.order.createdAt)}
                </p>
                <p>
                  {detail.order.method === "cod"
                    ? "COD"
                    : ui("Thanh toán trực tuyến")}{" "}
                  ·{" "}
                  {names[detail.order.paymentStatus] ??
                    detail.order.paymentStatus}
                </p>
                <ul className="bp-lines">
                  {detail.order.lines.map((l) => (
                    <li key={l.id ?? l.skuId}>
                      {l.image && (
                        <img src={l.image} alt="" width={64} height={64} />
                      )}
                      <div>
                        <strong>{l.name}</strong>
                        <small>
                          SKU: {l.code ?? l.skuId}
                          {l.variant ? " · " + l.variant : ""}
                        </small>
                        <span>
                          {money(l.unitPrice)} × {l.quantity} −{" "}
                          {money(l.discount)}
                        </span>
                        <div className="bp-actions">
                          {canReturn && (
                            <a href={orderUrl(id, "return", l.id)}>
                              {ui("Yêu cầu hậu mãi")}
                            </a>
                          )}
                          {detail.lines.find((x) => x.id === l.id)
                            ?.canReview && (
                            <a href={orderUrl(id, "review", l.id)}>
                              {detail.reviews.some((r) => r.itemId === l.id)
                                ? ui("Sửa đánh giá")
                                : ui("Đánh giá")}
                            </a>
                          )}
                        </div>
                      </div>
                      <strong>
                        {money(l.unitPrice * l.quantity - l.discount)}
                      </strong>
                    </li>
                  ))}
                </ul>
                <dl className="ck-totals">
                  {[
                    ["Tiền hàng", detail.order.subtotal],
                    ["Giảm giá", -detail.order.discount],
                    ["Giao hàng", detail.order.shipping],
                    ["Phí/thuế", detail.order.extraFees],
                    ["Tổng đơn", detail.order.total],
                  ].map(([name, v]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{money(Number(v))}</dd>
                    </div>
                  ))}
                </dl>
                <p>
                  {ui("Người nhận:")} {detail.order.recipient.name} ·{" "}
                  {detail.order.recipient.phone}
                </p>
                <p>{recipientAddress(detail.order.recipient)}</p>
                {!!detail.order.policies?.length && (
                  <details>
                    <summary>{ui("Chính sách tại lúc đặt đơn")}</summary>
                    {detail.order.policies.map((p) => (
                      <article key={p.id}>
                        <h3>
                          {p.title} · v{p.version}
                        </h3>
                        <p style={{ whiteSpace: "pre-wrap" }}>{p.body}</p>
                      </article>
                    ))}
                  </details>
                )}
                {detail.order.invoice && (
                  <p>
                    {ui("Hóa đơn:")} {detail.order.invoice.name} ·{" "}
                    {detail.order.invoice.email}
                  </p>
                )}
                <p className="bp-muted">
                  Giá và tổng tiền lấy từ đơn đã đặt, không thay đổi theo danh
                  mục hiện tại.
                </p>
                {detail.canCancel &&
                  (cancelling ? (
                    <form className="bp-form" onSubmit={cancel}>
                      <label>
                        {ui("Lý do hủy")}
                        <textarea
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          minLength={3}
                          maxLength={500}
                          required
                        />
                      </label>
                      <div className="bp-actions">
                        <button className="ck-button" disabled={busy}>
                          {ui("Xác nhận hủy")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCancelling(false)}
                        >
                          {ui("Giữ đơn")}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      className="ck-button ck-secondary"
                      onClick={() => setCancelling(true)}
                    >
                      {ui("Yêu cầu hủy trước khi bàn giao")}
                    </button>
                  ))}
              </section>
              <section className="ck-panel">
                <h2>{ui("Vận đơn và tiến độ")}</h2>
                {!detail.shipments.length ? (
                  <p>
                    {detail.order.status === "cancelled"
                      ? ui("Đơn đã hủy, chưa có vận đơn.")
                      : "Đang chuẩn bị vận đơn. Thông tin sẽ xuất hiện khi được xác nhận."}
                  </p>
                ) : (
                  detail.shipments.map((s) => (
                    <article key={s.id}>
                      <h3>
                        {s.carrier} · {s.tracking ?? ui("Chưa có mã vận đơn")}
                      </h3>
                      <p>
                        {names[s.status] ?? s.status} {ui("· Cập nhật")}{" "}
                        {date(s.updatedAt)}
                      </p>
                      <p>{ui("Dự kiến:")} {date(s.eta)}</p>
                      {s.failure && (
                        <p className="ck-alert">
                          {ui("Ngoại lệ giao hàng:")} {s.failure}
                        </p>
                      )}
                      <ol>
                        {s.events.map((e, i) => (
                          <li key={i}>
                            {date(e.at)} · {names[e.status] ?? e.status}
                            {e.reason ? " · " + e.reason : ""}
                          </li>
                        ))}
                      </ol>
                    </article>
                  ))
                )}
              </section>
              <section className="ck-panel">
                <h2>{ui("Lịch sử đơn")}</h2>
                <ol>
                  {detail.events.map((e) => (
                    <li key={e.id}>
                      {date(e.at)} · {names[e.status] ?? e.status}
                      {e.reason ? " · " + e.reason : ""}
                    </li>
                  ))}
                </ol>
                {!detail.events.length && <p>{ui("Chưa có sự kiện bổ sung.")}</p>}
              </section>
              {detail.cases.map((c) => (
                <CaseCard key={c.id} c={c} />
              ))}
            </>
          )}
          {detail && ["return", "review"].includes(mode) && (
            <section className="ck-panel">
              <p>
                EN-{detail.order.number} · {detail.order.shopName}
              </p>
              <p>
                {mode === "return" ? ui("Hạn gửi yêu cầu") : ui("Hạn đánh giá")}:{" "}
                {date(
                  mode === "return" ? detail.returnUntil : detail.reviewUntil,
                )}
              </p>
              <form className="bp-form" onSubmit={submit}>
                <label>
                  {ui("Dòng hàng")}
                  <select
                    value={item}
                    onChange={(e) => {
                      setItem(e.target.value);
                      const r = detail.reviews.find(
                        (r) => r.itemId === e.target.value,
                      );
                      setStars(r?.stars ?? 0);
                      setText(r?.body ?? "");
                      setVersion(r?.version ?? 0);
                    }}
                  >
                    {detail.lines.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} · SKU {l.code}
                      </option>
                    ))}
                  </select>
                </label>
                {mode === "return" ? (
                  <>
                    <p>
                      {ui("Còn được yêu cầu:")} {selectedLine?.remaining ?? 0}/
                      {selectedLine?.quantity ?? 0}
                    </p>
                    <label>
                      {ui("Hướng giải quyết")}
                      <select
                        value={resolution}
                        onChange={(e) => setResolution(e.target.value)}
                      >
                        <option value="return">{ui("Trả hàng")}</option>
                        <option value="refund">{ui("Hoàn tiền")}</option>
                        <option value="exchange">{ui("Đổi hàng")}</option>
                      </select>
                    </label>
                    <label>
                      {ui("Số lượng")}
                      <input
                        type="number"
                        min={1}
                        max={selectedLine?.remaining ?? 0}
                        value={quantity}
                        onChange={(e) =>
                          setQuantity(
                            e.target.value === "" ? "" : e.target.valueAsNumber,
                          )
                        }
                        required
                      />
                    </label>
                    <label>
                      {ui("Lý do")}
                      <textarea
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        required
                        minLength={3}
                        maxLength={500}
                      />
                    </label>
                    <label>
                      {ui("Mô tả bổ sung")}
                      <textarea
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        maxLength={2000}
                      />
                    </label>
                    {fileInput}
                    <p className="bp-muted">
                      Hồ sơ hậu mãi và giao dịch hoàn tiền được theo dõi riêng.
                      Gửi yêu cầu chưa đồng nghĩa đã được duyệt hoặc đã hoàn
                      tiền.
                    </p>
                  </>
                ) : (
                  <>
                    <label>
                      {ui("Số sao")}
                      <select
                        value={stars}
                        onChange={(e) => setStars(Number(e.target.value))}
                        required
                      >
                        <option value={0}>{ui("Chọn số sao")}</option>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option value={n} key={n}>
                            {n} sao
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {ui("Nội dung đánh giá")}
                      <textarea
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        maxLength={3000}
                      />
                    </label>
                    {currentReview && (
                      <p>
                        Đang sửa đánh giá hiện hành · phiên bản{" "}
                        {currentReview.version}
                      </p>
                    )}
                  </>
                )}
                <button
                  className="ck-button"
                  disabled={
                    busy ||
                    fileBusy ||
                    (mode === "return"
                      ? !canReturn || !selectedLine?.remaining
                      : !selectedLine?.canReview)
                  }
                >
                  {busy
                    ? ui("Đang gửi…")
                    : mode === "return"
                      ? ui("Gửi yêu cầu hậu mãi")
                      : ui("Lưu đánh giá")}
                </button>
              </form>
            </section>
          )}
          {mode === "returns" && (
            <>
              {cases.map((c) => (
                <CaseCard key={c.id} c={c} />
              ))}
              {!cases.length && (
                <p className="ck-panel">
                  {ui("Bạn chưa có hồ sơ hậu mãi.")} <a href="/orders">{ui("Xem đơn mua")}</a>
                </p>
              )}
            </>
          )}
          {mode === "request" && selected && (
            <>
              <CaseCard c={selected} />
              <section className="ck-panel">
                <h3>{ui("Phản hồi và quyết định")}</h3>
                <p>{selected.reply ?? ui("Chưa có phản hồi từ gian hàng.")}</p>
                {selected.decisionAt && (
                  <p>
                    {ui("Quyết định")} {date(selected.decisionAt)}:{" "}
                    {selected.decisionReason}
                  </p>
                )}
                <h3>{ui("Giao dịch hoàn tiền")}</h3>
                {!selected.refunds.length ? (
                  <p>
                    Chưa tạo giao dịch hoàn tiền. Việc chấp thuận hồ sơ không
                    đồng nghĩa đã chuyển tiền.
                  </p>
                ) : (
                  selected.refunds.map((r) => (
                    <p key={r.id}>
                      {money(r.amount)} · {names[r.status] ?? r.status} ·{" "}
                      {date(r.settledAt ?? r.createdAt)}
                      {r.failure ? " · " + r.failure : ""}
                    </p>
                  ))
                )}
                <h3>{ui("Lịch sử hồ sơ")}</h3>
                <ol>
                  {selected.events.map((e) => (
                    <li key={e.id}>
                      <strong>
                        {e.actor === "buyer" ? ui("Người mua") : ui("Gian hàng")}
                      </strong>{" "}
                      · {date(e.at)}
                      <p>{e.message}</p>
                      {e.fileName && (
                        <button
                          className="ck-button ck-secondary"
                          onClick={() => void evidence(e.id)}
                        >
                          {ui("Tải ảnh chứng cứ")}
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
                {(["opened", "reviewing", "needs_info", "disputed"].includes(
                  selected.status,
                ) ||
                  (!selected.appealStatus &&
                    selected.appealUntil &&
                    Date.parse(selected.serverNow) <
                      Date.parse(selected.appealUntil))) && (
                  <form className="bp-form" onSubmit={submit}>
                    <label>
                      {ui("Thao tác")}
                      <select
                        value={action}
                        onChange={(e) => setAction(e.target.value)}
                      >
                        {[
                          "opened",
                          "reviewing",
                          "needs_info",
                          "disputed",
                        ].includes(selected.status) && (
                          <option value="supplement">{ui("Bổ sung thông tin")}</option>
                        )}
                        {!selected.appealStatus &&
                          selected.appealUntil &&
                          Date.parse(selected.serverNow) <
                            Date.parse(selected.appealUntil) && (
                            <option value="appeal">
                              {ui("Khiếu nại quyết định (hồ sơ gốc)")}
                            </option>
                          )}
                      </select>
                    </label>
                    <label>
                      {ui("Nội dung")}
                      <textarea
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        required
                        minLength={3}
                        maxLength={2000}
                      />
                    </label>
                    {fileInput}
                    <p>{ui("Hạn khiếu nại:")} {date(selected.appealUntil)}</p>
                    <button className="ck-button" disabled={busy || fileBusy}>
                      {ui("Gửi vào hồ sơ")}
                    </button>
                  </form>
                )}
              </section>
            </>
          )}
          {mode === "reviews" && (
            <>
              {reviews.map((r) => (
                <article className="ck-panel" key={r.itemId}>
                  <h3>
                    {r.name} · EN-{r.number}
                  </h3>
                  <p>
                    {r.stars} sao · {names[r.visibility] ?? r.visibility} {ui("· Cập nhật")} {date(r.updatedAt)}
                  </p>
                  <p>{r.body}</p>
                  {r.reply && <p>{ui("Gian hàng phản hồi:")} {r.reply}</p>}
                  <a href={orderUrl(r.orderId, "review", r.itemId)}>
                    {ui("Xem điều kiện / sửa đánh giá")}
                  </a>
                </article>
              ))}
              {!reviews.length && (
                <p className="ck-panel">
                  {ui("Bạn chưa gửi đánh giá.")}{" "}
                  <a href="/orders">{ui("Xem các đơn đã nhận")}</a>
                </p>
              )}
            </>
          )}
          {["returns", "reviews"].includes(mode) && (
            <nav className="bp-actions" aria-label={ui("Trang hồ sơ")}>
              <span>{meta.total} {ui("mục")}</span>
              {Number(params.get("offset") ?? 0) > 0 && (
                <a
                  href={
                    "/account?" +
                    new URLSearchParams({
                      view: mode,
                      status: params.get("status") ?? "all",
                      offset: String(
                        Math.max(0, Number(params.get("offset")) - 25),
                      ),
                    })
                  }
                >
                  {ui("Trang trước")}
                </a>
              )}
              {meta.hasMore && (
                <a
                  href={
                    "/account?" +
                    new URLSearchParams({
                      view: mode,
                      status: params.get("status") ?? "all",
                      offset: String(Number(params.get("offset") ?? 0) + 25),
                    })
                  }
                >
                  {ui("Trang tiếp")}
                </a>
              )}
            </nav>
          )}
        </>
      )}
    </Tag>
  );
}
