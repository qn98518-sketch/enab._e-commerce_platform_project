"use client";
import { useState, useEffect } from "react";
import { demoRequest } from "./demoApi";
import type { DemoRole } from "./demoSession";
type State = {
  visible: boolean;
  pending: boolean;
  consent: boolean;
  scope: string;
  version: string;
  document: string;
  history: {
    at: string;
    actor: string;
    label: string;
    scope: string;
    version: string;
    action: string;
    reason?: string;
    document?: string;
  }[];
};
const names: Record<string, string> = {
  consent: "Đồng ý",
  withdraw: "Rút đồng thuận",
  renew: "Nộp tài liệu mới",
  appeal: "Gửi kháng nghị",
  approve: "Duyệt mẫu",
  deny: "Từ chối mẫu",
  expire: "Mô phỏng hết hạn",
  revoke: "Thu hồi mẫu",
};
export default function SampleLabel({ role }: { role: DemoRole }) {
  const [state, set] = useState<State>(),
    [error, setError] = useState(""),
    [scope, setScope] = useState("sample-item"),
    [version, setVersion] = useState("v1"),
    [reason, setReason] = useState(""),
    [only, setOnly] = useState(false),
    [q, setQ] = useState("");
  useEffect(() => {
    let active = true;
    const refresh = () =>
      demoRequest<State>("/label-sample")
        .then((s) => {
          if (active)
            set((prev) =>
              prev && prev.history.length > s.history.length ? prev : s,
            );
        })
        .catch(() => setError("Không thể xem mẫu."));
    void refresh();
    const timer = setInterval(refresh, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  async function act(action: string) {
    try {
      set(
        await demoRequest<State>("/label-sample", {
          method: "POST",
          body: JSON.stringify({
            action,
            scope,
            version,
            label: "Sản xuất mẫu",
            reason,
            document: state?.document === "sample-A" ? "sample-B" : "sample-A",
          }),
        }),
      );
      setError("");
      setReason("");
    } catch {
      setError("Kiểm tra trạng thái và thử lại.");
    }
  }
  const button = (key: string, disabled = false) => (
    <button
      className="cta outline"
      disabled={disabled}
      onClick={() => act(key)}
    >
      {names[key]}
    </button>
  );
  const badge = state?.visible ? (
    <strong data-sample-label> · Sản xuất mẫu</strong>
  ) : null;
  return (
    <section className="shell review-workspace">
      <h1>Thử nghiệm đồng thuận nhãn</h1>
      <p>
        Chỉ dùng chứng từ giả lập A và B. Không thay đổi nhãn hay sản phẩm trên
        sàn.
      </p>
      {error && <p role="alert">{error}</p>}
      {state && (
        <>
          <div className="surface review-card">
            <p role="status">
              {state.pending ? "Đang xét" : "Không có yêu cầu chờ"} ·{" "}
              {state.visible ? "Nhãn đang hiện" : "Nhãn đang ẩn"}
            </p>
            {state.consent && (
              <p>
                Đã đồng thuận ·{" "}
                {state.scope === "shop" ? "Gian hàng mẫu" : "Túi mẫu"} ·{" "}
                {state.version}
              </p>
            )}
            {role === "seller" ? (
              <>
                <label>
                  Phạm vi
                  <select
                    value={scope}
                    onChange={(e) => setScope(e.target.value)}
                  >
                    <option value="sample-item">Túi mẫu</option>
                    <option value="shop">Gian hàng mẫu</option>
                  </select>
                </label>
                <label>
                  Phiên bản
                  <select
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                  >
                    <option>v1</option>
                    <option>v2</option>
                  </select>
                </label>
                <p>
                  Cho phép hiển thị nhãn Sản xuất mẫu trong phạm vi đã chọn.
                </p>
                <div className="review-actions">
                  {button("consent")}
                  {button("withdraw", !state.consent)}
                </div>
                <p>
                  Chứng từ tiếp theo ·{" "}
                  {state.document === "sample-A" ? "B" : "A"}
                </p>
                {button("renew", !state.consent || state.pending)}
                <label>
                  Lý do kháng nghị
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                {button(
                  "appeal",
                  !reason.trim() ||
                    !state.consent ||
                    state.pending ||
                    state.visible ||
                    !state.document,
                )}
              </>
            ) : (
              <div className="review-actions">
                {button("approve", !state.pending)}
                {button("deny", !state.pending)}
                {button("expire", !state.visible)}
                {button("revoke", !state.visible)}
              </div>
            )}
            <details>
              <summary>Lịch sử đồng thuận và xét lại</summary>
              {state.history.map((h, i) => (
                <p key={i}>
                  {names[h.action]} · {h.label} · {h.scope} · {h.version} ·{" "}
                  {h.actor} · {new Date(h.at).toLocaleString("vi-VN")}{" "}
                  {h.reason} {h.document}
                </p>
              ))}
            </details>
          </div>
          <section className="surface review-card">
            <h2>Xem trước trong mẫu</h2>
            <label>
              Tìm sản phẩm
              <input value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <label>
              <input
                type="checkbox"
                checked={only}
                onChange={(e) => setOnly(e.target.checked)}
              />
              Chỉ sản phẩm có nhãn
            </label>
            {(!only || state.visible) &&
            ("túi mẫu" + (state.visible ? " sản xuất mẫu" : "")).includes(
              q.trim().toLowerCase(),
            ) ? (
              <p>Túi mẫu{badge}</p>
            ) : (
              <p>Không có kết quả</p>
            )}
            <details>
              <summary>Chi tiết túi mẫu</summary>
              <p>Túi mẫu{badge}</p>
            </details>
          </section>
        </>
      )}
    </section>
  );
}
