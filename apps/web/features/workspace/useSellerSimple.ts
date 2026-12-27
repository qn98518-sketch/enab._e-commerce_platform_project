"use client";
import { useEffect, useRef, useState } from "react";
import { currentAccount, sessionChanged } from "@/lib/auth/session";
import { sellerToolsRequest } from "./api";
export function useSellerSimple(enabled = true) {
  const [simple, setValue] = useState(false),
    [busy, setBusy] = useState(false),
    version = useRef(0),
    working = useRef(false);
  useEffect(() => {
    if (!enabled) return;
    let live = true,
      actor = currentAccount()?.id;
    const load = () => {
      const id = currentAccount()?.id;
      if (id !== actor) {
        actor = id;
        version.current++;
        setValue(false);
        setBusy(false);
        working.current = false;
      }
      if (!id) return;
      const captured = version.current;
      void sellerToolsRequest<{ simple: boolean }>("/preferences")
        .then((v) => {
          if (
            live &&
            currentAccount()?.id === id &&
            captured === version.current
          )
            setValue(v.simple);
        })
        .catch(() => {});
    };
    load();
    const changed = () => {
      if (currentAccount()?.id !== actor) load();
    };
    window.addEventListener("seller-simple", load);
    window.addEventListener(sessionChanged, changed);
    return () => {
      window.removeEventListener("seller-simple", load);
      live = false;
      window.removeEventListener(sessionChanged, changed);
    };
  }, [enabled]);
  async function setSimple(next: boolean) {
    if (working.current) return;
    const previous = simple,
      actor = currentAccount()?.id,
      ticket = ++version.current;
    working.current = true;
    setValue(next);
    setBusy(true);
    try {
      await sellerToolsRequest("/preferences", {
        method: "PATCH",
        body: JSON.stringify({ simple: next }),
      });
      window.dispatchEvent(new Event("seller-simple"));
    } catch (e) {
      if (currentAccount()?.id === actor && ticket === version.current)
        setValue(previous);
      throw e;
    } finally {
      if (currentAccount()?.id === actor && ticket === version.current) {
        working.current = false;
        setBusy(false);
      }
    }
  }
  return { simple, busy, setSimple };
}
