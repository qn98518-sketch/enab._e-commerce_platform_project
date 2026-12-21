"use client";
import { useEffect, useState } from "react";
import type { Product } from "@/features/catalog/model";
import {
  currentAccount,
  sessionChanged,
  type Account,
} from "@/lib/auth/session";
import type { WorkspaceCapabilities } from "@enab/shared/workspace";
import WorkspacePage from "@/features/workspace/WorkspacePage";
import SellerDelegations from "@/features/workspace/SellerDelegations";
import { workspaceRequest } from "@/features/workspace/api";
import SellerHub from "./SellerHub";
import { sellerSection, sellerShop } from "./sellerHubModel";
import styles from "./seller-hub.module.css";

type Capabilities = WorkspaceCapabilities & { payoutConfigured: boolean };
export default function SellerEntry({
  start,
  params,
  go,
  replace,
  openAccess,
}: {
  start?: string | null;
  params: URLSearchParams;
  publish: (p: Product) => Promise<void>;
  go: (path: string) => void;
  replace: (path: string) => void;
  openAccess: () => void;
}) {
  const [user, setUser] = useState<Account | null>(),
    [snapshot, setSnapshot] = useState<{ actor: string; caps: Capabilities }>(),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const refresh = () => {
      const next = currentAccount();
      setUser(next);
      setSnapshot((previous) =>
        previous?.actor === next?.id ? previous : undefined,
      );
      setError("");
      setRetry((value) => value + 1);
    };
    refresh();
    window.addEventListener(sessionChanged, refresh);
    return () => window.removeEventListener(sessionChanged, refresh);
  }, []);
  useEffect(() => {
    if (!user) return;
    let live = true;
    const actor = user.id;
    void workspaceRequest<Capabilities>("/capabilities")
      .then((caps) => {
        if (live && currentAccount()?.id === actor)
          setSnapshot({ actor, caps });
      })
      .catch((e) => {
        if (live && currentAccount()?.id === actor) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [user?.id, retry]);
  const caps =
    snapshot?.actor === user?.id && currentAccount()?.id === user?.id
      ? snapshot?.caps
      : undefined;
  const requested = params.get("shopId");
  const { shop, invalid } = sellerShop(caps?.shops ?? [], requested);
  const incoming =
    params.get("section") === "helper" &&
    (params.get("incoming") === "1" || params.has("invite"));
  useEffect(() => {
    if (shop && requested === null && !incoming) {
      const next = new URLSearchParams(params);
      next.set("shopId", shop.id);
      next.set("section", sellerSection(start));
      replace("/seller?" + next.toString());
    }
  }, [shop?.id, requested, incoming, start, replace]);
  const gate = (children: React.ReactNode) => (
    <div className={styles.gate}>
      <header>
        <a href="/">
          <img src="/logo.svg" alt="enab. Trang chủ" />
        </a>
        <span>Seller Hub</span>
        <a href="/help">Trợ giúp</a>
      </header>
      <main>{children}</main>
    </div>
  );
  if (incoming) return gate(<SellerDelegations />);
  if (user === undefined)
    return gate(<p role="status">Đang kiểm tra tài khoản…</p>);
  if (!user)
    return gate(
      <section className={styles.gateCard}>
        <h1>Quản lý gian hàng trên enab.</h1>
        <p>Đăng nhập để tiếp tục công việc của bạn tại Seller Hub.</p>
        <a
          className={styles.primary}
          href={
            "/account?view=signin&next=" +
            encodeURIComponent(
              "/seller" + (params.size ? "?" + params.toString() : ""),
            )
          }
        >
          Đăng nhập
        </a>
        <a href="/account?view=register">Đăng ký tài khoản</a>
      </section>,
    );
  if (error)
    return gate(
      <section className={styles.gateCard} role="alert">
        <h1>Chưa tải được Seller Hub</h1>
        <p>{error}</p>
        <button
          className={styles.primary}
          onClick={() => {
            setError("");
            setRetry((v) => v + 1);
          }}
        >
          Thử lại
        </button>
      </section>,
    );
  if (!caps || (shop && requested === null))
    return gate(<p role="status">Đang mở gian hàng của bạn…</p>);
  if (!caps.shops.length && !invalid)
    return gate(<WorkspacePage mode="seller" params={params} />);
  return (
    <SellerHub
      key={user.id + ":" + (shop?.id ?? "invalid")}
      {...{ user, caps, shop, invalid, go, openAccess }}
      section={sellerSection(start)}
      params={params}
    />
  );
}
