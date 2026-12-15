"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  FileText,
  Headphones,
  Info,
  LockKeyhole,
  MapPin,
  MessageCircle,
  Package,
  Search,
  Send,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";
import type { Product } from "./model";
import "./portals.css";

import { readLocal, writeLocal } from "./demoStore";
type Go = (path: string) => void;

function useLocal<T>(key: string, initial: T) {
  const [value, setValue] = useState(initial);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      setValue(readLocal(key, initial));
    } catch {
      // The demo remains usable when browser storage is unavailable.
    }
    setLoaded(true);
  }, [key]);

  useEffect(() => {
    if (!loaded) return;
    try {
      writeLocal(key, value);
    } catch {
      // Keep the current value in memory.
    }
  }, [key, loaded, value]);

  return [value, setValue] as const;
}

function Heading({
  title,
  description,
  go,
  action,
}: {
  title: string;
  description: string;
  go: Go;
  action?: ReactNode;
}) {
  return (
    <>
      <nav className="pt-crumb" aria-label="Đường dẫn">
        <button type="button" onClick={() => go("/")}>
          Trang chủ
        </button>
        <ChevronRight size={14} />
        <span aria-current="page">{title}</span>
      </nav>
      <div className="pt-heading">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {action}
      </div>
    </>
  );
}

const chatInitial = [
  {
    id: "gom",
    name: "Nhà Mây",
    initials: "N",
    color: "mint",
    time: "10:42",
    unread: 2,
    messages: [
      {
        text: "Chào bạn! Cảm ơn bạn đã quan tâm đến sản phẩm của Nhà Mây!",
        time: "10:40",
        mine: false,
      },
      {
        text: "Chào shop, mình muốn hỏi sản phẩm này còn hàng không ạ?",
        time: "10:41",
        mine: true,
      },
      {
        text: "Dạ còn hàng ạ! Bạn dự định nhận ở tỉnh/thành nào để mình kiểm tra thời gian giao nhé?",
        time: "10:42",
        mine: false,
      },
    ],
  },
  {
    id: "may",
    name: "Mộc Studio",
    initials: "M",
    color: "peach",
    time: "09:18",
    unread: 1,
    messages: [
      {
        text: "Bạn cần mình tư vấn kích thước hay chất liệu sản phẩm ạ?",
        time: "09:18",
        mine: false,
      },
    ],
  },
  {
    id: "vai",
    name: "Góc Sống",
    initials: "G",
    color: "lavender",
    time: "Hôm qua",
    unread: 0,
    messages: [
      {
        text: "Dạ mình đã nhận được thông tin. Cảm ơn bạn nhé!",
        time: "15:20",
        mine: false,
      },
    ],
  },
];

const notices = [
  {
    id: "order",
    Icon: Package,
    title: "Đơn hàng đã được xác nhận",
    body: "Nhà Mây đang chuẩn bị đơn hàng mẫu của bạn.",
    time: "Hôm nay",
  },
  {
    id: "message",
    Icon: MessageCircle,
    title: "Bạn có tin nhắn mới",
    body: "Mộc Studio đã trả lời câu hỏi về kích thước sản phẩm.",
    time: "Hôm nay",
  },
  {
    id: "learn",
    Icon: BookOpen,
    title: "Bài học mới trên Academy",
    body: "Tìm hiểu cách chụp ảnh sản phẩm bằng điện thoại.",
    time: "Hôm qua",
  },
];
const quickReplies = [
  "Sản phẩm còn hàng không?",
  "Khi nào có thể giao?",
  "Cảm ơn shop!",
];

