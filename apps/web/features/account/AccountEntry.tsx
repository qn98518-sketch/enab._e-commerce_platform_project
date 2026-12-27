import { useTranslation } from "@/features/language/LanguageProvider";
import type { ReactNode } from "react";
import { ArrowLeft, UserRound } from "lucide-react";
import DeviceAccounts from "./DeviceAccounts";
import "./account-entry.css";

export default function AccountEntry({
  view,
  children,
}: {
  view: string;
  children?: ReactNode;
}) {
  const ui = useTranslation();
  const guest = !view;
  const title =
    (
      {
        signin: "Đăng nhập",
        register: "Đăng ký",
        recover: "Khôi phục tài khoản",
        reset: "Đặt lại mật khẩu",
      } as Record<string, string>
    )[view] ?? "Tài khoản của tôi";
  const back = (
    <a className="auth-back" href={guest ? "/" : "/account"}>
      <ArrowLeft size={18} aria-hidden="true" />
      {ui(guest ? "Trang chủ" : "Tài khoản")}
    </a>
  );
  return (
    <section
      className={`auth-page${guest ? " auth-guest" : ""}`}
      aria-labelledby="auth-title"
    >
      {guest && <div className="auth-back-row">{back}</div>}
      <div className="auth-card">
        {!guest && view !== "recover" && (
          <div className="auth-back-row">{back}</div>
        )}
        <header className="auth-heading">
          {guest && (
            <div className="auth-user-symbol">
              <UserRound size={40} strokeWidth={1.7} aria-hidden="true" />
            </div>
          )}
          <h1 id="auth-title">{ui(title)}</h1>
          {guest && (
            <>
              <p className="auth-guest-state">{ui("Bạn chưa đăng nhập")}</p>
              <p className="auth-sub">
                {ui("Đăng nhập để quản lý tài khoản và theo dõi đơn hàng.")}
              </p>
            </>
          )}
          {view === "recover" && (
            <p className="auth-sub">
              {ui("Nhập email đã đăng ký để nhận hướng dẫn khôi phục tài khoản.")}
            </p>
          )}
        </header>
        {guest ? (
          <>
            <DeviceAccounts login destination="/account" />
            <a className="auth-primary" href="/account?view=signin">
              {ui("Đăng nhập")}
            </a>
            <p className="auth-secondary">
              {ui("Chưa có tài khoản?")} <a href="/account?view=register">{ui("Đăng ký")}</a>
            </p>
          </>
        ) : (
          children
        )}
      </div>
    </section>
  );
}
