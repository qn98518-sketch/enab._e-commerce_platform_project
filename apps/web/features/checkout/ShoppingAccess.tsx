"use client";
import { useEffect, useState, type ReactNode } from "react";
import { currentAccount, syncAccount } from "@/lib/auth/session";
import { shoppingSignInUrl } from "@/lib/auth/shopping-return";
import "./checkout.css";

export default function ShoppingAccess({
  route,
  children,
}: {
  route: string;
  children: ReactNode;
}) {
  const [state, setState] = useState<
    "checking" | "allowed" | "guest" | "error"
  >(() => {
    const account = currentAccount();
    return account && Date.parse(account.expiresAt) > Date.now()
      ? "allowed"
      : "checking";
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    const verified = currentAccount();
    if (!verified || Date.parse(verified.expiresAt) <= Date.now())
      setState("checking");
    void syncAccount()
      .then((account) => {
        if (live) setState(account ? "allowed" : "guest");
      })
      .catch(() => {
        if (live) {
          const account = currentAccount();
          // Existing UI can remain mounted during a transient check failure.
          // Cart/order requests still re-check identity, permissions and prices at the API.
          setState(
            account && Date.parse(account.expiresAt) > Date.now()
              ? "allowed"
              : "error",
          );
        }
      });
    return () => {
      live = false;
    };
  }, [route, attempt]);
  if (state === "allowed" && currentAccount()) return children;
  return (
    <main className="checkout ck-container">
      <section className="ck-panel ck-empty">
        {state === "checking" ? (
          <p role="status">Đang kiểm tra đăng nhập…</p>
        ) : state === "error" ? (
          <>
            <h1>Chưa thể kiểm tra đăng nhập</h1>
            <p role="alert">Vui lòng kiểm tra kết nối rồi thử lại.</p>
            <button
              className="ck-button"
              onClick={() => setAttempt((n) => n + 1)}
            >
              Thử lại
            </button>
          </>
        ) : (
          <>
            <h1>Đăng nhập để tiếp tục mua sắm</h1>
            <p>Bạn cần đăng nhập để thêm sản phẩm vào giỏ hàng và mua hàng.</p>
            <a className="ck-button" href={shoppingSignInUrl(route)}>
              Đăng nhập để tiếp tục
            </a>
            <a className="ck-back" href="/">
              Tiếp tục xem sản phẩm
            </a>
          </>
        )}
      </section>
    </main>
  );
}
