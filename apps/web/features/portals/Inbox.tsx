"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Bell,
  MessageCircle,
  Search,
  Send,
  Store,
} from "lucide-react";
import type {
  Conversation,
  ConversationPage,
  InboxMessage,
  MessageHistory,
  NoticePage,
} from "@enab/shared/inbox";
import { inboxId } from "@enab/shared/inbox";
import {
  currentAccount,
  sessionChanged,
  syncAccount,
} from "@/lib/auth/session";
import type { Product } from "@/features/catalog/model";
import { resolveShop } from "@/features/catalog/shops";
import EmptyState from "@/features/marketplace/EmptyState";
import { Heading, type Go } from "./PortalUI";
import { InboxError, inboxRequest } from "./inbox-api";
import { sellerToolsRequest } from "@/features/workspace/api";
import { publishNoticeCount } from "./notice-count";
import { inboxCache } from "./inbox-cache";
import { AvatarImage } from "@/features/account/AccountAvatar";
import "./inbox.css";

const replies = [
  "Sản phẩm còn hàng không?",
  "Khi nào có thể giao?",
  "Cảm ơn shop!",
];
const time = (v: string | null) =>
  v
    ? new Date(v).toLocaleString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Chưa thể tải dữ liệu. Vui lòng thử lại.";
const mergeMessages = (old: InboxMessage[], next: InboxMessage[]) =>
  [...new Map([...old, ...next].map((m) => [m.id, m])).values()].sort(
    (a, b) => a.sequence - b.sequence,
  );

// Short polling works on Vercel serverless without a persistent Socket.IO server.
// Stop background requests while hidden; never persist private inbox state locally.
function usePolling<T>(
  load: (signal: AbortSignal) => Promise<T>,
  key: string,
  merge?: (old: T, next: T) => T,
) {
  const loader = useRef(load),
    reducer = useRef(merge);
  loader.current = load;
  reducer.current = merge;
  const [state, setState] = useState<{
    key: string;
    data?: T;
    error: string;
    loading: boolean;
  }>(() => ({
    key,
    data: inboxCache.get<T>(key),
    error: "",
    loading: Boolean(key),
  }));
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true,
      busy = false,
      failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    async function tick() {
      if (!key || busy || document.hidden) return;
      busy = true;
      try {
        const ticket = inboxCache.generation;
        const next = await loader.current(controller.signal);
        failures = 0;
        if (live && ticket === inboxCache.generation)
          setState((old) => {
            const data =
              old.key === key && old.data && reducer.current
                ? reducer.current(old.data, next)
                : next;
            inboxCache.set(key, data, ticket);
            return {
              key,
              data,
              error: "",
              loading: false,
            };
          });
      } catch (e) {
        if (controller.signal.aborted) return;
        failures++;
        if (e instanceof InboxError && [401, 403, 404].includes(e.status))
          inboxCache.delete(key);
        if (live)
          setState((old) => ({
            key,
            data:
              e instanceof InboxError && [401, 403, 404].includes(e.status)
                ? undefined
                : old.key === key
                  ? old.data
                  : inboxCache.get<T>(key),
            error: errorText(e),
            loading: false,
          }));
      } finally {
        busy = false;
        if (live)
          timer = setTimeout(
            () => void tick(),
            Math.min(10_000 * 2 ** failures, 60_000),
          );
      }
    }
    void tick();
    const focus = () => {
      if (!document.hidden) {
        clearTimeout(timer);
        void tick();
      }
    };
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", focus);
    return () => {
      live = false;
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [key, attempt]);
  return {
    data: key
      ? state.key === key
        ? state.data
        : inboxCache.get<T>(key)
      : undefined,
    error: state.key === key ? state.error : "",
    loading: Boolean(key) && (state.key !== key || state.loading),
    reload: () => {
      setState((old) => ({ ...old, error: "", loading: true }));
      retry((v) => v + 1);
    },
    update: (change: (old: T) => T) =>
      setState((old) => {
        const previous = old.key === key ? old.data : inboxCache.get<T>(key);
        if (!previous) return old;
        const data = change(previous);
        inboxCache.set(key, data);
        return { ...old, key, data };
      }),
  };
}

