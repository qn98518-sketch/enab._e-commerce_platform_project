import { useEffect, useState } from "react";
import { currentAccount } from "@/lib/auth/session";

const changed = "enab:notice-count";

export function publishNoticeCount(accountId: string, unread?: number) {
  if (accountId === currentAccount()?.id)
    window.dispatchEvent(new CustomEvent(changed, { detail: { accountId, unread } }));
}

export function onNoticeCount(receive: (count?: number) => void) {
  function update(event: Event) {
    const { accountId, unread } = (event as CustomEvent).detail;
    if (accountId === currentAccount()?.id) receive(unread);
  }
  window.addEventListener(changed, update);
  return () => window.removeEventListener(changed, update);
}

// The inbox already polls the full list. Only poll the lightweight total elsewhere.
export function useNoticeCount(inInbox: boolean) {
  const accountId = currentAccount()?.id;
  const [total, setTotal] = useState<{ owner: string; unread: number }>();
  useEffect(() => {
    if (!accountId) return;
    const owner = accountId;
    const controller = new AbortController();
    const { signal } = controller;
    let pending = false;
    let retry = false;
    function accept(unread: number) {
      if (!signal.aborted && currentAccount()?.id === accountId &&
          Number.isSafeInteger(unread) && unread >= 0) {
        setTotal({ owner, unread });
      }
    }
    async function refresh() {
      if (!accountId || inInbox || document.hidden || pending || signal.aborted) return;
      pending = true;
      try {
        const { inboxRequest } = await import("./inbox-api");
        if (signal.aborted) return;
        const result = await inboxRequest<{ unread: number }>(
          accountId, "/notifications/unread", "GET", undefined, signal,
        );
        if (!retry) accept(result.unread);
      } catch {
        // Leave the last confirmed count in place until the next refresh.
      } finally {
        pending = false;
        if (retry) {
          retry = false;
          void refresh();
        }
      }
    }
    const stop = onNoticeCount((count) => {
      if (count !== undefined) accept(count);
      else if (pending) retry = true;
      else void refresh();
    });
    if (inInbox) return stop;
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stop();
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [accountId, inInbox]);
  return total?.owner === accountId ? total?.unread : undefined;
}
