"use client";
import { useRef, useState } from "react";
import { sellerClient, SessionError, type Snapshot } from "./client";
import styles from "./review.module.css";
const labels: Record<string, string> = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  preparing: "Đang chuẩn bị",
  cancelled: "Đã hủy",
  handed_over: "Đã bàn giao",
  in_transit: "Đang giao",
  failed: "Giao thất bại",
  returned: "Đã hoàn về",
  delivered: "Đã giao",
  completed: "Hoàn tất",
};
const money = (value: string) => BigInt(value).toLocaleString("vi-VN") + " ₫";
export default function LocalSeller() {
  const session = useRef(""),
    field = useRef<HTMLInputElement>(null),
    heading = useRef<HTMLHeadingElement>(null);
  const [data, setData] = useState<Snapshot>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  function clear() {
    session.current = "";
    setData(undefined);
    setError("");
    setNotice("");
    requestAnimationFrame(() => field.current?.focus());
  }
  async function refresh(
    action?: (api: ReturnType<typeof sellerClient>) => Promise<unknown>,
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const api = sellerClient(session.current);
      if (action) await action(api);
      const snapshot = await api.load();
      setData(snapshot);
      setNotice("Đã cập nhật dữ liệu.");
      if (!data || action)
        requestAnimationFrame(() => heading.current?.focus());
    } catch (e) {
      if (e instanceof SessionError) clear();
      setError(
        e instanceof SessionError
          ? e.message
          : "Không thể cập nhật. Kiểm tra máy chủ và tải lại.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className={styles.review}>
      <p>enab. / Seller Hub · Dữ liệu thử nghiệm</p>
      <h1 tabIndex={-1} ref={heading}>
        Quản lý đơn hàng
      </h1>
      {error && (
        <p role="alert" id="problem">
          {error}
        </p>
      )}
      <div role="status">{busy ? "Đang tải…" : notice}</div>
      {!data ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            session.current = field.current?.value.trim() ?? "";
            void refresh();
          }}
        >
          <label htmlFor="session">Mã phiên chủ cửa hàng</label>
          <input
            type="password"
            required
            id="session"
            autoComplete="off"
            ref={field}
            aria-describedby={error ? "problem" : "help"}
            aria-invalid={!!error}
          />
          <p id="help">
            Dùng mã thử nghiệm từ lệnh pnpm local:demo. Mã chỉ được giữ trong bộ
            nhớ của trang.
          </p>
          <button disabled={busy}>Kết nối</button>
        </form>
      ) : (
        <>
          <div className={styles.actions}>
            <button disabled={busy} onClick={() => void refresh()}>
              Tải lại
            </button>
            <button
              aria-pressed={data.simple}
              disabled={busy}
              onClick={() =>
                void refresh((api) => api.preference(!data.simple))
              }
            >
              Chế độ đơn giản
            </button>
            <button disabled={busy} onClick={clear}>
              Ngắt kết nối
            </button>
          </div>
          <h2>Đơn hàng · {data.orders.pending} chờ xác nhận</h2>
          {data.orders.items
            .filter(
              (o) =>
                !data.simple || ["pending", "confirmed"].includes(o.status),
            )
            .map((o) => (
              <article key={o.id}>
                <h3>{o.reference}</h3>
                <p>{labels[o.status] ?? o.status}</p>
                {["pending", "confirmed"].includes(o.status) && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void refresh((api) =>
                        api.advance(
                          o.id,
                          o.status === "pending" ? "confirm" : "prepare",
                        ),
                      )
                    }
                  >
                    {o.status === "pending" ? "Xác nhận đơn" : "Chuẩn bị đơn"}
                  </button>
                )}
              </article>
            ))}
          {!data.simple && (
            <>
              <h2>Đối soát</h2>
              <dl>
                {[
                  ["Thực nhận", data.finance.net],
                  ["Chờ chi", data.finance.pending],
                  ["Đã chi", data.finance.paid],
                  ["Lợi nhuận ước tính", data.profit.estimated_profit],
                ].map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{money(value)}</dd>
                  </div>
                ))}
              </dl>
              <h2>Hoạt động gần đây</h2>
              <p>{data.alerts.unread} thông báo chưa đọc</p>
              <p>
                Trong 25 mục mới nhất mỗi nhóm có {data.returns.length} yêu cầu
                trả hàng, {data.tickets.length} phiếu hỗ trợ và{" "}
                {data.offers.length} khuyến mại.
              </p>
            </>
          )}
        </>
      )}
    </main>
  );
}