function InboxSkeleton() {
  const ui = useTranslation();
  return (
    <section
      className="pt-card pt-inbox pt-inbox-loading"
      role="status"
      aria-label={ui("Đang tải tin nhắn")}
    >
      <span className="pt-sr-only">{ui("Đang tải tin nhắn…")}</span>
      <div className="pt-loading-sidebar" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="pt-loading-thread">
            <span />
            <div>
              <i />
              <i />
            </div>
          </div>
        ))}
      </div>
      <div className="pt-loading-chat" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    </section>
  );
}

export default function Inbox(props: {
  go: Go;
  products: Product[];
  params: URLSearchParams;
  embedded?: boolean;
}) {
  const ui = useTranslation();
  const [identity, setIdentity] = useState<string | null | undefined>(() => {
    const verified = currentAccount();
    return verified && Date.parse(verified.expiresAt) > Date.now()
      ? verified.id
      : undefined;
  });
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    const changed = () => {
      if (live) setIdentity(currentAccount()?.id ?? null);
    };
    window.addEventListener(sessionChanged, changed);
    // Retire old demo state instead of importing fabricated messages into Supabase.
    try {
      localStorage.removeItem("enab-inbox-v1");
      localStorage.removeItem("enab-notice-reads-v1");
    } catch {}
    setError("");
    void syncAccount()
      .then((a) => {
        if (live) setIdentity(a?.id ?? null);
      })
      .catch((e) => {
        if (live) setError(errorText(e));
      });
    return () => {
      live = false;
      window.removeEventListener(sessionChanged, changed);
    };
  }, [attempt]);
  if (identity && currentAccount()?.id === identity)
    return <CloudInbox key={identity} {...props} accountId={identity} />;
  if (error)
    return (
      <EmptyState
        title={ui("Chưa thể kiểm tra tài khoản")}
        description={error}
        icon={MessageCircle}
        actions={[{ label: "Thử lại", onClick: () => retry((v) => v + 1) }]}
      />
    );
  if (identity === undefined)
    return (
      <>
        {!props.embedded && <Heading
          title={ui("Tin nhắn")}
          description="Trao đổi trực tiếp với gian hàng của bạn."
          go={props.go}
        />}
        <InboxSkeleton />
      </>
    );
  return (
    <EmptyState
      title={ui("Đăng nhập để xem tin nhắn và thông báo")}
      description={ui("Các cuộc trò chuyện và thông báo được lưu riêng cho tài khoản của bạn.")}
      icon={MessageCircle}
      actions={[
        { label: "Đăng nhập", onClick: () => props.go("/account?view=signin") },
        { label: "Khám phá gian hàng", onClick: () => props.go("/stores") },
      ]}
    />
  );
}

