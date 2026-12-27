import { useEffect, useState } from "react";
import { publicOffersSchema } from "@enab/shared/offers";
import { read, remote, type Product } from "@/features/catalog/model";
import { vouchers, isVoucherExpired } from "@/features/checkout/vouchers";
import { offerForOne } from "@/features/discovery/offer-pricing";
import { workspaceRequest } from "@/features/workspace/api";
import { currentAccount, sessionChanged } from "@/lib/auth/session";

type Price = { code: string; price: number };
type WalletEntry = { code: string; saved: boolean; status: string };

export function useSavedPrice(
  { id, price, stock }: Product,
  available: boolean,
) {
  const [offer, setOffer] = useState<Price>();
  useEffect(() => {
    setOffer(undefined);
    if (!available) return;
    let request: AbortController | undefined;
    let timer: number;
    async function refresh() {
      request?.abort();
      clearTimeout(timer);
      const controller = new AbortController();
      request = controller;
      const { signal } = controller;
      const schedule = (delay = 60000) => {
        timer = window.setTimeout(refresh, Math.min(60000, delay));
      };
      if (!remote) {
        const codes = read<string[]>("vouchers", []);
        const active = vouchers.filter(
          (v) =>
            Array.isArray(codes) &&
            codes.includes(v.code) &&
            !isVoucherExpired(v),
        );
        const { best } = offerForOne(
          { id, price, stock },
          active.map((v) => ({
            code: v.code,
            productIds: [id],
            minSpend: v.minimum,
            percentOff: v.rate,
            maxDiscount: v.cap,
          })),
        );
        setOffer(best);
        schedule(
          Math.min(
            ...active.map((v) => Date.parse(v.expiresAt) - Date.now() + 1),
          ),
        );
        return;
      }
      const actor = currentAccount()?.id;
      setOffer(undefined);
      if (!actor) return;
      try {
        const wallet = await workspaceRequest<WalletEntry[]>(
          "/preferences/vouchers",
          { signal },
        );
        const saved = new Set(
          wallet
            .filter((v) => v.saved && v.status === "available")
            .map((v) => v.code),
        );
        if (!saved.size || signal.aborted) return;
        const response = await fetch("/api/backend/offers", {
          cache: "no-store",
          signal,
        });
        if (!response.ok) throw Error();
        const data = publicOffersSchema.parse(await response.json());
        if (signal.aborted || currentAccount()?.id !== actor) return;
        const now = Date.parse(data.serverNow);
        const active = data.vouchers.filter(
          (v) =>
            saved.has(v.code) &&
            Date.parse(v.startsAt) <= now &&
            now < Date.parse(v.endsAt) &&
            v.productIds.includes(id),
        );
        setOffer(offerForOne({ id, price, stock }, active).best);
        schedule(
          Math.min(...active.map((v) => Date.parse(v.endsAt) - now + 1)),
        );
      } catch {
        if (!signal.aborted) schedule();
      }
    }
    void refresh();
    window.addEventListener(sessionChanged, refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      request?.abort();
      clearTimeout(timer);
      window.removeEventListener(sessionChanged, refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [available, id, price, stock]);
  return available ? offer : undefined;
}
