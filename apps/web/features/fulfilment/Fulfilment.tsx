"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import FilePicker from "@/features/seller/FilePicker";
import { recipientAddress } from "@enab/shared/checkout";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import type {
  ManualProof,
  ManualReviewPage,
  SellerOrder,
  SellerOrderPage,
} from "@enab/shared/fulfilment";
import {
  manualProofInput,
  manualProofDecision,
  sellerCommand,
} from "@enab/shared/fulfilment";
import {
  currentAccount,
  sessionChanged,
  syncAccount,
} from "@/lib/auth/session";
import {
  downloadManualProof,
  FulfilmentError,
  fulfilmentRequest,
  proofFile,
} from "./api";
import {
  SellerParcels,
  ShipmentReview,
} from "@/features/workspace/SellerParcels";
import "./fulfilment.css";
const money = (v: number) =>
  v.toLocaleString("vi-VN", { style: "currency", currency: "VND" });
export const orderNames: Record<string, string> = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  processing: "Đang chuẩn bị",
  shipping: "Đang giao",
  delivered: "Đã giao — chờ đối soát",
  completed: "Hoàn tất",
  cancelled: "Đã hủy",
  failed_delivery: "Giao chưa thành công",
};
const date = (v: string) => new Date(v).toLocaleString("vi-VN");
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Chưa thể tải dữ liệu.";
function Access({ children }: { children: ReactNode }) {
  const ui = useTranslation();
  const [identity, setIdentity] = useState(currentAccount()?.id),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    const changed = () => setIdentity(currentAccount()?.id);
    window.addEventListener(sessionChanged, changed);
    void syncAccount()
      .then((a) => {
        if (live) {
          setIdentity(a?.id);
          if (!a) setError("Đăng nhập để sử dụng nghiệp vụ này.");
        }
      })
      .catch((e) => {
        if (live) setError(errorText(e));
      });
    return () => {
      live = false;
      window.removeEventListener(sessionChanged, changed);
    };
  }, []);
  return identity ? (
    <div key={identity}>{children}</div>
  ) : (
    <section className="fl-panel">
      <h1>{ui("Kiểm tra tài khoản")}</h1>
      <p role="status">{error || ui("Đang kiểm tra đăng nhập…")}</p>
      {error && <a href="/account?view=signin">{ui("Đăng nhập")}</a>}
    </section>
  );
}
function usePage<T>(path: string) {
  const [data, setData] = useState<T>(),
    [error, setError] = useState(""),
    [status, setStatus] = useState(0),
    [pulse, setPulse] = useState(0);
  useEffect(() => {
    if (!path) {
      setData(undefined);
      return;
    }
    const c = new AbortController();
    setError("");
    setData(undefined);
    void fulfilmentRequest<T>(path, "GET", undefined, c.signal)
      .then((v) => {
        if (!c.signal.aborted) setData(v);
      })
      .catch((e) => {
        if (!c.signal.aborted) {
          setError(errorText(e));
          setStatus(e instanceof FulfilmentError ? e.status : 0);
        }
      });
    return () => c.abort();
  }, [path, pulse]);
  return { data, error, status, reload: () => setPulse((n) => n + 1) };
}
export function SellerOrders({
  shopId,
  summaryOnly = false,
}: {
  shopId: string;
  summaryOnly?: boolean;
}) {
  return (
    <Access>
      <SellerOrdersBody
        key={shopId}
        shopId={shopId}
        summaryOnly={summaryOnly}
      />
    </Access>
  );
}
function SellerOrdersBody({
  shopId,
  summaryOnly,
}: {
  shopId: string;
  summaryOnly: boolean;
}) {
  const ui = useTranslation();
  const [offset, setOffset] = useState(0),
    [selected, setSelected] = useState<string | null>(() =>
      new URLSearchParams(location.search).get("order"),
    );
  const params = new URLSearchParams(location.search);
  const queue =
    params.get("queue") ||
    (params.get("section") === "shipping" ? (params.get("panel")==="packing"?"packing":"delivery") : "");
  const initialQueue = [
    "awaiting",
    "pending",
    "packing",
    "delivery",
    "overdue",
  ].includes(queue)
    ? queue
    : "";
  const [filters, setFilters] = useState({
      q: "",
      status: initialQueue,
      days: initialQueue ? "0" : "7",
      from: "",
      to: "",
    }),
    [search, setSearch] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [summaryOnly]);
  const page = usePage<SellerOrderPage>(
    "/orders?shopId=" +
      encodeURIComponent(shopId) +
      "&offset=" +
      offset +
      "&" +
      new URLSearchParams(
        Object.fromEntries(Object.entries(filters).filter(([, v]) => !!v)),
      ).toString(),
  );
  const fullOrder = usePage<SellerOrder>(
    selected ? "/orders/" + encodeURIComponent(selected) : "",
  );
  const candidate =
    fullOrder.data ?? page.data?.items.find((o) => o.id === selected);
  const wrongShop = Boolean(candidate && candidate.shopId !== shopId);
  const order = wrongShop ? undefined : candidate;
  return (
    <section className="fl-workspace">
      <div className="fl-heading">
        <div>
          <h1 ref={heading} tabIndex={-1}>
            {params.get("section") === "shipping"
              ? ui("Giao nhận")
              : ui("Đơn hàng của gian hàng")}
          </h1>
          <p>Theo dõi và xử lý đơn được lưu trên hệ thống.</p>
        </div>
        <div className="fl-actions">
          <button className="fl-secondary" onClick={page.reload}>
            {ui("Tải lại")}
          </button>
          {!["shipping","orders"].includes(params.get("section")||"")&&<a href="/admin?section=fulfilment">{ui("Khu vực đối soát độc lập")}</a>}
        </div>
      </div>
      <form
        className="fl-form fl-filters"
        onSubmit={(e) => {
          e.preventDefault();
          setFilters({ ...filters, q: search });
          setOffset(0);
          setSelected(null);
        }}
      >
        <label>
          {ui("Mã đơn")}
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="EN-123"
            pattern="([Ee][Nn]-)?[0-9]*"
            maxLength={40}
          />
        </label>
        <label>
          {ui("Trạng thái")}
          <select
            value={filters.status}
            onChange={(e) => {
              setFilters({ ...filters, status: e.target.value });
              setOffset(0);
              setSelected(null);
            }}
          >
            <option value="">{ui("Tất cả")}</option>
            <option value="packing">{ui("Cần đóng gói")}</option>
            <option value="delivery">{ui("Giao nhận")}</option>
            <option value="overdue">{ui("Quá hạn")}</option>
            <option value="awaiting">{ui("Cần xử lý")}</option>
            {Object.entries(orderNames).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {ui("Khoảng ngày")}
          <select
            value={filters.days}
            onChange={(e) => {
              setFilters({
                ...filters,
                days: e.target.value,
                from: "",
                to: "",
              });
              setOffset(0);
            }}
          >
            <option value="7">{ui("7 ngày qua")}</option>
            <option value="30">{ui("30 ngày qua")}</option>
            <option value="0">{ui("Tất cả / khoảng ngày riêng")}</option>
          </select>
        </label>
        <label>
          {ui("Từ ngày")}
          <input
            type="date"
            value={filters.from}
            onChange={(e) => {
              setFilters({ ...filters, from: e.target.value, days: "0" });
              setOffset(0);
            }}
          />
        </label>
        <label>
          {ui("Đến trước ngày")}
          <input
            type="date"
            value={filters.to}
            onChange={(e) => {
              setFilters({ ...filters, to: e.target.value, days: "0" });
              setOffset(0);
            }}
          />
        </label>
        <button>{ui("Tìm đơn")}</button>
      </form>
      {fullOrder.error && (
        <p role="alert">
          {fullOrder.status === 404
            ? "Không tìm thấy đơn hàng trong phạm vi được phép xem. Hãy chọn đơn từ danh sách của gian hàng."
            : fullOrder.status === 403
              ? "Bạn không có quyền xem đơn hàng này."
              : fullOrder.error}
        </p>
      )}
      {wrongShop && (
        <p className="fl-alert" role="alert">
          Đơn hàng không thuộc gian hàng đang chọn. Về danh sách hoặc chọn đúng
          gian hàng để tiếp tục.
        </p>
      )}
      {selected && !order && !fullOrder.error && !wrongShop && (
        <p role="status">{ui("Đang tải chi tiết đơn…")}</p>
      )}
      {page.error ? (
        <div className="fl-alert" role="alert">
          {page.status === 403
            ? "Bạn không có quyền xử lý đơn của gian hàng này."
            : page.error}
          <button className="fl-secondary" onClick={page.reload}>
            {ui("Thử lại")}
          </button>
        </div>
      ) : !page.data ? (
        <div className="fl-panel" role="status">
          {ui("Đang tải đơn hàng…")}
        </div>
      ) : (
        <>
          <div className="fl-summary">
            {[
              ["Chờ xác nhận", page.data.summary.pending],
              ["Đang chuẩn bị", page.data.summary.processing],
              ["Đang giao", page.data.summary.shipping],
              ["Đã giao, chưa thu đủ COD", page.data.summary.unpaidDelivered],
            ].map(([label, value]) => (
              <article className="fl-panel" key={label}>
                <span>{ui(String(label))}</span>
                <strong>{value}</strong>
              </article>
            ))}
          </div>
          {order ? (
            <OrderDetail
              key={order.id + ":" + order.status}
              order={order}
              reload={() => {
                page.reload();
                fullOrder.reload();
              }}
              back={() => setSelected(null)}
            />
          ) : (
            <div className="fl-panel">
              <h2>{summaryOnly ? ui("Đơn hàng gần đây") : ui("Danh sách đơn hàng")}</h2>
              {page.data.items.length === 0 ? (
                <p>
                  Chưa có đơn hàng trong gian hàng này. Đơn mới sẽ xuất hiện khi
                  người mua xác nhận đặt hàng.
                </p>
              ) : (
                <ul className="fl-orders">
                  {(summaryOnly
                    ? page.data.items.slice(0, 5)
                    : page.data.items
                  ).map((o) => (
                    <li key={o.id}>
                      <div>
                        <strong>EN-{o.number}</strong>
                        <p>
                          {o.recipient.name} · {date(o.createdAt)}
                        </p>
                        <span className="fl-status-badge">
                          {orderNames[o.status] ?? o.status}
                        </span>
                        <p>
                          {o.paymentStatus === "succeeded"
                            ? ui("Đã đối soát đủ tiền")
                            : ui("Chưa xác nhận thu tiền")}
                        </p>
                      </div>
                      <div>
                        <strong>{money(o.total)}</strong>
                        <button
                          className="fl-secondary"
                          onClick={() => setSelected(o.id)}
                        >
                          {ui("Xem đơn EN-")}{o.number}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {!summaryOnly && (
                <div className="fl-actions">
                  <button
                    className="fl-secondary"
                    disabled={offset === 0}
                    onClick={() => setOffset((n) => Math.max(0, n - 25))}
                  >
                    {ui("Trang trước")}
                  </button>
                  <button
                    className="fl-secondary"
                    disabled={!page.data.hasMore}
                    onClick={() => setOffset((n) => n + 25)}
                  >
                    {ui("Trang sau")}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
function OrderDetail({
  order: o,
  reload,
  back,
}: {
  order: SellerOrder;
  reload: () => void;
  back: () => void;
}) {
  const ui = useTranslation();
  const [target, setTarget] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const pending = useRef<{ signature: string; key: string } | null>(null),
    working = useRef(false);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    detailHeading.current?.focus();
  }, []);
  const blocked = o.proofs.some((p) => p.status === "submitted");
  async function run(work: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(errorText(e));
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  async function command(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(async () => {
      const body = {
        expectedStatus: o.status,
        target,
        reason: String(f.get("reason") ?? "").trim(),
        carrier: String(f.get("carrier") ?? "").trim(),
        tracking: String(f.get("tracking") ?? "").trim(),
      };
      const signature = JSON.stringify(body);
      if (pending.current?.signature !== signature)
        pending.current = { signature, key: crypto.randomUUID() };
      const v = sellerCommand.safeParse({
        ...body,
        requestKey: pending.current!.key,
      });
      if (!v.success) throw Error(v.error.issues[0].message);
      await fulfilmentRequest(
        "/orders/" + o.id + "/transition",
        "POST",
        v.data,
      );
      pending.current = null;
      setTarget("");
      reload();
    });
  }
  return (
    <article className="fl-panel">
      <button className="fl-secondary fl-back" onClick={back}>
        {ui("Về danh sách")}
      </button>
      <div className="fl-heading">
        <h2 ref={detailHeading} tabIndex={-1}>
          {ui("Đơn EN-")}{o.number}
        </h2>
        <strong className="fl-status-badge">
          {orderNames[o.status] ?? o.status}
        </strong>
      </div>
      <p>
        {o.recipient.name} · {o.recipient.phone}
      </p>
      <p>{recipientAddress(o.recipient)}</p>
      {o.confirmBy && <p>{ui("Hạn xác nhận:")} {date(o.confirmBy)}</p>}
      {o.handoverBy && <p>{ui("Hạn bàn giao:")} {date(o.handoverBy)}</p>}
      {o.cancelReason && <p>{ui("Lý do hủy:")} {o.cancelReason}</p>}
      <ul className="fl-lines">
        {o.lines.map((l) => (
          <li key={l.skuId}>
            <span>
              {l.name}
              {l.variant ? " · " + l.variant : ""} × {l.quantity}
            </span>
            <strong>{money(l.unitPrice * l.quantity - l.discount)}</strong>
          </li>
        ))}
      </ul>
      <dl className="fl-totals">
        <div>
          <dt>{ui("Tiền hàng")}</dt>
          <dd>{money(o.subtotal)}</dd>
        </div>
        <div>
          <dt>{ui("Giảm giá")}</dt>
          <dd>−{money(o.discount)}</dd>
        </div>
        <div>
          <dt>{ui("Vận chuyển")}</dt>
          <dd>{money(o.shipping)}</dd>
        </div>
        <div>
          <dt>{ui("Thuế/phí bổ sung")}</dt>
          <dd>{money(o.extraFees)}</dd>
        </div>
        <div>
          <dt>{ui("Tổng đơn")}</dt>
          <dd>{money(o.total)}</dd>
        </div>
      </dl>
      <p>
        {o.paymentStatus === "succeeded"
          ? ui("Đã đối soát đủ tiền COD")
          : "COD chưa được xác nhận thu/đối soát đủ tiền"}
      </p>
      <SellerParcels orderId={o.id} reload={reload} />
      {o.shipments.map((p) => (
        <p key={p.id}>
          {ui("Vận chuyển:")} {p.carrier} · {p.tracking} ·{" "}
          {p.status === "delivered"
            ? ui("Đã giao")
            : p.status === "shipping"
              ? ui("Đang giao")
              : p.status}
        </p>
      ))}
      {error && (
        <p className="fl-alert" role="alert">
          {ui(error)}
        </p>
      )}
      {!target ? (
        <div className="fl-actions">
          {o.status === "pending" && (
            <button onClick={() => setTarget("confirmed")}>{ui("Xác nhận đơn")}</button>
          )}
          {o.status === "confirmed" && (
            <button onClick={() => setTarget("processing")}>
              {ui("Bắt đầu chuẩn bị")}
            </button>
          )}
          {o.status === "processing" && o.shipments.length === 0 && (
            <button onClick={() => setTarget("shipping")}>
              {ui("Bàn giao vận chuyển")}
            </button>
          )}
          {["pending", "confirmed", "processing"].includes(o.status) && (
            <button
              className="fl-secondary"
              onClick={() => setTarget("cancelled")}
            >
              {ui("Hủy đơn")}
            </button>
          )}
        </div>
      ) : (
        <form className="fl-form" onSubmit={command}>
          <h3>
            {target === "cancelled"
              ? ui("Xác nhận hủy đơn")
              : target === "shipping"
                ? ui("Thông tin bàn giao")
                : target === "confirmed"
                  ? ui("Xác nhận nhận xử lý đơn")
                  : ui("Xác nhận bắt đầu chuẩn bị")}
          </h3>
          <p>
            {ui("Đơn EN-")}{o.number} · {money(o.total)}. Hệ thống kiểm tra lại trạng
            thái trước khi lưu.
          </p>
          {target === "shipping" && (
            <>
              <label>
                {ui("Đơn vị vận chuyển")}
                <input
                  name="carrier"
                  maxLength={100}
                  required
                  disabled={busy}
                />
              </label>
              <label>
                {ui("Mã vận đơn / biên bản bàn giao")}
                <input
                  name="tracking"
                  maxLength={100}
                  required
                  disabled={busy}
                />
              </label>
              <p>
                Bàn giao toàn bộ sản phẩm trong đơn; tồn được trừ tại bước này.
              </p>
            </>
          )}
          <label>
            {target === "cancelled" ? ui("Lý do hủy") : ui("Ghi chú")}
            <input
              name="reason"
              maxLength={500}
              required={target === "cancelled"}
              disabled={busy}
            />
          </label>
          <div className="fl-actions">
            <button disabled={busy}>
              {busy ? ui("Đang lưu…") : ui("Xác nhận lưu")}
            </button>
            <button
              className="fl-secondary"
              type="button"
              disabled={busy}
              onClick={() => setTarget("")}
            >
              {ui("Quay lại")}
            </button>
          </div>
        </form>
      )}
      <section>
        <h3>{ui("Chứng từ giao hàng và COD")}</h3>
        <p>
          Gửi chứng từ để người đối soát độc lập kiểm tra. Giao hàng và thu tiền
          được xác nhận riêng.
        </p>
        {o.proofs.map((p) => (
          <ProofRecord
            key={p.id}
            proof={p}
            download={() => void run(() => downloadManualProof(p.id))}
            busy={busy}
          />
        ))}
        {["shipping", "delivered"].includes(o.status) && !blocked && (
          <ProofForm key={o.status} order={o} reload={reload} />
        )}
        {blocked && (
          <p role="status">
            Chứng từ đang chờ đối soát. Kết quả sẽ xuất hiện khi tải lại đơn.
          </p>
        )}
      </section>
    </article>
  );
}
function ProofRecord({
  proof: p,
  download,
  busy,
}: {
  proof: ManualProof;
  download: () => void;
  busy: boolean;
}) {
  const ui = useTranslation();
  return (
    <article className="fl-proof">
      <strong>
        {p.kind === "delivery"
          ? ui("Chứng từ giao hàng")
          : ui("Biên nhận/đối soát COD")}{" "}
        ·{" "}
        {p.status === "approved"
          ? ui("Đã duyệt")
          : p.status === "rejected"
            ? ui("Cần gửi lại")
            : ui("Chờ đối soát")}
      </strong>
      <p>
        {p.reference} · {date(p.occurredAt)}
        {p.amount !== null ? " · " + money(p.amount) : ""}
      </p>
      <p>{p.note}</p>
      {p.reason && <p>{ui("Kết quả:")} {p.reason}</p>}
      <button
        type="button"
        className="fl-secondary"
        onClick={download}
        disabled={busy}
      >
        {ui("Tải chứng từ")} {p.fileName}
      </button>
    </article>
  );
}
function ProofForm({
  order: o,
  reload,
}: {
  order: SellerOrder;
  reload: () => void;
}) {
  const ui = useTranslation();
  const kind = o.status === "shipping" ? "delivery" : "cod_receipt";
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const lock = useRef(false),
    pending = useRef<{ signature: string; key: string } | null>(null);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current) return;
    const f = new FormData(e.currentTarget);
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const file = f.get("file");
      if (!(file instanceof File) || !file.size)
        throw Error("Chọn tệp chứng từ.");
      const at = new Date(String(f.get("occurredAt")));
      if (!Number.isFinite(at.getTime()))
        throw Error("Nhập thời điểm chứng từ.");
      const body = {
        kind,
        amount: kind === "cod_receipt" ? o.total : null,
        reference: String(f.get("reference") ?? ""),
        occurredAt: at.toISOString(),
        note: String(f.get("note") ?? ""),
        fileName: file.name,
        mimeType: file.type,
        base64: await proofFile(file),
      };
      const signature = JSON.stringify(body);
      if (pending.current?.signature !== signature)
        pending.current = { signature, key: crypto.randomUUID() };
      const v = manualProofInput.safeParse({
        ...body,
        requestKey: pending.current!.key,
      });
      if (!v.success) throw Error(v.error.issues[0].message);
      await fulfilmentRequest("/orders/" + o.id + "/proofs", "POST", v.data);
      pending.current = null;
      reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <form className="fl-form" onSubmit={submit}>
      <h3>
        {kind === "delivery"
          ? ui("Gửi xác nhận giao hàng để đối soát")
          : "Gửi chứng từ đã nhận/đối soát đủ COD"}
      </h3>
      {kind === "cod_receipt" && (
        <p>
          {ui("Số tiền cần đối soát:")} <strong>{money(o.total)}</strong>. Chỉ gửi khi
          có chứng từ nhận đủ tiền, không dùng trạng thái giao hàng thay cho
          biên nhận tiền.
        </p>
      )}
      <label>
        {ui("Số biên bản / tham chiếu chứng từ")}
        <input name="reference" maxLength={150} required disabled={busy} />
      </label>
      <label>
        {ui("Thời điểm ghi trên chứng từ")}
        <input
          name="occurredAt"
          type="datetime-local"
          required
          disabled={busy}
        />
      </label>
      <label>
        {ui("Nội dung chứng từ")}
        <textarea name="note" maxLength={500} required disabled={busy} />
      </label>
      <label>
        Tệp chứng từ (PDF, PNG, JPEG; tối đa 2 MB)
        <FilePicker
          name="file"
          accept="application/pdf,image/png,image/jpeg"
          required
          disabled={busy}
        />
      </label>
      {error && (
        <p className="fl-alert" role="alert">
          {ui(error)}
        </p>
      )}
      <button disabled={busy}>
        {busy ? ui("Đang gửi…") : ui("Gửi chứng từ để đối soát")}
      </button>
    </form>
  );
}
export function ManualFulfilmentReview() {
  return (
    <section className="fl-container">
      <Access>
        <ReviewBody />
        <ShipmentReview />
      </Access>
    </section>
  );
}
function ReviewBody() {
  const ui = useTranslation();
  const [offset, setOffset] = useState(0);
  const page = usePage<ManualReviewPage>("/review?offset=" + offset);
  return (
    <section className="fl-workspace">
      <a href="/account">{ui("Tài khoản")}</a>
      <div className="fl-heading">
        <div>
          <h1>{ui("Đối soát giao hàng và COD")}</h1>
          <p>
            Chỉ người có quyền đối soát, độc lập với chủ shop, nhân viên, người
            mua và người nộp chứng từ mới được duyệt.
          </p>
        </div>
        <button className="fl-secondary" onClick={page.reload}>
          {ui("Tải lại")}
        </button>
      </div>
      {page.error ? (
        <div className="fl-alert" role="alert">
          {page.error}
          <button className="fl-secondary" onClick={page.reload}>
            {ui("Thử lại")}
          </button>
        </div>
      ) : !page.data ? (
        <p role="status">{ui("Đang tải hàng chờ đối soát…")}</p>
      ) : (
        <>
          {!page.data.items.length && (
            <section className="fl-panel">
              <h2>{ui("Không có chứng từ chờ bạn đối soát")}</h2>
              <p>
                Các chứng từ phù hợp với quyền và tính độc lập của bạn sẽ xuất
                hiện tại đây.
              </p>
            </section>
          )}
          {page.data.items.map((p) => (
            <ReviewItem key={p.id} item={p} reload={page.reload} />
          ))}
          <div className="fl-actions">
            <button
              className="fl-secondary"
              disabled={!offset}
              onClick={() => setOffset((n) => Math.max(0, n - 25))}
            >
              {ui("Trang trước")}
            </button>
            <button
              className="fl-secondary"
              disabled={!page.data.hasMore}
              onClick={() => setOffset((n) => n + 25)}
            >
              {ui("Trang sau")}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
function ReviewItem({
  item: p,
  reload,
}: {
  item: ManualReviewPage["items"][number];
  reload: () => void;
}) {
  const ui = useTranslation();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current) return;
    const f = new FormData(e.currentTarget),
      submitter = (e.nativeEvent as SubmitEvent).submitter;
    const decision =
      submitter instanceof HTMLButtonElement ? submitter.value : "";
    const v = manualProofDecision.safeParse({
      decision,
      reason: f.get("reason"),
    });
    if (!v.success) {
      setError(v.error.issues[0].message);
      return;
    }
    if (decision === "approved" && f.get("checked") !== "on") {
      setError("Xác nhận bạn đã kiểm tra chứng từ và tính độc lập.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await fulfilmentRequest("/proofs/" + p.id + "/decision", "POST", v.data);
      reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <article className="fl-panel">
      <h2>
        EN-{p.orderNumber} · {p.shopName}
      </h2>
      <p>
        {orderNames[p.orderStatus] ?? p.orderStatus} {ui("· Tổng đơn")} {money(p.total)}
      </p>
      <ProofRecord
        proof={p}
        busy={busy}
        download={() => {
          if (lock.current) return;
          lock.current = true;
          setBusy(true);
          setError("");
          void downloadManualProof(p.id)
            .catch((e) => setError(errorText(e)))
            .finally(() => {
              lock.current = false;
              setBusy(false);
            });
        }}
      />
      <form className="fl-form" onSubmit={submit}>
        <label>
          {ui("Lý do/kết quả đối soát")}
          <textarea name="reason" maxLength={500} required disabled={busy} />
        </label>
        <label className="fl-check">
          <input type="checkbox" name="checked" disabled={busy} />
          Tôi đã kiểm tra chứng từ và độc lập với giao dịch này.
        </label>
        <p>
          {p.kind === "delivery"
            ? "Duyệt sẽ xác nhận đã giao, chưa xác nhận thu tiền COD."
            : "Duyệt sẽ xác nhận đã đối soát đủ tiền COD và hoàn tất đơn."}
        </p>
        {error && (
          <p className="fl-alert" role="alert">
            {ui(error)}
          </p>
        )}
        <div className="fl-actions">
          <button value="approved" disabled={busy}>
            {ui("Duyệt chứng từ")}
          </button>
          <button className="fl-secondary" value="rejected" disabled={busy}>
            {ui("Từ chối, yêu cầu gửi lại")}
          </button>
        </div>
      </form>
    </article>
  );
}
