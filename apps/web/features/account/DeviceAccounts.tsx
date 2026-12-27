"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useState } from "react";
import { Check, LogIn, Plus, Trash2 } from "lucide-react";
import { AvatarImage } from "./AccountAvatar";
import {
  savedAccounts,
  deviceAccountsChanged,
  selectedSlot,
  type DeviceAccount,
} from "@/lib/auth/device-accounts";
import {
  currentAccount,
  accountUpdated,
  sessionChanged,
  forgetAccount,
  switchAccount,
  type Account,
} from "@/lib/auth/session";
import styles from "./device-accounts.module.css";

export default function DeviceAccounts({
  active,
  subtitle,
  destination = "/seller",
  login = false,
}: {
  active?: Account;
  subtitle?: string;
  destination?: string;
  login?: boolean;
}) {
  const ui = useTranslation();
  const [rows, setRows] = useState<DeviceAccount[]>([]);
  const [busy, setBusy] = useState("");
  const [error, fail] = useState("");
  const [confirm, setConfirm] = useState("");
  const [now, tick] = useState(Date.now);
  const [user, setUser] = useState(active);
  useEffect(() => {
    function refresh() {
      const me = currentAccount() ?? active;
      setUser(me);
      tick(Date.now());
      setRows(
        savedAccounts().filter(
          (a) => a.slot !== selectedSlot() && a.id !== me?.id,
        ),
      );
    }
    refresh();
    const events = [
      "storage",
      "focus",
      deviceAccountsChanged,
      accountUpdated,
      sessionChanged,
    ];
    for (const e of events) window.addEventListener(e, refresh);
    const timer = setInterval(() => tick(Date.now()), 30000);
    return () => {
      clearInterval(timer);
      for (const e of events) window.removeEventListener(e, refresh);
    };
  }, [active]);
  function proceed() {
    return (
      !document.querySelector('[data-seller-unsaved="true"]') ||
      window.confirm("Bỏ thay đổi chưa lưu và chuyển tài khoản?")
    );
  }
  function add(slot?: string) {
    if (!proceed()) return;
    const params = new URLSearchParams({
      view: "signin",
      reason: "add-account",
      next: destination,
    });
    if (slot) params.set("saved", slot);
    window.location.assign("/account?" + params);
  }
  async function select(row: DeviceAccount, remove = false) {
    if (busy || (!remove && !proceed())) return;
    setBusy(row.slot);
    fail("");
    setConfirm("");
    try {
      if (remove) await forgetAccount(row.slot);
      else await switchAccount(row, destination);
    } catch (e) {
      fail(
        e instanceof Error
          ? e.message
          : "Chưa thể chuyển tài khoản. Vui lòng thử lại.",
      );
    } finally {
      setBusy("");
    }
  }
  if (login && !rows.length) return null;
  const list = (
    <div className={styles.list} aria-busy={!!busy}>
      {!login && user && (
        <div className={styles.current}>
          <AvatarImage
            className={styles.avatar}
            src={user.avatarUrl}
            fallback={user.displayName?.[0] || "E"}
          />
          <div className={styles.text}>
            <strong>{user.displayName}</strong>
            <span>{user.email}</span>
            {subtitle && <small>{subtitle}</small>}
          </div>
          <span className={styles.badge}>
            <Check size={16} /> {ui("Đang dùng")}
          </span>
        </div>
      )}
      {rows.map((row) => {
        const expired = Date.parse(row.expiresAt) <= now;
        return (
          <div key={row.slot} className={styles.row}>
            <AvatarImage
              className={styles.avatar}
              src={row.avatarUrl}
              fallback={row.displayName[0] || "E"}
            />
            <div className={styles.text}>
              <strong>{row.displayName}</strong>
              <span>{row.email}</span>
              {expired ? (
                <small>{ui("Phiên đã hết hạn")}</small>
              ) : (
                destination.startsWith("/seller") &&
                row.shopName && <small>{row.shopName}</small>
              )}
            </div>
            <div className={styles.actions}>
              <button
                type="button"
                disabled={!!busy}
                onClick={() => (expired ? add(row.slot) : void select(row))}
              >
                {busy === row.slot
                  ? ui("Đang xử lý…")
                  : expired
                    ? ui("Đăng nhập lại")
                    : ui("Chuyển")}
              </button>
              <button
                type="button"
                aria-label={ui("Gỡ") + " " + row.email + " " + ui("khỏi thiết bị")}
                disabled={!!busy}
                onClick={() => setConfirm(confirm === row.slot ? "" : row.slot)}
                title={ui("Gỡ khỏi thiết bị")}
              >
                <Trash2 size={17} />
              </button>
            </div>
            {confirm === row.slot && (
              <div className={styles.confirm}>
                <p>
                  {ui("Đăng xuất")} {row.email} {ui("trên trình duyệt này? Dữ liệu tài khoản vẫn được giữ nguyên.")}
                </p>
                <button type="button" onClick={() => setConfirm("")}>
                  {ui("Hủy")}
                </button>
                <button type="button" onClick={() => void select(row, true)}>
                  {ui("Gỡ khỏi thiết bị")}
                </button>
              </div>
            )}
          </div>
        );
      })}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {!login && (
        <>
          <button
            type="button"
            className={styles.add}
            disabled={!!busy}
            onClick={() => add()}
          >
            <Plus size={18} />
            {ui("Thêm tài khoản")}
          </button>
          <p className={styles.note}>
            {ui("Đăng nhập một lần cho mỗi tài khoản. Bạn có thể chuyển nhanh khi phiên còn hiệu lực. Chỉ thêm tài khoản trên thiết bị riêng.")}
          </p>
        </>
      )}
    </div>
  );
  return login ? (
    <details className={styles.saved}>
      <summary>
        <LogIn size={17} /> {ui("Tài khoản trên thiết bị này (")}{rows.length})
      </summary>
      {list}
    </details>
  ) : (
    list
  );
}
