"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useState, useRef } from "react";
import { Trash2 } from "lucide-react";
import { type Account } from "@/lib/auth/session";
import DeviceAccounts from "@/features/account/DeviceAccounts";
import { workspaceRequest } from "@/features/workspace/api";
import { type SellerShop, sellerSubject } from "./sellerHubModel";
import s from "./seller-hub.module.css";

export function SwitchAccount({
  user,
  shop,
}: {
  user: Account;
  shop?: SellerShop;
}) {
  return (
    <section className={s.switchConfirm}>
      <DeviceAccounts
        active={user}
        subtitle={
          shop ? shop.name + " · " + sellerSubject(shop.subjectType) : undefined
        }
      />
    </section>
  );
}

type Eligibility = { blockers: string[]; revision: number; name: string };
export function CloseShop({ shop }: { shop: SellerShop }) {
  const ui = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [info, setInfo] = useState<Eligibility>();
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, editName] = useState("");
  const path = "/shops/closure?shopId=" + encodeURIComponent(shop.id);
  async function check() {
    setInfo(undefined);
    editName("");
    setBusy(true);
    fail("");
    try {
      setInfo(await workspaceRequest<Eligibility>(path));
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={s.closeShop}>
      <h2>{ui("Xóa gian hàng")}</h2>
      <p>
        {ui("Gian hàng và sản phẩm sẽ ngừng hiển thị. Hồ sơ cũ và lịch sử giao dịch được lưu trữ. Tài khoản mua hàng vẫn hoạt động.")}
      </p>
      <button
        type="button"
        className={s.danger}
        onClick={() => {
          dialog.current?.showModal();
          void check();
        }}
      >
        <Trash2 size={17} /> {ui("Kiểm tra điều kiện xóa")}
      </button>
      <dialog
        ref={dialog}
        className={s.chooser}
        aria-label={ui("Xóa gian hàng")}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          setInfo(undefined);
          editName("");
          fail("");
        }}
      >
        <div className={s.dialogHead}>
          <h2>{ui("Xóa gian hàng")}</h2>
          <button
            type="button"
            disabled={busy}
            className={s.secondary}
            onClick={() => dialog.current?.close()}
          >
            {ui("Đóng")}
          </button>
        </div>
        <div className={s.switchConfirm}>
          <strong>{info?.name || shop.name}</strong>
          {busy && (
            <p role="status">
              {info ? ui("Đang xác thực và xóa…") : ui("Đang kiểm tra điều kiện…")}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {info && !!info.blockers.length && (
            <>
              <p>{ui("Chưa thể xóa gian hàng. Bạn cần hoàn tất các việc sau.")}</p>
              <ul>
                {info.blockers.map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </ul>
              <a href="/support">{ui("Liên hệ hỗ trợ")}</a>
            </>
          )}
          {!busy && (!info || !!info.blockers.length) && (
            <button
              type="button"
              className={s.secondary}
              onClick={() => void check()}
            >
              {ui("Kiểm tra lại")}
            </button>
          )}
          {info && !info.blockers.length && (
            <form
              className={s.confirmDelete}
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy || name !== info.name) return;
                const form = e.currentTarget;
                const password = String(
                  new FormData(form).get("password") ?? "",
                );
                setBusy(true);
                fail("");
                try {
                  await workspaceRequest(path, {
                    method: "POST",
                    body: JSON.stringify({
                      revision: info.revision,
                      confirmName: name,
                      password,
                    }),
                  });
                  window.location.replace("/seller?section=onboarding");
                } catch (err) {
                  fail((err as Error).message);
                  setBusy(false);
                  form.reset();
                  editName("");
                }
              }}
            >
              <p>
                {ui("Thao tác này không thể hoàn tác. Sau khi xóa, bạn có thể đăng ký hồ sơ bán hàng mới.")}
              </p>
              <label>
                {ui("Nhập chính xác tên gian hàng")}
                <input
                  required
                  value={name}
                  onChange={(e) => editName(e.target.value)}
                  autoComplete="off"
                />
              </label>
              <label>
                {ui("Mật khẩu tài khoản")}
                <input
                  required
                  type="password"
                  name="password"
                  autoComplete="current-password"
                />
              </label>
              <label>
                <input required type="checkbox" /> {ui("Tôi hiểu gian hàng này sẽ bị xóa vĩnh viễn.")}
              </label>
              <button
                disabled={busy || name !== info.name}
                className={s.danger}
              >
                {ui("Xác nhận xóa gian hàng")}
              </button>
            </form>
          )}
        </div>
      </dialog>
    </section>
  );
}