function CloudInbox({
  embedded,
  accountId,
  go,
  products,
  params,
}: {
  accountId: string;
  go: Go;
  products: Product[];
  params: URLSearchParams;
  embedded?: boolean;
}) {
  const ui = useTranslation();
  const notifications = params.get("tab") === "notifications";
  const requested = params.get("conversation");
  const targetShop =
    params.get("shopId") ||
    resolveShop(products, params.get("shop") ?? "") ||
    null;
  const product = products.find(
    (p) => p.id === params.get("product") && p.shopId === targetShop,
  );
  const skuId = product?.skuId;
  const orderId = params.get("order");
  // This shop list comes from the server-verified account; the API still enforces ownership.
  const ownShop =
    !!targetShop && !!currentAccount()?.shops.some((s) => s.id === targetShop);
  const [active, setActive] = useState<string | null>(
    requested && inboxId.safeParse(requested).success ? requested : null,
  );
  const [pages, setPages] = useState(1),
    [noticePages, setNoticePages] = useState(1);
  const [query, setQuery] = useState(""),
    [draft, setDraft] = useState("");
  const [mobileOpen, setMobileOpen] = useState(!!requested || !!targetShop);
  const [sending, setSending] = useState(false),
    [actionError, setActionError] = useState("");
  const [opening, setOpening] = useState(false),
    [openAttempt, retryOpen] = useState(0);
  const [openError, setOpenError] = useState<InboxError | null>(null);
  const [readPulse, setReadPulse] = useState(0),
    [reading, setReading] = useState(false);
  const [olderBusy, setOlderBusy] = useState(false);
  const pending = useRef<{ id: string; body: string; key: string } | null>(
    null,
  );
  const activeRef = useRef(active);
  activeRef.current = active;
  const composer = useRef<HTMLInputElement>(null),
    log = useRef<HTMLDivElement>(null);
  const req = <T,>(
    path: string,
    method = "GET",
    body?: unknown,
    signal?: AbortSignal,
  ) => inboxRequest<T>(accountId, path, method, body, signal);
  const threads = usePolling(
    async (signal) => {
      const chunks = await Promise.all(
        Array.from({ length: pages }, (_, n) =>
          req<ConversationPage>(
            `/conversations?offset=${n * 50}`,
            "GET",
            undefined,
            signal,
          ),
        ),
      );
      const seen = new Set<string>();
      const items = chunks
        .flatMap((p) => p.items)
        .filter((item) => !seen.has(item.id) && (seen.add(item.id), true));
      return {
        items,
        hasMore: chunks.at(-1)!.hasMore,
      };
    },
    accountId + ":threads:" + pages,
  );
  const notices = usePolling(
    async (signal) => {
      const chunks = await Promise.all(
        Array.from({ length: noticePages }, (_, n) =>
          req<NoticePage>(
            `/notifications?offset=${n * 50}`,
            "GET",
            undefined,
            signal,
          ),
        ),
      );
      const seen = new Set<string>();
      const items = chunks
        .flatMap((p) => p.items)
        .filter((item) => !seen.has(item.id) && (seen.add(item.id), true));
      return {
        ...chunks[0],
        items,
        hasMore: chunks.at(-1)!.hasMore,
      };
    },
    accountId + ":notices:" + noticePages,
  );
  const history = usePolling(
    (signal) =>
      req<MessageHistory>(
        `/conversations/${active}/messages`,
        "GET",
        undefined,
        signal,
      ),
    active && !notifications ? accountId + ":" + active : "",
    (old, next) => {
      const previous = old.items.at(-1)?.sequence ?? 0;
      // If a burst exceeds one page, keep a contiguous latest window and let
      // pagination fetch earlier messages instead of silently leaving a gap.
      if (previous && (next.items[0]?.sequence ?? 0) > previous + 1)
        return next;
      return {
        ...next,
        hasMore: old.items.length ? old.hasMore : next.hasMore,
        items: mergeMessages(old.items, next.items),
      };
    },
  );
  const chat = history.data?.conversation;
  const [shopReplies, setShopReplies] = useState<
    { id: string; title: string; body: string }[]
  >([]);
  useEffect(() => {
    let live = true;
    setShopReplies([]);
    if (chat?.side === "shop")
      void sellerToolsRequest<{
        items: { id: string; title: string; body: string }[];
      }>("/templates?shopId=" + chat.shopId)
        .then((v) => {
          if (live) setShopReplies(v.items);
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [accountId, chat?.side, chat?.shopId]);

  const selectedThread = threads.data?.items.find((item) => item.id === active);
  const unread = notices.data?.unread ?? 0;
  useEffect(() => {
    if (notices.data && !notices.loading && !notices.error)
      publishNoticeCount(accountId, notices.data.unread);
  }, [accountId, notices.data, notices.loading, notices.error]);
  const lastSequence = history.data?.items.at(-1)?.sequence ?? 0;

  useEffect(() => {
    if (requested && inboxId.safeParse(requested).success) {
      setActive(requested);
      setMobileOpen(true);
    }
  }, [requested]);
  useEffect(() => {
    if (!active && !requested && !targetShop && threads.data?.items[0])
      setActive(threads.data.items[0].id);
  }, [active, requested, targetShop, threads.data]);
  useEffect(() => {
    let live = true;
    setOpening(false);
    setOpenError(null);
    if (!targetShop || ownShop || notifications) return;
    setOpening(true);
    setActionError("");
    if (
      !inboxId.safeParse(targetShop).success ||
      (orderId && !inboxId.safeParse(orderId).success)
    ) {
      setActionError("Liên kết gian hàng hoặc đơn hàng không hợp lệ.");
      setOpening(false);
      return;
    }
    void req<Conversation>("/conversations", "POST", {
      shopId: targetShop,
      ...(skuId ? { skuId } : {}),
      ...(orderId ? { orderId } : {}),
    })
      .then((c) => {
        if (live) {
          setActive(c.id);
          setMobileOpen(true);
          threads.reload();
        }
      })
      .catch((e) => {
        if (!live) return;
        if (
          e instanceof InboxError &&
          ((e.status === 403 && e.code === "INBOX_OWN_SHOP") ||
            (e.status === 404 && e.code === "INBOX_SHOP_UNAVAILABLE"))
        )
          setOpenError(e);
        else setActionError(errorText(e));
      })
      .finally(() => {
        if (live) setOpening(false);
      });
    return () => {
      live = false;
    };
    // Request intent is stable across polling renders; no automatic duplicate opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    accountId,
    targetShop,
    skuId,
    orderId,
    ownShop,
    notifications,
    openAttempt,
  ]);
  useEffect(() => {
    setDraft("");
    setActionError("");
  }, [active]);
  useEffect(() => {
    const pulse = () => {
      if (!document.hidden) setReadPulse((n) => n + 1);
    };
    document.addEventListener("visibilitychange", pulse);
    window.addEventListener("focus", pulse);
    return () => {
      document.removeEventListener("visibilitychange", pulse);
      window.removeEventListener("focus", pulse);
    };
  }, []);
  useEffect(() => {
    let live = true;
    if (
      !active ||
      !lastSequence ||
      notifications ||
      document.hidden ||
      !history.data
    )
      return;
    void req(`/conversations/${active}/read`, "PATCH", {
      throughSequence: lastSequence,
    })
      .then(() => {
        publishNoticeCount(accountId);
        if (live) {
          threads.reload();
          notices.reload();
        }
      })
      .catch((e) => {
        if (live) setActionError(errorText(e));
      });
    return () => {
      live = false;
    };
    // Read only through the actual message snapshot, never through a wall-clock time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, active, lastSequence, notifications, readPulse]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [active, lastSequence]);

  function select(id: string) {
    setActive(id);
    setMobileOpen(true);
    if (targetShop || requested || notifications)
      go("/messages?conversation=" + encodeURIComponent(id));
  }
  async function send(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim(),
      id = active;
    if (!id || !body || sending) return;
    if (
      !pending.current ||
      pending.current.id !== id ||
      pending.current.body !== body
    )
      pending.current = { id, body, key: crypto.randomUUID() };
    setSending(true);
    setActionError("");
    try {
      const sent = await req<InboxMessage>(
        `/conversations/${id}/messages`,
        "POST",
        {
          body,
          clientKey: pending.current.key,
        },
      );
      pending.current = null;
      if (activeRef.current === id) {
        setDraft("");
        history.update((old) => ({
          ...old,
          items: mergeMessages(old.items, [sent]),
        }));
        history.reload();
        composer.current?.focus();
      }
      threads.reload();
      notices.reload();
    } catch (e) {
      if (activeRef.current === id) setActionError(errorText(e));
    } finally {
      setSending(false);
    }
  }
  async function older() {
    if (!active || !history.data?.items[0] || olderBusy) return;
    const id = active;
    setOlderBusy(true);
    const list = log.current,
      top = list?.scrollTop ?? 0,
      height = list?.scrollHeight ?? 0;
    try {
      const result = await req<MessageHistory>(
        `/conversations/${id}/messages?before=${history.data.items[0].sequence}`,
      );
      if (activeRef.current === id) {
        history.update((old) => ({
          ...old,
          items: mergeMessages(result.items, old.items),
          hasMore: result.hasMore,
        }));
        requestAnimationFrame(() => {
          if (list) list.scrollTop = top + list.scrollHeight - height;
        });
      }
    } catch (e) {
      if (activeRef.current === id) setActionError(errorText(e));
    } finally {
      setOlderBusy(false);
    }
  }
  async function readNotices(id?: string) {
    if (reading || !notices.data) return;
    setReading(true);
    setActionError("");
    try {
      await req(
        id ? `/notifications/${id}/read` : "/notifications/read",
        "PATCH",
        id ? {} : { through: notices.data.through },
      );
      publishNoticeCount(accountId);
      notices.reload();
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setReading(false);
    }
  }
  const filtered =
    threads.data?.items.filter((t) =>
      t.name
        .toLocaleLowerCase("vi")
        .includes(query.trim().toLocaleLowerCase("vi")),
    ) ?? [];
  const error = actionError || threads.error || notices.error || history.error;
  const ownShopNotice = ownShop || openError?.code === "INBOX_OWN_SHOP";
  const openNotice =
    ownShopNotice || openError?.code === "INBOX_SHOP_UNAVAILABLE";
  return (
    <>
      {!embedded && <Heading
        title={notifications ? ui("Thông báo") : ui("Tin nhắn")}
        description={
          notifications
            ? "Theo dõi các cập nhật dành cho tài khoản của bạn."
            : "Trao đổi trực tiếp với gian hàng và theo dõi các cuộc trò chuyện của bạn."
        }
        go={go}
        action={
          <button
            className="pt-button pt-outline"
            onClick={() =>
              go(notifications ? "/messages" : "/messages?tab=notifications")
            }
          >
            {notifications ? <MessageCircle size={18} /> : <Bell size={18} />}{" "}
            {notifications ? ui("Tin nhắn") : ui("Thông báo")}
            {!notifications && unread > 0 && (
              <span className="pt-count">{unread}</span>
            )}
          </button>
        }
      />}
      {error && (
        <div className="pt-cloud-error" role="alert">
          <p>{error}</p>
          <button
            className="pt-button pt-outline"
            onClick={() => {
              setActionError("");
              threads.reload();
              notices.reload();
              history.reload();
              if (targetShop) retryOpen((n) => n + 1);
            }}
          >
            {ui("Thử lại")}
          </button>
        </div>
      )}
      {notifications ? (
        <section className="pt-card pt-notice-list" aria-label={ui("Thông báo")}>
          <div className="pt-section-top">
            <h2>{ui("Cập nhật gần đây")}{unread > 0 && <span className="pt-count">{unread} {ui("chưa đọc")}</span>}</h2>
            {embedded && (
              <button className="pt-button pt-outline" onClick={() => go("/messages")}>
                <MessageCircle size={17} /> {ui("Tin nhắn")}
              </button>
            )}
            <button
              className="pt-button pt-outline"
              disabled={!unread || reading}
              onClick={() => void readNotices()}
            >
              {ui("Đánh dấu đã đọc tất cả")}
            </button>
          </div>
          {!notices.data && !notices.error && (
            <p role="status">{ui("Đang tải thông báo…")}</p>
          )}
          {notices.data?.items.map((n) => (
            <button
              className="pt-notice"
              key={n.id}
              disabled={reading}
              onClick={() => {
                if (n.workspacePath) go(n.workspacePath);
                else if (n.sharedInviteId)
                  go("/shared?invite=" + encodeURIComponent(n.sharedInviteId));
                else if (n.conversationId) select(n.conversationId);
                else if (n.orderId)
                  go(n.seller ? "/seller?section=orders" : "/orders");
                void readNotices(n.id);
              }}
            >
              <span className="pt-icon-tile">
                {n.conversationId ? (
                  <MessageCircle size={20} />
                ) : (
                  <Bell size={20} />
                )}
              </span>
              <span>
                <strong>{n.title}</strong>
                <small>{n.body}</small>
              </span>
              <span className="pt-notice-time">
                {!n.readAt && <span className="pt-count">{ui("Mới")}</span>}
                <time dateTime={n.createdAt}>{time(n.createdAt)}</time>
              </span>
            </button>
          ))}
          {notices.data?.items.length === 0 && !notices.error && (
            <EmptyState
              title={ui("Bạn chưa có thông báo")}
              description="Các cập nhật mới sẽ xuất hiện tại đây khi có hoạt động liên quan đến tài khoản."
              icon={Bell}
            />
          )}
          {notices.data?.hasMore && (
            <button
              className="pt-button pt-outline"
              onClick={() => setNoticePages((n) => n + 1)}
            >
              {ui("Tải thêm thông báo")}
            </button>
          )}
        </section>
      ) : (
        <>
          {openNotice && (
            <EmptyState
              title={
                ownShopNotice
                  ? ui("Đây là gian hàng của bạn")
                  : "Gian hàng chưa sẵn sàng nhận tin nhắn"
              }
              description={
                ownShopNotice
                  ? "Bạn không cần tạo cuộc trò chuyện với chính mình. Mở hộp thư để xem và trả lời tin nhắn từ khách hàng."
                  : "Gian hàng này không còn khả dụng để bắt đầu trao đổi. Bạn có thể chọn gian hàng khác hoặc quay lại các cuộc trò chuyện đã có."
              }
              icon={Store}
              actions={[
                { label: "Mở hộp thư", onClick: () => go("/messages") },
                { label: "Khám phá gian hàng", onClick: () => go("/stores") },
              ]}
            />
          )}
          {opening && <p role="status">{ui("Đang mở cuộc trò chuyện…")}</p>}
          {!threads.data && !threads.error ? (
            <InboxSkeleton />
          ) : openNotice &&
            !active &&
            threads.data?.items.length === 0 ? null : threads.data?.items
              .length === 0 &&
            !active &&
            !opening &&
            !error ? (
            <EmptyState
              title={ui("Chưa có cuộc trò chuyện")}
              description="Mở một gian hàng hoặc sản phẩm và chọn nhắn tin để bắt đầu trao đổi."
              icon={MessageCircle}
              actions={[
                { label: "Khám phá gian hàng", onClick: () => go("/stores") },
              ]}
            />
          ) : (
            <div
              className={`pt-card pt-inbox ${mobileOpen ? "pt-chat-open" : ""}`}
            >
              <aside
                className="pt-chat-sidebar"
                aria-label={ui("Danh sách hội thoại")}
              >
                <div className="pt-chat-search">
                  <h2>{ui("Hội thoại")}</h2>
                  <label htmlFor="pt-chat-query" className="pt-sr-only">
                    {ui("Tìm cuộc trò chuyện")}
                  </label>
                  <div className="pt-search">
                    <Search size={18} />
                    <input
                      id="pt-chat-query"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={ui("Tìm cuộc trò chuyện")}
                    />
                  </div>
                </div>
                {filtered.map((t) => (
                  <button
                    className={`pt-thread ${active === t.id ? "pt-thread-current" : ""}`}
                    key={t.id}
                    aria-current={active === t.id ? "true" : undefined}
                    onClick={() => select(t.id)}
                  >
                    <AvatarImage
                      src={t.avatarUrl}
                      className="pt-avatar pt-mint pt-chat-avatar"
                      fallback={t.name.charAt(0).toUpperCase()}
                    />
                    <span className="pt-thread-copy">
                      <strong>{t.name}</strong>
                      <small>{t.lastBody ?? ui("Bắt đầu cuộc trò chuyện")}</small>
                    </span>
                    <span className="pt-thread-meta">
                      <time>{time(t.lastAt)}</time>
                      {t.unread > 0 && (
                        <span
                          className="pt-count"
                          aria-label={`${t.unread} tin nhắn chưa đọc`}
                        >
                          {t.unread}
                        </span>
                      )}
                    </span>
                  </button>
                ))}
                {threads.data && !filtered.length && (
                  <p className="pt-empty">
                    {query
                      ? "Không tìm thấy cuộc trò chuyện phù hợp."
                      : ui("Chưa có hội thoại.")}
                  </p>
                )}
                {threads.data?.hasMore && (
                  <button
                    className="pt-button pt-outline"
                    onClick={() => setPages((n) => n + 1)}
                  >
                    {ui("Tải thêm hội thoại")}
                  </button>
                )}
              </aside>
              <section
                className="pt-chat"
                aria-label={
                  chat ? `Hội thoại với ${chat.name}` : ui("Nội dung hội thoại")
                }
              >
                <header className="pt-chat-head">
                  <button
                    className="pt-icon-button pt-chat-back"
                    aria-label={ui("Danh sách hội thoại")}
                    onClick={() => setMobileOpen(false)}
                  >
                    <ArrowLeft size={20} />
                  </button>
                  <AvatarImage
                    src={(chat ?? selectedThread)?.avatarUrl}
                    className="pt-avatar pt-mint pt-chat-avatar"
                    fallback={
                      (chat ?? selectedThread)?.name.charAt(0).toUpperCase() ??
                      ""
                    }
                  />
                  <div>
                    <h2>
                      {chat?.name ??
                        selectedThread?.name ??
                        ui("Chọn cuộc trò chuyện")}
                    </h2>
                    {chat && (
                      <small>
                        <Store size={14} />
                        {chat.side === "buyer" ? ui("Gian hàng") : ui("Khách hàng")}
                      </small>
                    )}
                  </div>
                </header>
                {chat?.productName && (
                  <div className="pt-chat-product">
                    <div>
                      <small>{ui("Sản phẩm đang trao đổi")}</small>
                      <strong>{chat.productName}</strong>
                    </div>
                  </div>
                )}
                <div
                  ref={log}
                  className="pt-messages"
                  role="log"
                  aria-label={ui("Nội dung tin nhắn")}
                  aria-live="polite"
                >
                  {active && !history.data && !history.error && (
                    <p role="status">{ui("Đang tải tin nhắn…")}</p>
                  )}
                  {history.data?.hasMore && (
                    <button
                      className="pt-button pt-outline"
                      disabled={olderBusy}
                      onClick={() => void older()}
                    >
                      {olderBusy ? ui("Đang tải…") : ui("Xem tin nhắn trước")}
                    </button>
                  )}
                  {history.data?.items.map((m) => (
                    <div
                      key={m.id}
                      className={`pt-bubble-row ${m.mine ? "pt-mine" : ""}`}
                    >
                      {chat?.side === "shop" &&
                        m.senderSide === "shop" &&
                        m.authoredByMe === false && (
                          <small className="pt-muted">
                            {m.senderName
                              ? `Gian hàng · ${m.senderName}`
                              : ui("Nhân viên gian hàng")}
                          </small>
                        )}
                      <div className="pt-bubble">{m.body}</div>
                      <time dateTime={m.sentAt}>{time(m.sentAt)}</time>
                    </div>
                  ))}
                  {chat &&
                    history.data?.items.length === 0 &&
                    !history.error && (
                      <p className="pt-empty">
                        Gửi lời chào hoặc đặt câu hỏi để bắt đầu trao đổi.
                      </p>
                    )}
                  {!active && !error && (
                    <p className="pt-empty">
                      Chọn một cuộc trò chuyện để xem tin nhắn.
                    </p>
                  )}
                </div>
                {chat && !history.error && (
                  <div className="pt-chat-compose">
                    <div className="pt-replies" aria-label={ui("Gợi ý trả lời")}>
                      {(chat.side === "shop"
                        ? shopReplies.map((r) => r.body)
                        : replies
                      ).map((reply) => (
                        <button
                          type="button"
                          key={reply}
                          disabled={sending}
                          onClick={() => {
                            setDraft(reply);
                            composer.current?.focus();
                          }}
                        >
                          {reply}
                        </button>
                      ))}
                    </div>
                    {chat.side === "shop" && (
                      <>
                        <p className="pt-muted">
                          Mẫu chỉ điền nội dung; kiểm tra khách hàng và chỉnh
                          sửa trước khi gửi.
                        </p>
                        <a href="/seller?section=finance">
                          {ui("Quản lý mẫu trả lời")}
                        </a>
                      </>
                    )}
                    <form onSubmit={send}>
                      <label htmlFor="pt-chat-draft" className="pt-sr-only">
                        {ui("Tin nhắn của bạn")}
                      </label>
                      <input
                        ref={composer}
                        id="pt-chat-draft"
                        maxLength={1200}
                        value={draft}
                        disabled={sending}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder={ui("Nhập tin nhắn…")}
                      />
                      <button
                        className="pt-button pt-primary"
                        disabled={sending || !draft.trim()}
                        type="submit"
                      >
                        <Send size={18} />
                        <span>{sending ? ui("Đang gửi…") : ui("Gửi")}</span>
                      </button>
                    </form>
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </>
  );
}
