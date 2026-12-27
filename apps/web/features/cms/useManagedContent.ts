"use client";
import { useEffect, useState } from "react";
import type { PublicCms } from "@enab/shared/cms";
import { remote } from "@/features/catalog/model";
export type ManagedFeed = {
  items: PublicCms[];
  managedKinds: string[];
  at: string;
};
export function useManagedContent(
  kind?: PublicCms["kind"],
  channel: PublicCms["channel"] = "marketplace",
  enabled = true,
) {
  const [feed, setFeed] = useState<ManagedFeed>({
      items: [],
      managedKinds: [],
      at: "",
    }),
    [loading, setLoading] = useState(remote),
    [error, setError] = useState("");
  useEffect(() => {
    if (!remote || !enabled) return;
    let live = true,
      flight: AbortController | undefined;
    async function refresh() {
      if (document.hidden) return;
      flight?.abort();
      const ac = new AbortController();
      flight = ac;
      const timeout = setTimeout(() => ac.abort(), 12000);
      try {
        const base = process.env.NEXT_PUBLIC_API_BASE ?? "/api/backend";
        const r = await fetch(
          base.replace(/\/$/, "") +
            "/cms/public?" +
            new URLSearchParams({ channel, ...(kind ? { kind } : {}) }),
          { cache: "no-store", signal: ac.signal },
        );
        if (!r.ok) throw Error("Chưa tải được nội dung.");
        const data = await r.json();
        if (live && !ac.signal.aborted) {
          if (!Array.isArray(data.items) || !Array.isArray(data.managedKinds))
            throw Error("Phản hồi nội dung không hợp lệ.");
          setFeed(data);
          setError("");
        }
      } catch (e) {
        if (live && flight === ac) {
          setError("Chưa tải được nội dung được quản lý.");
          setFeed((old) => ({ ...old, items: [] }));
        }
      } finally {
        clearTimeout(timeout);
        if (live && flight === ac) setLoading(false);
      }
    }
    const update = () => void refresh();
    update();
    window.addEventListener("focus", update);
    window.addEventListener("enab:cms-published", update);
    document.addEventListener("visibilitychange", update);
    const timer = setInterval(update, 60000);
    return () => {
      live = false;
      flight?.abort();
      clearInterval(timer);
      window.removeEventListener("focus", update);
      window.removeEventListener("enab:cms-published", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [kind, channel, enabled]);
  return { ...feed, loading, error };
}
