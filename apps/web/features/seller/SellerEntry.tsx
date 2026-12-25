"use client";

import { ArrowRight, Clock3, Store } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Product } from "@/features/catalog/model";
import { updateDemoSession } from "@/lib/storage/demoStore";
import Seller from "./Seller";
import { demoSeller, readSellerAccess } from "./sellerAccount";
import { SellerApplication } from "./SellerWorkspace";

export default function SellerEntry(props: {
  start?: string | null;
  publish: (product: Product) => Promise<void>;
  go: (path: string) => void;
  openAccess?: () => void;
}) {
  const [access, setAccess] = useState<ReturnType<typeof readSellerAccess>>();
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    const refresh = () => setAccess(readSellerAccess());
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    heading.current?.focus();
  }, [access?.status]);

  function refreshAfterAction() {
    moveFocus.current = true;
    setAccess(readSellerAccess());
  }

  function signIn(email: string) {
    if (!email) return;
    try {
      updateDemoSession(email);
    } catch {
      setError("Không thể đăng nhập trên trình duyệt này. Hãy thử lại.");
      return;
    }
    setError("");
    refreshAfterAction();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    signIn(String(new FormData(event.currentTarget).get("email") ?? "").trim());
  }

  if (!access)
    return (
      <main className="seller">
        <div className="seller-entry">
          <p role="status">Đang tải Seller Hub…</p>
        </div>
      </main>
    );

  if (access.status === "approved") {
    return (
      <Seller
        key={access.shopId}
        {...props}
        shopId={access.shopId}
        shopName={demoSeller.shopName}
        focusOnMount={moveFocus.current}
      />
    );
  }

  return (
    <main className="seller">
      <div className="seller-entry">
        <div className="seller-heading">
          <div>
            <p>Seller Hub</p>
            <h1 ref={heading} tabIndex={-1}>
              {access.status === "pending"
                ? "Tiến độ hồ sơ bán hàng"
                : access.status === "eligible"
                  ? "Đăng ký gian hàng"
                  : "Điều kiện bán hàng"}
            </h1>
          </div>
        </div>
        {access.status === "guest" && (
          <>
            <section className="seller-panel seller-entry-panel">
              <h2>
                <Store size={22} aria-hidden="true" /> Ai có thể đăng ký?
              </h2>
              <ul>
                <li>Cá nhân trực tiếp bán sản phẩm.</li>
                <li>Người đại diện có căn cứ đại diện hợp pháp.</li>
                <li>Tổ chức có hồ sơ và đáp ứng điều kiện bán hàng.</li>
              </ul>
              <p>Quyền bán hàng và nhãn hòa nhập được xét riêng.</p>
            </section>
            <section className="seller-panel seller-entry-panel">
              <h2>Đăng nhập để gửi hoặc xem hồ sơ</h2>
              <p>Dùng email mẫu để trải nghiệm. Không cần mật khẩu.</p>
              <form className="seller-entry-form" onSubmit={submit}>
                <label htmlFor="seller-entry-email">Email dùng thử</label>
                <input
                  id="seller-entry-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
                <button className="seller-button seller-primary" type="submit">
                  Đăng nhập dùng thử <ArrowRight size={18} aria-hidden="true" />
                </button>
              </form>
              <button
                className="seller-button seller-secondary"
                type="button"
                onClick={() => signIn(demoSeller.email)}
              >
                Mở tài khoản mẫu Nhà Mây
              </button>
              {error && (
                <p className="seller-form-error" role="alert">
                  {error}
                </p>
              )}
            </section>
          </>
        )}
        {access.status === "eligible" && (
          <SellerApplication
            key={access.email}
            email={access.email}
            onSaved={refreshAfterAction}
          />
        )}
        {access.status === "pending" && (
          <section className="seller-panel seller-entry-panel">
            <h2>
              <Clock3 size={22} aria-hidden="true" /> Chờ xét duyệt
            </h2>
            <ol>
              <li>Đã gửi hồ sơ mẫu.</li>
              <li aria-current="step">Đang chờ xét duyệt.</li>
              <li>Mở Seller Hub sau khi hồ sơ được duyệt.</li>
            </ol>
            <p>Hồ sơ mẫu được lưu trên trình duyệt này.</p>
            <a className="seller-button seller-secondary" href="/account">
              Về tài khoản
            </a>
          </section>
        )}
      </div>
    </main>
  );
}