function Inbox({
  go,
  products,
  params,
}: {
  go: Go;
  products: Product[];
  params: URLSearchParams;
}) {
  const shopParam = params.get("shop");
  const orderId = params.get("order");
  const productId = params.get("product");
  const notifications = params.get("tab") === "notifications";
  const [threads, setThreads] = useLocal("enab-inbox-v1", chatInitial);
  const [readNoticeIds, setReadNoticeIds] = useLocal<string[]>(
    "enab-notice-reads-v1",
    [],
  );
  const [active, setActive] = useState("gom");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const messageList = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLInputElement>(null);
  const chat = threads.find((thread) => thread.id === active) ?? threads[0];
  const product =
    products.find((item) => item.id === productId && item.shop === chat.name) ??
    products.find((item) => item.shop === chat.name);
  const filteredThreads = threads.filter((thread) =>
    thread.name
      .toLocaleLowerCase("vi")
      .includes(query.trim().toLocaleLowerCase("vi")),
  );
  const unread = notices.length - readNoticeIds.length;

  useEffect(() => {
    if (!shopParam) return;
    setThreads((previous) => {
      const existing = previous.find((thread) => thread.name === shopParam);
      if (existing)
        return existing.unread === 0
          ? previous
          : previous.map((thread) =>
              thread.id === existing.id ? { ...thread, unread: 0 } : thread,
            );
      return [
        ...previous,
        {
          id: shopParam,
          name: shopParam,
          initials: shopParam.charAt(0).toUpperCase(),
          color: "mint",
          time: "",
          unread: 0,
          messages: [],
        },
      ];
    });
    setMobileOpen(true);
  }, [shopParam, setThreads]);

  useEffect(() => {
    if (!shopParam) return;
    const requested = threads.find((thread) => thread.name === shopParam);
    if (requested && active !== requested.id) setActive(requested.id);
  }, [shopParam, threads, active]);

  useEffect(() => {
    const list = messageList.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [chat.messages]);

  function selectConversation(id: string) {
    if (shopParam) go("/messages");
    setActive(id);
    setMobileOpen(true);
    setDraft("");
    setThreads((previous) =>
      previous.map((thread) =>
        thread.id === id ? { ...thread, unread: 0 } : thread,
      ),
    );
  }

  function sendMessage(event: FormEvent) {
    event.preventDefault();
    const message = draft.trim();
    if (!message) return;
    const time = new Date().toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    });
    setThreads((previous) =>
      previous.map((thread) =>
        thread.id === chat.id
          ? {
              ...thread,
              time,
              unread: 0,
              messages: [
                ...thread.messages,
                { text: message, time, mine: true },
              ],
            }
          : thread,
      ),
    );
    setDraft("");
    composer.current?.focus();
  }

  return (
    <>
      <Heading
        title={notifications ? "Thông báo" : "Tin nhắn"}
        description={
          notifications
            ? "Theo dõi các cập nhật về đơn hàng, trao đổi và bài học mới."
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
            {notifications ? <MessageCircle size={18} /> : <Bell size={18} />}
            {notifications ? "Tin nhắn" : "Thông báo"}
            {!notifications && unread > 0 && (
              <span className="pt-count">{unread}</span>
            )}
          </button>
        }
      />
      {notifications ? (
        <section className="pt-card pt-notice-list" aria-label="Thông báo">
          <div className="pt-section-top">
            <h2>Cập nhật gần đây</h2>
            <button
              className="pt-button pt-outline"
              disabled={unread === 0}
              onClick={() =>
                setReadNoticeIds(notices.map((notice) => notice.id))
              }
            >
              Đánh dấu đã đọc tất cả
            </button>
          </div>
          {notices.map(({ id, Icon, title, body, time }) => (
            <button
              className="pt-notice"
              key={id}
              onClick={() => {
                setReadNoticeIds((previous) =>
                  previous.includes(id) ? previous : [...previous, id],
                );
                if (id === "message") {
                  selectConversation("may");
                  go("/messages");
                }
                if (id === "order") go("/orders");
                if (id === "learn") go("/academy");
              }}
            >
              <span className="pt-icon-tile">
                <Icon size={20} />
              </span>
              <span>
                <strong>{title}</strong>
                <small>{body}</small>
              </span>
              <span className="pt-notice-time">
                {!readNoticeIds.includes(id) && (
                  <span className="pt-count">Mới</span>
                )}
                <small>{time}</small>
              </span>
            </button>
          ))}
        </section>
      ) : (
        <div className={`pt-card pt-inbox ${mobileOpen ? "pt-chat-open" : ""}`}>
          <aside className="pt-chat-sidebar" aria-label="Danh sách hội thoại">
            <div className="pt-chat-search">
              <h2>Hội thoại</h2>
              <label htmlFor="pt-chat-query" className="pt-sr-only">
                Tìm cuộc trò chuyện
              </label>
              <div className="pt-search">
                <Search size={18} />
                <input
                  id="pt-chat-query"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Tìm cuộc trò chuyện"
                />
              </div>
            </div>
            {filteredThreads.map((thread) => (
              <button
                className={`pt-thread ${thread.id === chat.id ? "pt-thread-current" : ""}`}
                key={thread.id}
                aria-current={thread.id === chat.id ? "true" : undefined}
                onClick={() => selectConversation(thread.id)}
              >
                <span
                  className={`pt-avatar pt-${thread.color}`}
                  aria-hidden="true"
                >
                  {thread.initials}
                </span>
                <span className="pt-thread-copy">
                  <strong>{thread.name}</strong>
                  <small>
                    {thread.messages.at(-1)?.text ?? "Bắt đầu cuộc trò chuyện"}
                  </small>
                </span>
                <span className="pt-thread-meta">
                  <small>{thread.time}</small>
                  {thread.unread > 0 && (
                    <span
                      className="pt-count"
                      aria-label={`${thread.unread} tin nhắn chưa đọc`}
                    >
                      {thread.unread}
                    </span>
                  )}
                </span>
              </button>
            ))}
            {!filteredThreads.length && (
              <p className="pt-empty">Không tìm thấy cuộc trò chuyện.</p>
            )}
          </aside>
          <section
            className="pt-chat"
            aria-label={`Hội thoại với ${chat.name}`}
          >
            <header className="pt-chat-head">
              <button
                type="button"
                className="pt-icon-button pt-chat-back"
                aria-label="Danh sách hội thoại"
                onClick={() => setMobileOpen(false)}
              >
                <ArrowLeft size={20} />
              </button>
              <span className={`pt-avatar pt-${chat.color}`} aria-hidden="true">
                {chat.initials}
              </span>
              <div>
                <h2>{chat.name}</h2>
                <small>
                  <Store size={14} /> Gian hàng
                </small>
              </div>
            </header>
            {orderId && (
              <div className="pt-chat-product">
                <span className="pt-icon-tile">
                  <Package size={20} />
                </span>
                <div>
                  <small>Đơn hàng đang trao đổi</small>
                  <strong>{orderId}</strong>
                </div>
                <button
                  className="pt-button pt-outline"
                  onClick={() => go("/orders")}
                >
                  Xem đơn hàng <ChevronRight size={16} />
                </button>
              </div>
            )}
            {!orderId && product && (
              <div className="pt-chat-product">
                <img src={product.image} alt="" />
                <div>
                  <small>Sản phẩm đang trao đổi</small>
                  <strong>{product.name}</strong>
                </div>
                <button
                  className="pt-button pt-outline"
                  onClick={() => go(`/product/${product.id}`)}
                >
                  Xem sản phẩm <ChevronRight size={16} />
                </button>
              </div>
            )}
            <div
              ref={messageList}
              className="pt-messages"
              role="log"
              aria-label="Nội dung tin nhắn"
            >
              {chat.messages.length > 0 && (
                <div className="pt-chat-date">Hội thoại</div>
              )}
              {chat.messages.map((message, index) => (
                <div
                  key={index}
                  className={`pt-bubble-row ${message.mine ? "pt-mine" : ""}`}
                >
                  <div className="pt-bubble">{message.text}</div>
                  <time>{message.time}</time>
                </div>
              ))}
              {chat.messages.length === 0 && (
                <p className="pt-empty">
                  Gửi lời chào hoặc đặt câu hỏi cho gian hàng.
                </p>
              )}
            </div>
            <div className="pt-chat-compose">
              <div className="pt-replies" aria-label="Gợi ý trả lời">
                {quickReplies.map((reply) => (
                  <button
                    type="button"
                    key={reply}
                    onClick={() => {
                      setDraft(reply);
                      composer.current?.focus();
                    }}
                  >
                    {reply}
                  </button>
                ))}
              </div>
              <form onSubmit={sendMessage}>
                <label htmlFor="pt-chat-draft" className="pt-sr-only">
                  Tin nhắn của bạn
                </label>
                <input
                  ref={composer}
                  id="pt-chat-draft"
                  maxLength={1200}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Nhập tin nhắn..."
                />
                <button
                  className="pt-button pt-primary"
                  disabled={!draft.trim()}
                  type="submit"
                  aria-label="Gửi tin nhắn"
                >
                  <Send size={18} />
                  <span>Gửi</span>
                </button>
              </form>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function Business({ go, products }: { go: Go; products: Product[] }) {
  const [receipt, setReceipt] = useLocal<{
    product: string;
    quantity: string;
    city: string;
    date: string;
    notes: string;
  } | null>("enab-rfq-v1", null);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setReceipt({
      product: String(data.get("product")),
      quantity: String(data.get("quantity")),
      city: String(data.get("city")).trim(),
      date: String(data.get("date")),
      notes: String(data.get("notes")).trim(),
    });
    event.currentTarget.reset();
  }

  return (
    <>
      <Heading
        title="Business"
        description="Tìm nguồn hàng và đặt sản phẩm theo số lượng cho doanh nghiệp."
        go={go}
      />
      <div className="pt-business-hero">
        <div>
          <span className="pt-tag">
            <BriefcaseBusiness size={16} /> enab. Business
          </span>
          <h2>Đặt hàng số lượng lớn</h2>
          <p>
            Chia sẻ nhu cầu để gian hàng có cơ sở trao đổi về số lượng, tùy
            chỉnh và lịch giao.
          </p>
        </div>
        <img src="/story1.jpg" alt="Tay người thợ đang đan sản phẩm thủ công" />
      </div>
      <div className="pt-split">
        <section className="pt-card pt-panel" aria-labelledby="pt-rfq-title">
          <h2 id="pt-rfq-title">Yêu cầu báo giá</h2>
          <p className="pt-muted">
            Điền thông tin dự kiến để tạo yêu cầu báo giá (RFQ).
          </p>
          {receipt && (
            <div className="pt-feedback pt-success" role="status">
              <CheckCircle2 size={20} />
              <div>
                <strong>Đã lưu yêu cầu báo giá mẫu</strong>
                <p>
                  {receipt.product} ·{" "}
                  {Number(receipt.quantity).toLocaleString("vi-VN")} sản phẩm ·{" "}
                  {receipt.city}
                  {receipt.date &&
                    ` · ${receipt.date.split("-").reverse().join("/")}`}
                </p>
                {receipt.notes && <p>{receipt.notes}</p>}
              </div>
            </div>
          )}
          <form className="pt-form" onSubmit={submit}>
            <label>
              Sản phẩm
              <select name="product" required defaultValue="">
                <option value="" disabled>
                  Chọn sản phẩm
                </option>
                {products.map((item) => (
                  <option key={item.id}>{item.name}</option>
                ))}
                <option>Sản phẩm theo yêu cầu</option>
              </select>
            </label>
            <div className="pt-form-row">
              <label>
                Số lượng dự kiến
                <input
                  type="number"
                  min={1}
                  max={1000000}
                  name="quantity"
                  required
                  placeholder="Ví dụ 200"
                />
              </label>
              <label>
                Ngày giao mong muốn <small>(tùy chọn)</small>
                <input type="date" name="date" />
              </label>
            </div>
            <label>
              Tỉnh / thành phố giao hàng
              <input
                name="city"
                required
                maxLength={100}
                pattern=".*\S.*"
                placeholder="Ví dụ Hà Nội"
              />
            </label>
            <label>
              Yêu cầu thêm <small>(tùy chọn)</small>
              <textarea
                name="notes"
                rows={3}
                maxLength={800}
                placeholder="Quy cách, tùy chỉnh hoặc yêu cầu đóng gói"
              />
            </label>
            <div className="pt-feedback pt-info">
              <Info size={18} />
              <span>
                Gian hàng cần xác nhận giá, năng lực cung ứng và lịch giao trước
                khi đặt hàng.
              </span>
            </div>
            <button className="pt-button pt-primary" type="submit">
              Lưu yêu cầu báo giá <ArrowRight size={18} />
            </button>
          </form>
        </section>
        <aside className="pt-card pt-panel pt-business-aside">
          <h2>Chuẩn bị yêu cầu</h2>
          <div>
            <Package size={20} />
            <p>
              <strong>Sản phẩm và số lượng</strong>
              <br />
              Liệt kê mẫu, kích thước, chất liệu và số lượng dự kiến.
            </p>
          </div>
          <div>
            <MapPin size={20} />
            <p>
              <strong>Địa điểm và lịch giao</strong>
              <br />
              Cho biết tỉnh/thành, ngày nhận và số đợt giao nếu có.
            </p>
          </div>
          <div>
            <MessageCircle size={20} />
            <p>
              <strong>Trao đổi với gian hàng</strong>
              <br />
              Xác nhận mẫu, quy cách và phương thức giao trước khi đặt.
            </p>
          </div>
          <button
            className="pt-button pt-outline"
            onClick={() => go("/messages")}
          >
            Mở tin nhắn <ArrowRight size={17} />
          </button>
        </aside>
      </div>
    </>
  );
}

const lessons = [
  {
    id: "listing",
    title: "Đăng sản phẩm đầu tiên",
    duration: "12 phút",
    image: "/story1.jpg",
    summary:
      "Viết tên dễ tìm, chọn ảnh chính và điền thông tin để người mua hiểu sản phẩm.",
    steps: [
      [
        "Đặt tên rõ ràng",
        "Bắt đầu bằng loại sản phẩm và thêm chất liệu hoặc đặc điểm giúp người mua phân biệt. Ví dụ: Cốc gốm men xanh 280 ml.",
      ],
      [
        "Chọn ảnh chính",
        "Đặt sản phẩm trên nền sạch, dùng ánh sáng tự nhiên và chụp đủ toàn bộ sản phẩm. Thêm ảnh cận cảnh chất liệu hoặc đường may.",
      ],
      [
        "Kiểm tra trước khi đăng",
        "Nhập giá, số lượng, kích thước và thời gian chuẩn bị. Đọc lại thông tin trên màn hình nhỏ để kiểm tra các chi tiết quan trọng.",
      ],
    ],
  },
  {
    id: "photo",
    title: "Chụp ảnh bằng điện thoại",
    duration: "8 phút",
    image: "/story2.jpg",
    summary:
      "Tận dụng ánh sáng và bối cảnh đơn giản để ghi lại chất liệu, màu sắc thật.",
    steps: [
      [
        "Chuẩn bị ánh sáng",
        "Chụp gần cửa sổ, tránh ánh nắng chiếu trực tiếp. Tắt bộ lọc màu để giữ màu sản phẩm gần nhất với thực tế.",
      ],
      [
        "Chụp từ nhiều góc",
        "Chụp chính diện, góc nghiêng và một ảnh cận cảnh. Với đồ có dung tích, hãy thể hiện kích thước trong mô tả.",
      ],
    ],
  },
  {
    id: "shipping",
    title: "Đóng gói và giao hàng",
    duration: "10 phút",
    image: "/story3.jpg",
    summary: "Chọn bao bì phù hợp và chuẩn bị thông tin để giao hàng đúng hẹn.",
    steps: [
      [
        "Bảo vệ sản phẩm",
        "Chọn hộp vừa kích thước. Chèn khoảng trống, bọc từng món dễ vỡ và kiểm tra hộp trước khi niêm phong.",
      ],
      [
        "Ghi nhận đơn",
        "Đối chiếu địa chỉ, số lượng và ghi chú. Cập nhật trạng thái khi bàn giao để người mua theo dõi.",
      ],
    ],
  },
];

function Academy({ go, lessonId }: { go: Go; lessonId: string | null }) {
  const [completed, setCompleted] = useLocal<string[]>("enab-lessons-v1", []);
  const lesson = lessons.find((item) => item.id === lessonId);
  if (lesson)
    return (
      <>
        <Heading
          title={lesson.title}
          description={lesson.summary}
          go={go}
          action={
            <button
              className="pt-button pt-outline"
              onClick={() => go("/academy")}
            >
              <ArrowLeft size={18} /> Tất cả bài học
            </button>
          }
        />
        <div className="pt-split">
          <article className="pt-card pt-panel pt-read">
            <span className="pt-tag">
              <BookOpen size={16} /> Bài học dạng văn bản
            </span>
            {lesson.steps.map(([title, content]) => (
              <section key={title}>
                <h2>{title}</h2>
                <p>{content}</p>
              </section>
            ))}
            <button
              className="pt-button pt-primary"
              disabled={completed.includes(lesson.id)}
              onClick={() =>
                setCompleted((previous) =>
                  previous.includes(lesson.id)
                    ? previous
                    : [...previous, lesson.id],
                )
              }
            >
              <CheckCircle2 size={18} />
              {completed.includes(lesson.id)
                ? "Đã hoàn thành"
                : "Đánh dấu đã hoàn thành"}
            </button>
          </article>
          <aside className="pt-card pt-panel pt-academy-aside">
            <img src={lesson.image} alt="" />
            <h2>Thông tin bài học</h2>
            <p>
              <Clock3 size={16} /> {lesson.duration} đọc
            </p>
            <p>
              <FileText size={16} /> {lesson.steps.length} phần
            </p>
            <p role="status">
              <CheckCircle2 size={16} />{" "}
              {completed.includes(lesson.id) ? "Đã hoàn thành" : "Đang học"}
            </p>
          </aside>
        </div>
      </>
    );
  return (
    <>
      <Heading
        title="Academy"
        description="Học kỹ năng bán hàng theo từng tác vụ, theo nhịp của bạn."
        go={go}
      />
      <div className="pt-editorial-hero pt-academy-hero">
        <div>
          <span className="pt-tag">
            <BookOpen size={16} /> enab. Academy
          </span>
          <h2>Học để bán hàng tự tin hơn</h2>
          <p>
            Từ đăng sản phẩm đến giao hàng, mỗi bài học giúp bạn thực hành một
            kỹ năng cụ thể.
          </p>
          <button
            className="pt-button pt-primary"
            onClick={() => go("/academy?lesson=listing")}
          >
            Mở bài học đầu tiên <ArrowRight size={18} />
          </button>
        </div>
        <img
          src="/story1.jpg"
          alt="Người thợ đang hoàn thiện sản phẩm tại xưởng"
        />
      </div>
      <div className="pt-section-top pt-list-heading">
        <h2>Bài học dành cho người bán</h2>
        <p>
          {completed.length}/{lessons.length} bài đã hoàn thành
        </p>
      </div>
      <div className="pt-tiles">
        {lessons.map((item) => (
          <article className="pt-card pt-tile" key={item.id}>
            <img src={item.image} alt="" />
            <div>
              <span className="pt-tile-meta">
                <Clock3 size={15} /> {item.duration}{" "}
                {completed.includes(item.id) && (
                  <>
                    <Check size={15} /> Đã hoàn thành
                  </>
                )}
              </span>
              <h3>{item.title}</h3>
              <p>{item.summary}</p>
              <button
                className="pt-button pt-outline"
                onClick={() => go(`/academy?lesson=${item.id}`)}
              >
                Đọc bài học <ArrowRight size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

const stories = [
  {
    id: "gom",
    image: "/story2.jpg",
    category: "Gốm thủ công",
    title: "Một ngày ở xưởng gốm",
    summary:
      "Theo chân người thợ từ bàn xoay đến công đoạn hoàn thiện một chiếc cốc.",
    body: "Người thợ bắt đầu bằng việc nhào đất và thử độ ẩm trước khi đặt lên bàn xoay. Mỗi dáng cốc cần một lực tay khác nhau, nhất là khi vuốt thành và tạo miệng. Sau khi phơi, người thợ kiểm tra bề mặt, chỉnh dáng và phủ men theo từng mẻ.",
  },
  {
    id: "may",
    image: "/story1.jpg",
    category: "Mây tre đan",
    title: "Từ sợi mây đến chiếc giỏ",
    summary:
      "Sự tỉ mỉ trong từng đường đan và cách chọn sợi cho một vật dụng hằng ngày.",
    body: "Sợi mây được lựa theo độ dẻo và kích thước. Người thợ tạo đáy trước, dựng thành theo khuôn và cố định phần miệng giỏ bằng một hàng đan chắc tay. Mỗi kích thước giỏ đòi hỏi cách sắp xếp nan khác nhau để giữ dáng khi sử dụng.",
  },
  {
    id: "vai",
    image: "/story3.jpg",
    category: "May & thêu",
    title: "Giữ nét riêng trong từng mũi chỉ",
    summary:
      "Những quyết định nhỏ về đường may, chất vải và cách hoàn thiện một chiếc túi.",
    body: "Trước khi may, người thợ thử phối màu chỉ trên một mảnh vải nhỏ. Đường may ở tay cầm được gia cố thêm, sau đó các mép vải được xử lý để túi giữ dáng và dùng được thường xuyên. Mẫu hoàn thiện được kiểm tra bằng cách mở, gấp và thử đựng đồ.",
  },
];

function Community({ go, storyId }: { go: Go; storyId: string | null }) {
  const [saved, setSaved] = useLocal<string[]>("enab-stories-v1", []);
  const [filter, setFilter] = useState<"all" | "saved">("all");
  const story = stories.find((item) => item.id === storyId);
  if (story)
    return (
      <>
        <Heading
          title={story.title}
          description={story.summary}
          go={go}
          action={
            <button
              className="pt-button pt-outline"
              onClick={() => go("/community")}
            >
              <ArrowLeft size={18} /> Tất cả câu chuyện
            </button>
          }
        />
        <article className="pt-card pt-story">
          <img src={story.image} alt={story.category} />
          <div className="pt-panel pt-read">
            <span className="pt-tag">{story.category}</span>
            <p>{story.body}</p>
            <button
              className="pt-button pt-outline"
              aria-pressed={saved.includes(story.id)}
              onClick={() =>
                setSaved((previous) =>
                  previous.includes(story.id)
                    ? previous.filter((id) => id !== story.id)
                    : [...previous, story.id],
                )
              }
            >
              {saved.includes(story.id) ? (
                <>
                  <Check size={18} /> Đã lưu câu chuyện
                </>
              ) : (
                "Lưu câu chuyện"
              )}
            </button>
          </div>
        </article>
      </>
    );
  const visible =
    filter === "saved"
      ? stories.filter((item) => saved.includes(item.id))
      : stories;
  return (
    <>
      <Heading
        title="Community"
        description="Khám phá câu chuyện của những người làm nghề và chia sẻ kinh nghiệm cùng cộng đồng."
        go={go}
      />
      <div className="pt-editorial-hero pt-community-hero">
        <div>
          <span className="pt-tag">
            <Users size={16} /> enab. Community
          </span>
          <h2>Câu chuyện từ bàn làm việc</h2>
          <p>
            Ghép từng mảnh vải, nắn từng khối đất, chọn từng sợi mây. Làm quen
            với công việc đằng sau mỗi sản phẩm.
          </p>
          <button
            className="pt-button pt-primary"
            onClick={() => go("/community?story=gom")}
          >
            Đọc câu chuyện <ArrowRight size={18} />
          </button>
        </div>
        <img src="/story2.jpg" alt="Người thợ làm gốm tại xưởng" />
      </div>
      <div className="pt-section-top pt-list-heading">
        <h2>Câu chuyện người làm</h2>
        <div className="pt-segments" aria-label="Lọc câu chuyện">
          <button
            onClick={() => setFilter("all")}
            aria-pressed={filter === "all"}
          >
            Tất cả
          </button>
          <button
            onClick={() => setFilter("saved")}
            aria-pressed={filter === "saved"}
          >
            Đã lưu ({saved.length})
          </button>
        </div>
      </div>
      {visible.length === 0 && (
        <p className="pt-card pt-panel pt-muted">
          Bạn chưa lưu câu chuyện nào.
        </p>
      )}
      <div className="pt-tiles">
        {visible.map((item) => (
          <article className="pt-card pt-tile" key={item.id}>
            <img src={item.image} alt="" />
            <div>
              <span className="pt-tile-meta">{item.category}</span>
              <h3>{item.title}</h3>
              <p>{item.summary}</p>
              <button
                className="pt-button pt-outline"
                onClick={() => go(`/community?story=${item.id}`)}
              >
                Đọc câu chuyện <ArrowRight size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

type ReviewStatus = "Chờ duyệt" | "Cần bổ sung" | "Đã duyệt";
const reviewRecords: {
  id: string;
  name: string;
  scope: string;
  date: string;
  status: ReviewStatus;
}[] = [
  {
    id: "SEL-001",
    name: "Gốm Nhà Mình",
    scope: "Xác minh người bán",
    date: "12/12/2026",
    status: "Chờ duyệt",
  },
  {
    id: "SKU-002",
    name: "Giỏ mây đan",
    scope: "Xác minh sản phẩm",
    date: "11/12/2026",
    status: "Cần bổ sung",
  },
  {
    id: "SEL-003",
    name: "Vải Và Chỉ",
    scope: "Xác minh người bán",
    date: "09/12/2026",
    status: "Đã duyệt",
  },
];

function Admin({ go }: { go: Go }) {
  const [decisions, setDecisions] = useLocal<
    Record<string, { status: ReviewStatus; reason: string; date: string }>
  >("enab-review-v1", {});
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [decision, setDecision] = useState<ReviewStatus>("Đã duyệt");
  const [reason, setReason] = useState("");
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const records = reviewRecords.map((item) => ({
    ...item,
    status: decisions[item.id]?.status ?? item.status,
  }));
  const active = records.find((item) => item.id === selected);
  const visible = records.filter(
    (item) => filter === "all" || item.status === filter,
  );
  useEffect(() => {
    if (selected) detailHeading.current?.focus();
  }, [selected]);

  function save(event: FormEvent) {
    event.preventDefault();
    if (!selected || !reason.trim()) return;
    setDecisions((previous) => ({
      ...previous,
      [selected]: {
        status: decision,
        reason: reason.trim(),
        date: new Date().toLocaleDateString("vi-VN"),
      },
    }));
    setReason("");
  }

  return (
    <>
      <Heading
        title="Vận hành & xác minh"
        description="Xem và xử lý hồ sơ xác minh trong môi trường mẫu."
        go={go}
      />
      <div className="pt-stats">
        {(["Chờ duyệt", "Cần bổ sung", "Đã duyệt"] as const).map((status) => (
          <button
            className="pt-card pt-stat"
            key={status}
            onClick={() => setFilter(filter === status ? "all" : status)}
            aria-pressed={filter === status}
          >
            <strong>
              {records.filter((item) => item.status === status).length}
            </strong>
            <span>{status}</span>
          </button>
        ))}
      </div>
      <section className="pt-card pt-panel" aria-labelledby="pt-review">
        <div className="pt-section-top">
          <h2 id="pt-review">Hồ sơ xác minh</h2>
          <label className="pt-filter">
            Trạng thái
            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              <option value="all">Tất cả</option>
              {["Chờ duyệt", "Cần bổ sung", "Đã duyệt"].map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="pt-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Hồ sơ</th>
                <th scope="col">Phạm vi</th>
                <th scope="col">Ngày tiếp nhận</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.id}>
                  <th scope="row">
                    <strong>{item.name}</strong>
                    <small>{item.id}</small>
                  </th>
                  <td>{item.scope}</td>
                  <td>{item.date}</td>
                  <td>
                    <span
                      className={`pt-status ${item.status === "Đã duyệt" ? "pt-success" : item.status === "Cần bổ sung" ? "pt-warning" : "pt-info"}`}
                    >
                      {item.status === "Đã duyệt" ? (
                        <CheckCircle2 size={15} />
                      ) : (
                        <Info size={15} />
                      )}
                      {item.status}
                    </span>
                  </td>
                  <td>
                    <button
                      className="pt-button pt-outline"
                      onClick={(event) => {
                        openButton.current = event.currentTarget;
                        setSelected(item.id);
                        setReason("");
                        setDecision("Đã duyệt");
                      }}
                    >
                      Xem hồ sơ
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!visible.length && (
          <p className="pt-muted">Không có hồ sơ ở trạng thái này.</p>
        )}
      </section>
      {active && (
        <section
          className="pt-card pt-panel pt-review-detail"
          aria-labelledby="pt-review-detail"
        >
          <div className="pt-section-top">
            <h2 ref={detailHeading} tabIndex={-1} id="pt-review-detail">
              {active.name} · {active.id}
            </h2>
            <button
              className="pt-button pt-outline"
              onClick={() => {
                setSelected(null);
                openButton.current?.focus();
              }}
            >
              Đóng hồ sơ
            </button>
          </div>
          <p className="pt-muted">
            <LockKeyhole size={16} /> {active.scope} · Thông tin nội bộ
          </p>
          <form className="pt-form" onSubmit={save}>
            <label>
              Quyết định
              <select
                value={decision}
                onChange={(event) =>
                  setDecision(event.target.value as ReviewStatus)
                }
              >
                <option>Đã duyệt</option>
                <option>Cần bổ sung</option>
              </select>
            </label>
            <label>
              Lý do xử lý
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                required
                maxLength={550}
              />
            </label>
            <button
              className="pt-button pt-primary"
              type="submit"
              disabled={!reason.trim()}
            >
              <ShieldCheck size={18} /> Lưu quyết định
            </button>
          </form>
          {decisions[active.id] && (
            <div className="pt-feedback pt-info" role="status">
              <FileText size={18} />
              <div>
                <strong>Nhật ký xử lý gần nhất</strong>
                <p>
                  {decisions[active.id].date} · {decisions[active.id].status} ·{" "}
                  {decisions[active.id].reason}
                </p>
              </div>
            </div>
          )}
        </section>
      )}
    </>
  );
}

const questions = [
  {
    category: "Đơn hàng",
    title: "Tôi theo dõi đơn hàng ở đâu?",
    answer:
      "Vào Tài khoản và chọn Đơn hàng. Mở đơn hàng cần xem để kiểm tra trạng thái, sản phẩm đã đặt và địa chỉ nhận.",
  },
  {
    category: "Gian hàng",
    title: "Tôi liên hệ gian hàng như thế nào?",
    answer:
      "Mở Tin nhắn để tiếp tục cuộc trò chuyện. Bạn có thể hỏi về tình trạng hàng, thông số, tùy chỉnh hoặc ngày giao dự kiến.",
  },
  {
    category: "Giao hàng",
    title: "Phí giao hàng được tính thế nào?",
    answer:
      "Kiểm tra phí giao hàng trong bước thanh toán sau khi chọn địa chỉ nhận. Mức phí có thể thay đổi theo địa chỉ, trọng lượng và phương thức giao.",
  },
  {
    category: "Business",
    title: "Làm sao để yêu cầu báo giá số lượng lớn?",
    answer:
      "Vào Business, chọn sản phẩm và nhập số lượng, tỉnh/thành và ngày giao mong muốn. Gian hàng sẽ cần xác nhận chi tiết trước khi đặt hàng.",
  },
  {
    category: "Xác minh",
    title: "Nhãn xác minh người bán có ý nghĩa gì?",
    answer:
      "Nhãn xác minh người bán cho biết danh tính và quyền bán của gian hàng đã được xem xét. Xem thông tin sản phẩm và đánh giá đơn hàng để cân nhắc chất lượng.",
  },
];

function Help({ go }: { go: Go }) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLocaleLowerCase("vi");
  const visible = questions.filter((item) =>
    `${item.title} ${item.category} ${item.answer}`
      .toLocaleLowerCase("vi")
      .includes(normalized),
  );
  return (
    <>
      <Heading
        title="Trợ giúp"
        description="Tìm câu trả lời về đơn hàng, gian hàng và các dịch vụ trên enab."
        go={go}
      />
      <div className="pt-help-hero">
        <span className="pt-tag">
          <Headphones size={16} /> Trung tâm trợ giúp
        </span>
        <h2>Bạn cần trợ giúp về điều gì?</h2>
        <label htmlFor="pt-help-query" className="pt-sr-only">
          Tìm câu hỏi
        </label>
        <div className="pt-search">
          <Search size={20} />
          <input
            id="pt-help-query"
            type="search"
            placeholder="Tìm theo chủ đề hoặc câu hỏi"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>
      <div className="pt-split">
        <section className="pt-card pt-panel">
          <h2>{normalized ? "Kết quả tìm kiếm" : "Câu hỏi thường gặp"}</h2>
          {visible.map((item) => (
            <details className="pt-question" key={item.title}>
              <summary>
                {item.title}
                <ChevronDown size={18} />
              </summary>
              <p>{item.answer}</p>
            </details>
          ))}
          {visible.length === 0 && (
            <p className="pt-muted" role="status">
              Không tìm thấy câu hỏi phù hợp.
            </p>
          )}
        </section>
        <aside className="pt-card pt-panel">
          <span className="pt-icon-tile">
            <MessageCircle size={21} />
          </span>
          <h2>Trao đổi với gian hàng</h2>
          <p className="pt-muted">
            Hỏi trực tiếp về sản phẩm, đơn hàng hoặc yêu cầu tùy chỉnh.
          </p>
          <button
            className="pt-button pt-outline"
            onClick={() => go("/messages")}
          >
            Mở tin nhắn <ArrowRight size={17} />
          </button>
        </aside>
      </div>
    </>
  );
}

export default function Portals({
  path,
  go,
  products,
}: {
  path: string;
  go: Go;
  products: Product[];
}) {
  const [route, query] = path.split("?");
  const params = new URLSearchParams(query);
  let content: ReactNode;
  switch (route) {
    case "/messages":
      content = <Inbox go={go} products={products} params={params} />;
      break;
    case "/business":
      content = <Business go={go} products={products} />;
      break;
    case "/academy":
      content = <Academy go={go} lessonId={params.get("lesson")} />;
      break;
    case "/community":
      content = <Community go={go} storyId={params.get("story")} />;
      break;
    case "/admin":
      content = <Admin go={go} />;
      break;
    default:
      content = <Help go={go} />;
  }
  return (
    <div className="portals">
      <div className="pt-shell">{content}</div>
    </div>
  );
}
