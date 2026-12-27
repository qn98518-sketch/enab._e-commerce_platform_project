"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import dynamic from "next/dynamic";
const MyRequests=dynamic(()=>import("@/features/admin/CasePanel").then(m=>m.MyRequests));
function RequestsBox({ caseId }: { caseId: string | null }) {
  const [opened, show] = useState(Boolean(caseId));
  return (
    <details className="surface review-card" open={opened} onToggle={e => show(e.currentTarget.open)}>
      <summary>Yêu cầu chuyên biệt · Hỗ trợ gian hàng, B2B, báo cáo vi phạm và quyền riêng tư</summary>
      {opened && <MyRequests caseId={caseId} />}
    </details>
  );
}
import FilePicker from "@/features/seller/FilePicker";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { workspaceRequest, downloadWorkspaceAttachment } from "./api";
import { currentAccount } from "@/lib/auth/session";
import "./workspace.css";
type WorkspaceRole = "buyer" | "seller" | "reviewer";
type Message = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
};
type Ticket = {
  created_at: string;
  id: string;
  topic: string;
  status: string;
  owner_id: string;
  revision: number;
  context?: { type: string; id: string; step?: string };
};
type Attachment = { id: string; filename: string };
type TicketEvent = { id: string; status: string; created_at: string };
type LocalOrder = { id: string; items: { shop: string; shopId?: string }[] };
const ticketStatus: Record<string, string> = {
  received: "Đã tiếp nhận",
  in_progress: "Đang xử lý",
  waiting_customer: "Cần bổ sung",
  resolved: "Đã đóng",
};
const problem = "Chưa thể tải yêu cầu hỗ trợ. Vui lòng thử lại.";
export function SupportTickets({
  role,
  params,storeId,
}: {
 storeId?: string;
  role: WorkspaceRole;
  params: URLSearchParams;
}) {
  const ui = useTranslation();
  const createKey = useRef(crypto.randomUUID()),
    replyKey = useRef(crypto.randomUUID());
  const storePrefix=storeId?"["+storeId+"] ":"";
  const preset=storeId?({pickup:"Yêu cầu lấy hàng",recovery:"Đề nghị xét lại quyền B2B",appeal:"Kháng nghị hồ sơ bán hàng"} as Record<string,string>)[params.get("topic")||""]:""
  const visible=(items:Ticket[])=>storeId?items.filter(item=>item.topic.startsWith(storePrefix+(typeof preset==="string"?preset:""))):items
  const listPath = role === "reviewer" ? "/tickets?queue=1" : "/tickets";
  const [orderId, setOrderId] = useState(params.get("order") || "");
  const [available, setAvailable] = useState<LocalOrder[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading,setLoading]=useState(true);
  const current = useRef("");
  const [tickets, setTickets] = useState<Ticket[]>([]),
    [messages, setMessages] = useState<Message[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]),
    [file, setFile] = useState<File | null>(null);
  const [events, setEvents] = useState<TicketEvent[]>([]);
  const [selected, setSelected] = useState(""),
    [topic, setTopic] = useState(
      new Map([
        ["pickup","Yêu cầu lấy hàng"],["recovery","Đề nghị xét lại quyền B2B"],["appeal","Kháng nghị hồ sơ bán hàng"],["shipping", "Giao hàng thất bại"],
        ["return", "Đổi trả và hoàn tiền"],
        ["report", "Báo cáo vấn đề"],
        ["dispute", "Tranh chấp đơn hàng"],
        ["correct", "Chỉnh sửa dữ liệu cá nhân"],
        ["erase", "Xóa dữ liệu cá nhân"],
        ["barrier", "Báo rào cản trợ năng"],
      ]).get(params.get("topic") || "") || "",
    ),
    [text, setText] = useState(""),
    [reply, setReply] = useState(""),
    [error, setError] = useState("");
  async function load() {
    setTickets(visible(await workspaceRequest<Ticket[]>(listPath)));
  }
  async function loadMessages(id: string) {
    const [nextMessages, nextAttachments, nextEvents] = await Promise.all([
      workspaceRequest<Message[]>(
        `/tickets/${encodeURIComponent(id)}/messages`,
      ),
      workspaceRequest<Attachment[]>(
        `/tickets/${encodeURIComponent(id)}/attachments`,
      ),
      workspaceRequest<TicketEvent[]>(
        `/tickets/${encodeURIComponent(id)}/events`,
      ),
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
    replyKey.current = crypto.randomUUID();
    setError("");
  }
  useEffect(() => {
    if (role === "buyer")
      void workspaceRequest<LocalOrder[]>("/support-orders")
        .then(setAvailable)
        .catch(() => setError(problem));
    const id = params.get("ticket");
    void workspaceRequest<Ticket[]>(listPath)
      .then((list) => {
        setTickets(visible(list));setLoading(false);
        if (id) {
          if (visible(list).some((t) => t.id === id)) selectTicket(id);
          else setError("Không thể xem phiếu này.");
        }
      })
      .catch(() => {setLoading(false);setError(problem);});
  }, [role]);
  useEffect(() => {
    if (selected) void loadMessages(selected).catch(() => setError(problem));
  }, [selected]);
  async function create(event: FormEvent) {
    event.preventDefault();
    if (file && file.size > 2_097_152) {
      setError("Tệp phải nhỏ hơn hoặc bằng 2 MB.");
      return;
    }
    if (busy || !topic.trim() || !text.trim()) return;
    setBusy(true);
    const draft = params.get("draft"),
      step = params.get("step");
    try {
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
      const ticket = await workspaceRequest<Ticket>("/tickets", {
        method: "POST",
        body: JSON.stringify({
          requestKey: createKey.current,
          topic:storePrefix+topic,
          body: text,
          context,
          attachment,
        }),
      });
      setTickets((items) => [
        ticket,
        ...items.filter((t) => t.id !== ticket.id),
      ]);
      createKey.current = crypto.randomUUID();
      setTopic(typeof preset==="string"?preset:"");
      setText("");
      setFile(null);
      setOrderId("");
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
    if (busy || !selected) return;
    const ticketId = selected;
    setBusy(true);
    try {
      await workspaceRequest(
        `/tickets/${encodeURIComponent(ticketId)}/messages`,
        {
          method: "POST",
          body: JSON.stringify({ requestKey: replyKey.current, body: reply }),
        },
      );
      replyKey.current = crypto.randomUUID();
      if (selected === ticketId) setReply("");
      await loadMessages(ticketId);
      await load();
      setError("");
    } catch {
      setError("Chưa gửi được phản hồi. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }
  async function changeStatus(status: string) {
    if (busy || !selected) return;
    const ticketId = selected;
    setBusy(true);
    try {
      await workspaceRequest(`/tickets/${encodeURIComponent(ticketId)}`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          revision: tickets.find((t) => t.id === ticketId)?.revision,
        }),
      });
      await load();
      await loadMessages(ticketId);
    } catch {
      setError("Chưa cập nhật được trạng thái.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="shell review-workspace lam-workspace">
      <h1>{ui("Yêu cầu hỗ trợ")}</h1>{storeId&&<p>Phiếu của bạn tại gian hàng đang chọn. <a href="/support">{ui("Xem tất cả phiếu của tài khoản")}</a></p>}
      {role!=="reviewer"&&<RequestsBox key={params.get("case")} caseId={params.get("case")}/>}
      <p>Theo dõi phiếu hỗ trợ và bổ sung thông tin bằng tài khoản của bạn.</p>
      {error && <p role="alert">{ui(error)}</p>}
      {role !== "reviewer" && (
        <form className="surface review-card" onSubmit={create}>
          <h2>{ui("Tạo yêu cầu")}</h2>
          {params.get("draft") && (
            <p>
              {ui("Yêu cầu này tham chiếu bản nháp")} {params.get("draft")} {ui("· bước")}{" "}
              {params.get("step") || ui("sản phẩm")}. Không tự động cấp quyền xem
              hay chỉnh sửa bản nháp.
            </p>
          )}
          {role === "buyer" && (
            <label>
              {ui("Đơn hàng liên quan (tùy chọn)")}
              <select
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
              >
                <option value="">{ui("Không liên kết đơn hàng")}</option>
                {available.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {ui("Chủ đề")}
            <input
              readOnly={typeof preset==="string"&&!!preset}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              required
              maxLength={100}
            />
          </label>
          <label>
            {ui("Nội dung")}
            <textarea
              aria-label={ui("Nội dung")}
              value={text}
              onChange={(e) => setText(e.target.value)}
              required
              maxLength={5000}
            />
          </label>
          <label>
            Tệp đính kèm tùy chọn (ảnh hoặc PDF, tối đa 2 MB)
            <FilePicker
              key={createKey.current}
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
          <button
            className="cta"
            disabled={busy || !topic.trim() || !text.trim()}
          >
            {ui("Gửi yêu cầu")}
          </button>
        </form>
      )}
      <div className="communication-layout">
        <nav className="surface review-card" aria-label={ui("Danh sách yêu cầu")}>
          {loading&&<p role="status">{ui("Đang tải yêu cầu…")}</p>}
          {!loading&&!error&&tickets.length === 0 && <p>{ui("Chưa có yêu cầu.")}</p>}
          {tickets.map((ticket) => (
            <button
              key={ticket.id}
              type="button"
              aria-current={selected === ticket.id ? "true" : undefined}
              onClick={() => {
                if (ticket.id !== selected) selectTicket(ticket.id);
              }}
            >
              {ticket.topic.slice(storePrefix.length)}
              <small style={{ display: "block", overflowWrap: "anywhere" }}>
                {ticket.id}
              </small>{" "}
              · {ticketStatus[ticket.status] || ticket.status}
            </button>
          ))}
        </nav>
        {selected && (
          <div className="surface review-card">
            <h2>{ui("Chi tiết yêu cầu")}</h2>
            {tickets
              .filter((t) => t.id === selected)
              .map((t) => (
                <div key={t.id} role="status">
                  <strong>
                    {t.topic} · {ticketStatus[t.status]}
                  </strong>
                  <p style={{ overflowWrap: "anywhere" }}>
                    {ui("Mã phiếu")} <code>{t.id}</code>
                  </p>
                  <p>
                    {ui("Tiếp nhận lúc")}{" "}
                    <time dateTime={t.created_at}>
                      {new Date(t.created_at).toLocaleString("vi-VN")}
                    </time>
                  </p>
                </div>
              ))}
            {role === "reviewer" && (
              <label>
                {ui("Trạng thái")}
                <select
                  value={
                    tickets.find((ticket) => ticket.id === selected)?.status ||
                    "received"
                  }
                  onChange={(e) => void changeStatus(e.target.value)}
                >
                  <option value="received">{ui("Đã tiếp nhận")}</option>
                  <option value="in_progress">{ui("Đang xử lý")}</option>
                  <option value="waiting_customer">{ui("Chờ khách hàng")}</option>
                  <option value="resolved">{ui("Đã giải quyết")}</option>
                </select>
              </label>
            )}
            {tickets.find((ticket) => ticket.id === selected)?.context && (
              <p>
                {ui("Tham chiếu:")}{" "}
                {tickets.find((ticket) => ticket.id === selected)?.context?.id}{" "}
                ·{" "}
                {tickets.find((ticket) => ticket.id === selected)?.context
                  ?.step || ""}
              </p>
            )}
            <details>
              <summary>{ui("Lịch sử trạng thái")}</summary>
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
              aria-label={ui("Nội dung yêu cầu hỗ trợ")}
            >
              {messages.map((message) => (
                <p key={message.id}>
                  <strong>
                    {message.sender_id === currentAccount()?.id
                      ? ui("Bạn")
                      : ui("Hỗ trợ")}
                    :
                  </strong>{" "}
                  {message.body}
                </p>
              ))}
            </div>
            {attachments.length > 0 && (
              <div>
                <h3>{ui("Tệp đính kèm")}</h3>
                <div className="review-actions">
                  {attachments.map((attachment) => (
                    <button
                      key={attachment.id}
                      type="button"
                      onClick={() =>
                        void downloadWorkspaceAttachment(
                          `/tickets/${encodeURIComponent(selected)}/attachments/${encodeURIComponent(attachment.id)}`,
                          attachment.filename,
                        ).catch(() => setError("Không tải được tệp đính kèm."))
                      }
                    >
                      {attachment.filename}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <form className="communication-compose" onSubmit={sendReply}>
              <label htmlFor="ticket-reply">{ui("Phản hồi")}</label>
              <textarea
                id="ticket-reply"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                required
                maxLength={5000}
              />
              <button disabled={busy || !reply.trim()} className="cta">
                {ui("Gửi phản hồi")}
              </button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
}
