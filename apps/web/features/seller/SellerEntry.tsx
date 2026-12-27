"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useState } from "react";
import type { Product } from "@/features/catalog/model";
import {
  currentAccount,
  sessionChanged,
  syncAccount,
  type Account,
} from "@/lib/auth/session";
import type { WorkspaceCapabilities } from "@enab/shared/workspace";
import WorkspacePage from "@/features/workspace/WorkspacePage";
import SellerDelegations from "@/features/workspace/SellerDelegations";
import { workspaceRequest } from "@/features/workspace/api";
import { SwitchAccount } from "./SellerAccountActions";
import SellerHub from "./SellerHub";
import SellerRegistrationInfo from "@/features/workspace/SellerRegistrationInfo";
import "@/features/workspace/workspace.css";
import { sellerSection, sellerShop } from "./sellerHubModel";
import styles from "./seller-hub.module.css";
import { accountReturnTo } from "@/lib/auth/account-return";

// Resolve a restored session before deciding to send a visitor to sign-in.
// Cached/current users keep the existing scoped capability checks in SellerEntry.
function SellerSignIn({ destination }: { destination: string }) {
  const ui = useTranslation();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    setError("");
    void syncAccount()
      .then((account) => {
        if (!live || account) return;
        window.location.replace(
          "/account?" +
            new URLSearchParams({
              view: "signin",
              reason: "workspace",
              next: destination,
            }),
        );
      })
      .catch((e) => {
        if (live)
          setError(
            e instanceof Error ? e.message : "Chưa thể kiểm tra tài khoản.",
          );
      });
    return () => {
      live = false;
    };
  }, [destination, attempt]);
  return error ? (
    <section className={styles.gateCard} role="alert">
      <h1>{ui("Chưa thể kiểm tra đăng nhập")}</h1>
      <p>{error}</p>
      <button
        className={styles.primary}
        onClick={() => retry((value) => value + 1)}
      >
        {ui("Thử lại")}
      </button>
    </section>
  ) : (
    <p role="status">{ui("Đang kiểm tra tài khoản…")}</p>
  );
}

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
  const ui = useTranslation();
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
          <img src="/logo.svg" alt={ui("enab. Trang chủ")} />
        </a>
        <span>Seller Hub</span>
        <a href="/help">{ui("Trợ giúp")}</a>
      </header>
      <main>{children}</main>
    </div>
  );
  if (incoming) return gate(<SellerDelegations />);
  if (user === undefined)
    return gate(<p role="status">{ui("Đang kiểm tra tài khoản…")}</p>);
  if (!user && start === "onboarding")
    return gate(
      <div className="lam-workspace">
        <h1>{ui("Đăng ký bán hàng trên enab.")}</h1>
        <SellerRegistrationInfo />
        <section className={styles.gateCard}>
          <h2>{ui("Bắt đầu hoặc tiếp tục hồ sơ")}</h2>
          <p>{ui("Đăng nhập để mở hồ sơ đã lưu theo đúng tài khoản.")}</p>
          <a
            className={styles.primary}
            href={
              "/account?" +
              new URLSearchParams({
                view: "signin",
                reason: "workspace",
                next:
                  accountReturnTo(
                    "/seller?" +
                      new URLSearchParams({
                        ...Object.fromEntries(params),
                        section: "onboarding",
                      }),
                  ) ?? "/seller?section=onboarding",
              })
            }
          >
            {ui("Đăng nhập để tiếp tục đăng ký bán")}
          </a>
        </section>
      </div>,
    );
  if (!user)
    return gate(
      <SellerSignIn
        destination={
          accountReturnTo(
            "/seller" + (params.size ? "?" + params.toString() : ""),
          ) ?? "/seller"
        }
      />,
    );
  if (error)
    return gate(
      <section className={styles.gateCard} role="alert">
        <h1>{ui("Chưa tải được Seller Hub")}</h1>
        <p>{error}</p>
        <button
          className={styles.primary}
          onClick={() => {
            setError("");
            setRetry((v) => v + 1);
          }}
        >
          {ui("Thử lại")}
        </button>
      </section>,
    );
  if (!caps || (shop && requested === null))
    return gate(<p role="status">{ui("Đang mở gian hàng của bạn…")}</p>);
  if (!caps.shops.length && !invalid)
    return gate(
      <>
        <details className={styles.gateCard}>
          <summary>{ui("Chuyển tài khoản")}</summary>
          <SwitchAccount user={user} />
        </details>
        <WorkspacePage mode="seller" params={params} />
      </>,
    );
  return (
    <SellerHub
      key={user.id + ":" + (shop?.id ?? "invalid")}
      {...{ user, caps, shop, invalid, go, openAccess }}
      section={sellerSection(start)}
      params={params}
    />
  );
}
