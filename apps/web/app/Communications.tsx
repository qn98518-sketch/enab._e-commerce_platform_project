"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { demoRequest, downloadDemoAttachment } from "./demoApi";
import { readLocal } from "./demoStore";
import type { DemoRole } from "./demoSession";

type Thread = {
  id: string;
  shop_id: string;
  display_name?: string;
  buyer_id: string;
};
type Message = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
  context?: { type: string; id: string };
};
type Ticket = {
  created_at: string;
  id: string;
  topic: string;
  status: string;
  owner_id: string;
  context?: { type: string; id: string; step?: string };
};
type Attachment = { id: string; filename: string };
type TicketEvent = { id: string; status: string; created_at: string };
const ticketStatus: Record<string, string> = {
  received: "Đã tiếp nhận",
  in_progress: "Đang xử lý",
  waiting_customer: "Chờ khách hàng",
  resolved: "Đã giải quyết",
};
const problem =
  "Không kết nối được API thử nghiệm. Hãy chạy cơ sở dữ liệu và API trước.";

type LocalOrder = { id: string; items: { shop: string; shopId?: string }[] };
function orders() {
  return readLocal<LocalOrder[]>("enab.orders", []);
}
async function linkOrder(id: string) {
  const order = orders().find((o) => o.id === id);
  if (!order) throw new Error("Không tìm thấy đơn hàng");
  await demoRequest("/demo-order-references", {
    method: "POST",
    body: JSON.stringify({
      id,
      shops: [...new Set(order.items.map((item) => item.shopId || item.shop))],
    }),
  });
}
export function Conversations({
  role,
  params,
}: {
  role: DemoRole;
  params: URLSearchParams;
}) {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [selected, setSelected] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const pendingMessage = useRef<{
    id: string;
    thread: string;
    body: string;
    context: string;
  } | null>(null);
  const [retry, setRetry] = useState(false);
  const [sending, setSending] = useState(false);
  const [source, setSource] = useState("");
  const sentContexts = useRef(new Set<string>());
  const shop = params.get("shop"),
    product = params.get("product"),
    order = params.get("order");

  async function loadThreads() {
    const items = await demoRequest<Thread[]>("/conversations");
    setThreads(items);
    return items;
  }

  useEffect(() => {
    if (role !== "buyer" && role !== "seller") return;
    let cancelled = false;
    async function start() {
      try {
        let thread: Thread | undefined;
        if (role === "buyer" && shop)
          thread = await demoRequest<Thread>("/conversations", {
            method: "POST",
            body: JSON.stringify({ shopId: shop }),
          });
        const items = await loadThreads();
        const requested = params.get("thread");
        if (requested && !items.some((item) => item.id === requested)) {
          setError("Không thể xem hội thoại này.");
          return;
        }
        if (!cancelled) {
          setSource(thread?.id || "");
          setSelected(requested || thread?.id || items[0]?.id || "");
        }
      } catch {
        if (!cancelled) setError(problem);
      }
    }
    void start();
    return () => {
      cancelled = true;
    };
  }, [role, shop]);
  useEffect(() => {
    if (!selected) return;
    let active = true;
    const refresh = () => {
      void demoRequest<Message[]>(
        "/conversations/" + encodeURIComponent(selected) + "/messages",
      )
        .then((data) => {
          if (active) setMessages(data);
        })
        .catch(() => {
          if (active) setError(problem);
        });
    };
    refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [selected]);
  async function send(event: FormEvent) {
    event.preventDefault();
    if (!selected || !text.trim() || sending) return;
    setSending(true);
    try {
      const contextToken = `${selected}:${product || ""}:${order || ""}`;
      const context =
        selected === source && !sentContexts.current.has(contextToken)
          ? product
            ? { type: "product", id: product }
            : order
              ? { type: "order", id: order }
              : undefined
          : undefined;
      if (context?.type === "order") await linkOrder(context.id);
      const contextKey = JSON.stringify(context);
      if (
        !pendingMessage.current ||
        pendingMessage.current.thread !== selected ||
        pendingMessage.current.body !== text ||
        pendingMessage.current.context !== contextKey
      )
        pendingMessage.current = {
          id: crypto.randomUUID(),
          thread: selected,
          body: text,
          context: contextKey,
        };
      const sent = await demoRequest<Message>(
        `/conversations/${encodeURIComponent(selected)}/messages`,
        {
          method: "POST",
          body: JSON.stringify({
            id: pendingMessage.current.id,
            body: text,
            ...(context ? { context } : {}),
          }),
        },
      );
      if (context) sentContexts.current.add(contextToken);
      pendingMessage.current = null;
      setText("");
      setError("");
      setRetry(false);
      setMessages((items) =>
        items.some((item) => item.id === sent.id) ? items : [...items, sent],
      );
    } catch {
      setRetry(true);
      setError("Chưa xác nhận được tin nhắn. Hãy thử gửi lại.");
    } finally {
      setSending(false);
    }
  }
  if (role !== "buyer" && role !== "seller")
    return (
      <section className="shell review-workspace">
        <h1>Tin nhắn</h1>
        <p>Đăng nhập bằng vai trò người mua hoặc người bán để xem hội thoại.</p>
      </section>
    );
  return (
    <section className="shell review-workspace">
      <h1>Tin nhắn</h1>
      <p>
        Một cuộc trò chuyện với mỗi gian hàng. Chỉ Nhà Mây hiện có người bán thử
        nghiệm để trả lời.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="communication-layout">
        <nav aria-label="Cuộc trò chuyện" className="surface review-card">
          {threads.length === 0 && (
            <p>Chưa có cuộc trò chuyện. Mở một gian hàng để bắt đầu.</p>
          )}
          {threads.map((thread) => (
            <button
              key={thread.id}
              type="button"
              aria-current={selected === thread.id ? "true" : undefined}
              disabled={sending}
              onClick={() => {
                if (thread.id !== selected) {
                  setMessages([]);
                  setText("");
                  setError("");
                  setRetry(false);
                  setSelected(thread.id);
                }
              }}
            >
              {thread.display_name || thread.shop_id}{" "}
              {role === "seller" ? "· Người mua thử nghiệm" : ""}
            </button>
          ))}
        </nav>
        {selected && (
          <div className="surface review-card">
            <h2>
              {threads.find((thread) => thread.id === selected)?.display_name ||
                threads.find((thread) => thread.id === selected)?.shop_id ||
                "Hội thoại"}
            </h2>
            <div
              className="communication-messages"
              role="region"
              tabIndex={0}
              aria-label="Nội dung hội thoại"
            >
              {messages.map((message) => (
                <p key={message.id}>
                  <strong>
                    {message.sender_id === `demo-${role}`
                      ? "Bạn"
                      : "Đối phương"}
                    :
                  </strong>{" "}
                  {message.body}
                  {message.context && (
                    <small>
                      {" "}
                      ·{" "}
                      {message.context.type === "product"
                        ? "Sản phẩm"
                        : "Đơn hàng"}
                      : {message.context.id}
                    </small>
                  )}
                </p>
              ))}
            </div>
            <form onSubmit={send} className="communication-compose">
              <label htmlFor="conversation-message">Tin nhắn</label>
              <textarea
                id="conversation-message"
                value={text}
                disabled={sending}
                onChange={(event) => {
                  setText(event.target.value);
                  setRetry(false);
                }}
                maxLength={5000}
                required
              />
              <button
                className="cta"
                disabled={sending || !text.trim()}
                type="submit"
              >
                {retry ? "Thử gửi lại" : "Gửi tin nhắn"}
              </button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
}

type Notice = {
  id: string;
  title: string;
  target: string;
  read_at: string | null;
  created_at: string;
};
export function NotificationCenter({ go }: { go: (path: string) => void }) {
  const [items, setItems] = useState<Notice[]>([]),
    [error, setError] = useState("");
  async function load() {
    setItems(await demoRequest<Notice[]>("/notifications"));
  }
  useEffect(() => {
    void load().catch(() => setError(problem));
  }, []);
  async function open(item: Notice) {
    try {
      const opened = await demoRequest<Notice>(
        `/notifications/${encodeURIComponent(item.id)}/read`,
        { method: "PATCH" },
      );
      setItems((items) => items.map((n) => (n.id === opened.id ? opened : n)));
      go(opened.target);
    } catch {
      setError(
        "Không thể mở thông báo. Hãy kiểm tra quyền truy cập hoặc thử lại.",
      );
    }
  }
  return (
    <section className="shell review-workspace">
      <h1>Thông báo</h1>
      <p>{items.filter((item) => !item.read_at).length} thông báo chưa đọc</p>
      {error && <p role="alert">{error}</p>}
      {items.length === 0 && <p>Chưa có thông báo.</p>}
      {items.map((item) => (
        <article className="surface review-card" key={item.id}>
          <button type="button" onClick={() => void open(item)}>
            {item.title}
            {item.read_at ? "" : " · Chưa đọc"}
          </button>
          <time dateTime={item.created_at}>
            {new Date(item.created_at).toLocaleString("vi-VN")}
          </time>
        </article>
      ))}
      <a href="/messages">Xem tin nhắn</a>
    </section>
  );
}

export function SupportTickets({
  role,
  params,
}: {
  role: DemoRole;
  params: URLSearchParams;
}) {
  const [orderId, setOrderId] = useState(params.get("order") || "");
  const [available, setAvailable] = useState<LocalOrder[]>([]);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const current = useRef("");
  const [tickets, setTickets] = useState<Ticket[]>([]),
    [messages, setMessages] = useState<Message[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]),
    [file, setFile] = useState<File | null>(null);
  const [events, setEvents] = useState<TicketEvent[]>([]);
  const [selected, setSelected] = useState(""),
    [topic, setTopic] = useState(new Map([["shipping","Giao hàng thất bại"],["return","Đổi trả và hoàn tiền"],["report","Báo cáo vấn đề"],["dispute","Tranh chấp đơn hàng"],["correct","Chỉnh sửa dữ liệu cá nhân"],["erase","Xóa dữ liệu cá nhân"],["barrier","Báo rào cản trợ năng"]]).get(params.get("topic") || "") || ""),
    [text, setText] = useState(""),
    [reply, setReply] = useState(""),
    [error, setError] = useState("");
  async function load() {
    setTickets(await demoRequest<Ticket[]>("/tickets"));
  }
  async function loadMessages(id: string) {
    const [nextMessages, nextAttachments, nextEvents] = await Promise.all([
      demoRequest<Message[]>(`/tickets/${encodeURIComponent(id)}/messages`),
      demoRequest<Attachment[]>(
        `/tickets/${encodeURIComponent(id)}/attachments`,
      ),
      demoRequest<TicketEvent[]>(`/tickets/${encodeURIComponent(id)}/events`),
    ]);
    if (current.current !== id) return;
    setMessages(nextMessages);
    setAttachments(nextAttachments);
    setEvents(nextEvents);
  }
  function selectTicket(id: string) {
    current.current = id;
    setSelected(id);
    setMessages([]);
    setEvents([]);
    setAttachments([]);
    setReply("");
    setError("");
  }
  useEffect(() => {
    if (role === "buyer") setAvailable(orders());
    const id = params.get("ticket");
    void demoRequest<Ticket[]>("/tickets")
      .then((list) => {
        setTickets(list);
        if (id) {
          if (list.some((t) => t.id === id)) selectTicket(id);
          else setError("Không thể xem phiếu này.");
        }
      })
      .catch(() => setError(problem));
  }, [role]);
  useEffect(() => {
    if (selected) void loadMessages(selected).catch(() => setError(problem));
  }, [selected]);
  async function create(event: FormEvent) {
    event.preventDefault();
    if (file && file.size > 5_000_000) {
      setError("Tệp phải nhỏ hơn hoặc bằng 5 MB.");
      return;
    }
    if (busy || !topic.trim() || !text.trim()) return;
    setBusy(true);
    const draft = params.get("draft"),
      step = params.get("step");
    try {
      if (orderId && !draft) await linkOrder(orderId);
      const context = draft
        ? { type: "draft", id: draft, step: step || undefined }
        : orderId
          ? { type: "order", id: orderId }
          : undefined;
      const attachment = file
        ? {
            filename: file.name,
            content: await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(file);
            }),
          }
        : undefined;
      const ticket = await demoRequest<Ticket>("/tickets", {
        method: "POST",
        body: JSON.stringify({ topic, body: text, context, attachment }),
      });
      setTickets((items) => [
        ticket,
        ...items.filter((t) => t.id !== ticket.id),
      ]);
      setTopic("");
      setText("");
      setFile(null);
      setOrderId("");
      if (fileInput.current) fileInput.current.value = "";
      selectTicket(ticket.id);
    } catch {
      setError(
        "Chưa tạo được yêu cầu. Kiểm tra mã đơn, tệp và kết nối rồi thử lại.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function sendReply(event: FormEvent) {
    event.preventDefault();
    try {
      await demoRequest(`/tickets/${encodeURIComponent(selected)}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: reply }),
      });
      setReply("");
      await loadMessages(selected);
      await load();
      setError("");
    } catch {
      setError("Chưa gửi được phản hồi. Vui lòng thử lại.");
    }
  }
  async function changeStatus(status: string) {
    try {
      await demoRequest(`/tickets/${encodeURIComponent(selected)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await load();
      await loadMessages(selected);
    } catch {
      setError("Chưa cập nhật được trạng thái.");
    }
  }
  if (role === "policy-owner")
    return (
      <section className="shell review-workspace">
        <h1>Yêu cầu hỗ trợ</h1>
        <p>
          Đăng nhập bằng vai trò người mua, người bán hoặc người hỗ trợ để tiếp
          tục.
        </p>
      </section>
    );
  return (
    <section className="shell review-workspace">
      <h1>Yêu cầu hỗ trợ</h1>
      <p>Nội dung thử nghiệm; không nhập thông tin thật.</p>
      {error && <p role="alert">{error}</p>}
      {role !== "reviewer" && (
        <form className="surface review-card" onSubmit={create}>
          <h2>Tạo yêu cầu</h2>
          {params.get("draft") && (
            <p>
              Yêu cầu này tham chiếu bản nháp {params.get("draft")} · bước{" "}
              {params.get("step") || "sản phẩm"}. Không tự động cấp quyền xem
              hay chỉnh sửa bản nháp.
            </p>
          )}
          {role === "buyer" && (
            <label>
              Đơn hàng liên quan (tùy chọn)
              <select
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
              >
                <option value="">Không liên kết đơn hàng</option>
                {available.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Chủ đề
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              required
              maxLength={100}
            />
          </label>
          <label>
            Nội dung
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              required
              maxLength={5000}
            />
          </label>
          <label>
            Tệp đính kèm tùy chọn (ảnh hoặc PDF, tối đa 5 MB)
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
          <button
            className="cta"
            disabled={busy || !topic.trim() || !text.trim()}
          >
            Gửi yêu cầu
          </button>
        </form>
      )}
      <div className="communication-layout">
        <nav className="surface review-card" aria-label="Danh sách yêu cầu">
          {tickets.length === 0 && <p>Chưa có yêu cầu.</p>}
          {tickets.map((ticket) => (
            <button
              key={ticket.id}
              type="button"
              aria-current={selected === ticket.id ? "true" : undefined}
              onClick={() => {
                if (ticket.id !== selected) selectTicket(ticket.id);
              }}
            >
              {ticket.topic}
              <small style={{ display: "block", overflowWrap: "anywhere" }}>
                {ticket.id}
              </small>{" "}
              · {ticketStatus[ticket.status] || ticket.status}
            </button>
          ))}
        </nav>
        {selected && (
          <div className="surface review-card">
            <h2>Chi tiết yêu cầu</h2>
            {tickets
              .filter((t) => t.id === selected)
              .map((t) => (
                <div key={t.id} role="status">
                  <strong>
                    {t.topic} · {ticketStatus[t.status]}
                  </strong>
                  <p style={{ overflowWrap: "anywhere" }}>
                    Mã phiếu <code>{t.id}</code>
                  </p>
                  <p>
                    Tiếp nhận lúc{" "}
                    <time dateTime={t.created_at}>
                      {new Date(t.created_at).toLocaleString("vi-VN")}
                    </time>
                  </p>
                </div>
              ))}
            {role === "reviewer" && (
              <label>
                Trạng thái
                <select
                  value={
                    tickets.find((ticket) => ticket.id === selected)?.status ||
                    "received"
                  }
                  onChange={(e) => void changeStatus(e.target.value)}
                >
                  <option value="received">Đã tiếp nhận</option>
                  <option value="in_progress">Đang xử lý</option>
                  <option value="waiting_customer">Chờ khách hàng</option>
                  <option value="resolved">Đã giải quyết</option>
                </select>
              </label>
            )}
            {tickets.find((ticket) => ticket.id === selected)?.context && (
              <p>
                Tham chiếu:{" "}
                {tickets.find((ticket) => ticket.id === selected)?.context?.id}{" "}
                ·{" "}
                {tickets.find((ticket) => ticket.id === selected)?.context
                  ?.step || ""}
              </p>
            )}
            <details>
              <summary>Lịch sử trạng thái</summary>
              <ol>
                {events.map((event) => (
                  <li key={event.id}>
                    {ticketStatus[event.status] || event.status} ·{" "}
                    <time dateTime={event.created_at}>
                      {new Date(event.created_at).toLocaleString("vi-VN")}
                    </time>
                  </li>
                ))}
              </ol>
            </details>
            <div
              className="communication-messages"
              role="region"
              tabIndex={0}
              aria-label="Nội dung yêu cầu hỗ trợ"
            >
              {messages.map((message) => (
                <p key={message.id}>
                  <strong>
                    {message.sender_id === `demo-${role}` ? "Bạn" : "Hỗ trợ"}:
                  </strong>{" "}
                  {message.body}
                </p>
              ))}
            </div>
            {attachments.length > 0 && (
              <div>
                <h3>Tệp đính kèm</h3>
                {attachments.map((attachment) => (
                  <button
                    key={attachment.id}
                    type="button"
                    onClick={() =>
                      void downloadDemoAttachment(
                        `/tickets/${encodeURIComponent(selected)}/attachments/${encodeURIComponent(attachment.id)}`,
                        attachment.filename,
                      ).catch(() => setError("Không tải được tệp đính kèm."))
                    }
                  >
                    {attachment.filename}
                  </button>
                ))}
              </div>
            )}
            <form className="communication-compose" onSubmit={sendReply}>
              <label htmlFor="ticket-reply">Phản hồi</label>
              <textarea
                id="ticket-reply"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                required
                maxLength={5000}
              />
              <button disabled={!reply.trim()} className="cta">
                Gửi phản hồi
              </button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
}
