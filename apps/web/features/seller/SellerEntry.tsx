"use client";
import { useEffect, useState } from "react";
import type { Product } from "@/features/catalog/model";
import { sessionChanged } from "@/lib/auth/session";
import { readSellerAccess } from "./sellerAccount";
import WorkspacePage from "@/features/workspace/WorkspacePage";
import SellerDelegations from "@/features/workspace/SellerDelegations";
import Seller from "./Seller";
export default function SellerEntry(props: {
  start?: string | null;
  publish: (p: Product) => Promise<void>;
  go: (path: string) => void;
}) {
  const [incoming, setIncoming] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    setIncoming(
      q.get("section") === "helper" &&
        (q.get("incoming") === "1" || !!q.get("invite")),
    );
  }, []);
  const [access, setAccess] = useState<ReturnType<typeof readSellerAccess>>();
  useEffect(() => {
    const refresh = () => setAccess(readSellerAccess());
    refresh();
    window.addEventListener(sessionChanged, refresh);
    return () => window.removeEventListener(sessionChanged, refresh);
  }, []);
  if (incoming)
    return (
      <main className="shell">
        <SellerDelegations />
      </main>
    );
  if (access?.status === "approved")
    return (
      <Seller {...props} shopId={access.shopId} shopName={access.shopName} />
    );
  return (
    <main className="seller">
      <div className="seller-entry">
        <h1>Seller Hub</h1>
        {!access ? (
          <p role="status">Đang kiểm tra tài khoản…</p>
        ) : access.status === "guest" ? (
          <>
            <p>Đăng nhập để truy cập gian hàng của bạn.</p>
            <a
              className="seller-button seller-primary"
              href="/account?view=signin"
            >
              Đăng nhập
            </a>
            <a href="/account?view=register">Đăng ký tài khoản</a>
          </>
        ) : (
          <WorkspacePage mode="seller" />
        )}
      </div>
    </main>
  );
}
