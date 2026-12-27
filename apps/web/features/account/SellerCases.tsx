"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  sellerCaseAction,
  type BuyerCase,
  type BuyerList,
} from "@enab/shared/buyer";
import { commerceRequest } from "@/features/checkout/commerce-api";
import "./buyer-purchases.css";
const names: Record<string, string> = {
  opened: "Mới nhận",
  reviewing: "Đang xem xét",
  needs_info: "Cần bổ sung",
  approved: "Chấp thuận",
  rejected: "Từ chối",
  received: "Đã nhận hàng trả",
  closed: "Đóng hồ sơ",
  return: "Trả hàng",
  refund: "Hoàn tiền",
  exchange: "Đổi hàng",
};
export default function SellerCases({ shopId,disputes }: { shopId: string;disputes?:boolean }) {
  const ui = useTranslation();
  const [offset, setOffset] = useState(0),
    [meta, setMeta] = useState({ total: 0, hasMore: false });
  const [items, setItems] = useState<BuyerCase[]>([]),
    [selected, setSelected] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [message, setMessage] = useState(""),
    [action, setAction] = useState("reviewing");
  const key = useRef(""),
    lastPayload = useRef(""),
    loadSeq = useRef(0);
  async function load() {
    const seq = ++loadSeq.current;
    setLoading(true);
    try {
      const r = await commerceRequest<BuyerList<BuyerCase>>(
        "/buyer/manage?" +
          new URLSearchParams({ shopId,...(disputes?{status:"disputed"}:{}), offset: String(offset) }),
      );
      if (seq !== loadSeq.current) return;
      setItems(r.items);
      setMeta(r);
      setError("");
    } catch (e) {
      if (seq === loadSeq.current)
        setError(e instanceof Error ? e.message : "Chưa thể tải hồ sơ.");
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }
  useEffect(() => {
    void load();
    return () => {
      loadSeq.current++;
    };
  }, [offset, shopId,disputes]);
  const c = items.find((c) => c.id === selected);
  const allowed =
    c?.status === "rejected" && c?.appealStatus === "open"
      ? ["approved", "rejected"]
      : c?.status === "approved"
        ? ["received", "closed"]
        : c?.status === "received"
          ? ["closed"]
          : ["opened", "reviewing", "needs_info"].includes(c?.status ?? "")
            ? ["reviewing", "needs_info", "approved", "rejected"]
            : [];
  const currentAction = allowed.includes(action) ? action : (allowed[0] ?? "");
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!c || busy) return;
    setBusy(true);
    setError("");
    try {
      const payload = {
        caseId: c.id,
        expectedStatus: c.status,
        action: currentAction,
        message,
      };
      const serialized = JSON.stringify(payload);
      if (!key.current || lastPayload.current !== serialized) {
        key.current = crypto.randomUUID();
        lastPayload.current = serialized;
      }
      const parsed = sellerCaseAction.safeParse({
        requestKey: key.current,
        expectedStatus: c.status,
        action: currentAction,
        message,
      });
      if (!parsed.success)
        throw Error("Chọn bước xử lý và nhập phản hồi 3–2000 ký tự.");
      await commerceRequest("/buyer/manage/" + c.id, "POST", parsed.data);
      key.current = "";
      lastPayload.current = "";
      setMessage("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa thể cập nhật.");
    } finally {
      setBusy(false);
    }
  }
  async function download(id: string) {
    try {
      const blob = await commerceRequest<Blob>(
          "/buyer/evidence/" + id,
          "GET",
          undefined,
          true,
        ),
        u = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = u;
      a.download = "chung-cu.webp";
      a.click();
      setTimeout(() => URL.revokeObjectURL(u), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không được tải ảnh.");
    }
  }
  return (
    <section className="buyer-purchases seller-cases">
      <h1>{ui("Xử lý hồ sơ hậu mãi")}</h1>
      <p>
        Chỉ hồ sơ của gian hàng có quyền “Phản hồi yêu cầu trả hàng”. Không tự
        xử lý đơn mua của chính mình.
      </p>
      <div className="bp-actions">
        <a href={"/seller?section=service&panel=alerts&shopId="+encodeURIComponent(shopId)}>{ui("Xem thông báo")}</a>
        <button
          className="ck-button ck-secondary"
          disabled={loading || busy}
          onClick={() => void load()}
        >
          {ui("Cập nhật hồ sơ")}
        </button>
      </div>
      {error && (
        <p role="alert" className="ck-alert">
          {ui(error)}
        </p>
      )}
      {loading ? (
        <p role="status">{ui("Đang tải…")}</p>
      ) : (
        <>
          <div className="bp-filters">
            <label>
              {ui("Hồ sơ")}
              <select
                value={selected}
                disabled={!items.length}
                onChange={(e) => {
                  setSelected(e.target.value);
                  setMessage("");
                  key.current = "";
                  const c = items.find((c) => c.id === e.target.value);
                  setAction(
                    c?.appealStatus === "open"
                      ? "approved"
                      : c?.status === "approved"
                        ? "received"
                        : c?.status === "received"
                          ? "closed"
                          : "reviewing",
                  );
                }}
              >
                <option value="">{ui("Chọn hồ sơ")}</option>
                {items.map((c) => (
                  <option value={c.id} key={c.id}>
                    EN-{c.orderNumber} · {c.name} ·{" "}
                    {names[c.status] ?? c.status}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <nav className="bp-actions">
            <span>{meta.total} {ui("hồ sơ")}</span>
            {offset > 0 && (
              <button onClick={() => setOffset(offset - 25)}>
                {ui("Trang trước")}
              </button>
            )}
            {meta.hasMore && (
              <button onClick={() => setOffset(offset + 25)}>{ui("Trang tiếp")}</button>
            )}
          </nav>
          {!items.length && (
            <section className="ck-panel seller-cases-empty">
              <h2>{ui("Chưa có hồ sơ cần xử lý")}</h2>
              <p>
                Các yêu cầu hậu mãi bạn được phân quyền xử lý sẽ xuất hiện tại
                đây.
              </p>
            </section>
          )}
          {c && (
            <article className="ck-panel">
              <h2>
                EN-{c.orderNumber} {ui("· Hồ sơ")} {c.id.slice(0, 8)}
              </h2>
              <p>
                {c.name} × {c.quantity} · {names[c.resolution] ?? c.resolution}
              </p>
              <p>{c.reason}</p>
              <p>{c.detail}</p>
              <p>
                {ui("Trạng thái:")} {names[c.status] ?? c.status}
                {c.appealStatus === "open" ? " " + ui("· Có khiếu nại cần xem xét") : ""}
              </p>
              <ol>
                {c.events.map((e) => (
                  <li key={e.id}>
                    {new Date(e.at).toLocaleString("vi-VN")} ·{" "}
                    {e.actor === "buyer" ? ui("Người mua") : ui("Gian hàng")}
                    <p>{e.message}</p>
                    {e.fileName && (
                      <button onClick={() => void download(e.id)}>
                        {ui("Tải chứng cứ riêng tư")}
                      </button>
                    )}
                  </li>
                ))}
              </ol>
              {allowed.length > 0 && (
                <form className="bp-form" onSubmit={submit}>
                  <label>
                    {ui("Bước xử lý")}
                    <select
                      value={currentAction}
                      onChange={(e) => setAction(e.target.value)}
                    >
                      {allowed.map((s) => (
                        <option value={s} key={s}>
                          {names[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {ui("Phản hồi / căn cứ quyết định")}
                    <textarea
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      required
                      minLength={3}
                      maxLength={2000}
                    />
                  </label>
                  <p>
                    Chấp thuận hồ sơ không xác nhận đã hoàn tiền. Giao dịch hoàn
                    tiền phải được đối soát riêng trên chứng từ thực tế.
                  </p>
                  <button className="ck-button" disabled={busy}>
                    {ui("Lưu bước xử lý")}
                  </button>
                </form>
              )}
            </article>
          )}
        </>
      )}
    </section>
  );
}
