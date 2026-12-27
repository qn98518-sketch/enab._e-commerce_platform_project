"use client";
// Adapted from Cuog 59ad6da ReviewDetails. Keep the decision bound to one revision.
import { useState, type FormEvent } from "react";
import { reviewReason } from "./review-reason";
import styles from "./admin.module.css";

export default function ReviewDetails({
  title,
  revision,
  submit,
}: {
  title: string;
  revision: number;
  submit: (body: {
    revision: number;
    action: string;
    reason: string;
  }) => Promise<void>;
}) {
  const [action, setAction] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function confirm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !action) return;
    setError("");
    try {
      const reason = reviewReason(new FormData(e.currentTarget));
      setBusy(true);
      await submit({ action, revision, reason });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className={styles.command} onSubmit={confirm}>
      <h3>
        Quyết định cho {title} · phiên bản {revision}
      </h3>
      <label className={styles.field}>
        Thao tác
        <select
          required
          disabled={busy}
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setError("");
          }}
        >
          <option value="">Chọn thao tác</option>
          <option value="approved">Duyệt</option>
          <option value="needs_info">Yêu cầu bổ sung</option>
          <option value="rejected">Từ chối</option>
        </select>
      </label>
      {action && (
        <div key={action}>
          {action === "needs_info" && (
            <label className={styles.field}>
              Mục cần chỉnh sửa / giấy tờ cụ thể
              <textarea name="missing" required maxLength={200} />
            </label>
          )}
          {action === "approved" && (
            <label className={styles.field}>
              Kết quả kiểm tra hồ sơ
              <select required name="verified" defaultValue="">
                <option value="">Chọn...</option>
                <option>Đạt</option>
                <option>Không đạt</option>
              </select>
            </label>
          )}
          <label className={styles.field}>
            Lý do / căn cứ xử lý
            <textarea
              disabled={busy}
              name="reason"
              required
              minLength={3}
              maxLength={500}
            />
          </label>
          {error && (
            <p className={styles.notice} role="alert">
              {error}
            </p>
          )}
          <button className="cta" disabled={busy}>
            {busy ? "Đang xử lý…" : "Xác nhận thao tác"}
          </button>
        </div>
      )}
    </form>
  );
}
