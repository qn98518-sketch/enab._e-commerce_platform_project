"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Flag, MessageCircle } from "lucide-react";
import { Heading, useLocal, type Go } from "./PortalUI";

const exercises: Record<string, string[]> = {
  listing: [
    "Viết tên sản phẩm rõ ràng",
    "Mô tả chất liệu và kích thước",
    "Kiểm tra giá và số lượng",
  ],
  photo: [
    "Chụp dưới ánh sáng tự nhiên",
    "Chụp chính diện và cận cảnh",
    "Viết mô tả ảnh",
  ],
  shipping: [
    "Chọn bao bì vừa kích thước",
    "Đối chiếu địa chỉ và số lượng",
    "Chuẩn bị thông tin bàn giao",
  ],
};

export function AcademyExercise({ lessonId }: { lessonId: string }) {
  const [answers, setAnswers] = useLocal<Record<string, string[]>>(
    "enab-practice-v1",
    {},
  );
  const selected = answers[lessonId] ?? [];
  const tasks = exercises[lessonId] ?? [];
  return (
    <fieldset className="pt-checklist">
      <legend>Bài thực hành</legend>
      <p role="status">
        {selected.length}/{tasks.length} việc đã thực hành
      </p>
      {tasks.map((task) => (
        <label key={task}>
          <input
            type="checkbox"
            checked={selected.includes(task)}
            onChange={(event) => {
              const checked = event.currentTarget.checked;
              setAnswers((previous) => ({
                ...previous,
                [lessonId]: checked
                  ? [...(previous[lessonId] ?? []), task]
                  : previous[lessonId].filter((value) => value !== task),
              }));
            }}
          />
          {task}
        </label>
      ))}
    </fieldset>
  );
}

const sessions = [
  {
    id: "photo",
    title: "Chụp ảnh sản phẩm bằng điện thoại",
    description: "20/12/2026 · 10:00 · Trực tuyến",
    detail: "Thực hành chụp ảnh và nhận góp ý về ánh sáng, màu sắc và bố cục.",
  },
  {
    id: "shipping",
    title: "Chuẩn bị đơn hàng đầu tiên",
    description: "23/12/2026 · 14:00 · Trực tuyến",
    detail: "Cùng kiểm tra một đơn mẫu từ đóng gói đến bàn giao.",
  },
];

function Back({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="pt-button pt-outline" href={href}>
      <ArrowLeft size={17} /> {children}
    </a>
  );
}

export function AcademySessions({ go }: { go: Go }) {
  const [registered, setRegistered] = useLocal<string[]>(
    "enab-session-signup-v1",
    [],
  );
  return (
    <>
      <Heading
        title="Buổi học & chuyên gia"
        description="Đăng ký thử một buổi thực hành trực tuyến."
        go={go}
        action={<Back href="/academy">Academy</Back>}
      />
      <div className="pt-split">
        <section className="pt-card pt-panel">
          <h2>Lịch buổi học mẫu</h2>
          <ul className="pt-work-list">
            {sessions.map((session) => {
              const signedUp = registered.includes(session.id);
              return (
                <li key={session.id}>
                  <h3>{session.title}</h3>
                  <p className="pt-muted">{session.description}</p>
                  <p>{session.detail}</p>
                  <button
                    className={`pt-button ${signedUp ? "pt-outline" : "pt-primary"}`}
                    onClick={() =>
                      setRegistered((previous) =>
                        signedUp
                          ? previous.filter((id) => id !== session.id)
                          : [...previous, session.id],
                      )
                    }
                  >
                    {signedUp ? "Hủy đăng ký" : "Đăng ký buổi học"}
                  </button>
                  <p className="pt-muted" role="status">
                    {signedUp ? "Đã đăng ký trong bản mẫu." : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
        <aside className="pt-card pt-panel">
          <h2>Hỗ trợ cá nhân</h2>
          <p>Chọn mentor theo kỹ năng và mô tả phần bạn muốn thực hành.</p>
          <a className="pt-button pt-outline" href="/community?view=resources">
            Tìm mentor <ArrowRight size={17} />
          </a>
        </aside>
      </div>
    </>
  );
}

const topics = ["Đăng sản phẩm", "Đóng gói", "Mua sắm"] as const;
type Post = {
  id: string;
  title: string;
  body: string;
  topic: string;
  author: string;
  comments: string[];
};
type Report = { postId: string; title: string; reason: string };
type Moderation = Record<
  string,
  { state: "Ẩn bài" | "Giữ bài"; note: string; date: string }
>;
const samplePosts: Post[] = [
  {
    id: "photo",
    title: "Chụp ảnh đồ thủ công khi trời thiếu sáng?",
    body: "Mình dùng điện thoại để chụp giỏ mây. Các bạn thường đặt đèn ở đâu để ảnh vẫn giữ đúng màu?",
    topic: "Đăng sản phẩm",
    author: "Nhà Mây",
    comments: [
      "Mình đặt một tấm giấy trắng bên đối diện cửa sổ để giảm bóng đậm.",
    ],
  },
  {
    id: "pack",
    title: "Cách đóng gói cốc gốm khi gửi xa",
    body: "Mình đang thử hộp hai lớp và giấy chèn. Mọi người có kinh nghiệm chọn kích thước hộp cho một chiếc cốc không?",
    topic: "Đóng gói",
    author: "Gốm Nhà Mình",
    comments: [],
  },
];
const getText = (data: FormData, name: string) =>
  String(data.get(name) ?? "").trim();

export function CommunityBoard({
  go,
  postId,
}: {
  go: Go;
  postId: string | null;
}) {
  const [posts, setPosts] = useLocal<Post[]>(
    "enab-community-posts-v1",
    samplePosts,
  );
  const [reports, setReports] = useLocal<Report[]>(
    "enab-community-reports-v1",
    [],
  );
  const [moderation] = useLocal<Moderation>("enab-community-moderation-v1", {});
  const [topic, setTopic] = useState("");
  const [composing, setComposing] = useState(false);
  const [reporting, setReporting] = useState(false);
  const visible = posts.filter(
    (post) => moderation[post.id]?.state !== "Ẩn bài",
  );
  const post = visible.find((item) => item.id === postId);
  const reported = reports.some((item) => item.postId === postId);

  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = getText(data, "title");
    const body = getText(data, "body");
    if (!title || !body) return;
    setPosts((previous) => [
      {
        id: crypto.randomUUID(),
        title,
        body,
        topic: getText(data, "topic"),
        author: "Bạn",
        comments: [],
      },
      ...previous,
    ]);
    setTopic("");
    setComposing(false);
  }

  if (postId)
    return (
      <>
        <Heading
          title={post?.title ?? "Bài viết không có sẵn"}
          description={
            post
              ? `${post.topic} · ${post.author}`
              : "Bài viết đã bị ẩn hoặc đã được gỡ."
          }
          go={go}
          action={<Back href="/community?view=board">Bảng tin</Back>}
        />
        {post && (
          <article className="pt-card pt-panel">
            <p className="pt-user-text">{post.body}</p>
            <button
              className="pt-button pt-outline"
              aria-expanded={reporting}
              disabled={reported}
              onClick={() => setReporting(!reporting)}
            >
              <Flag size={16} />{" "}
              {reported ? "Đã gửi báo cáo mẫu" : "Báo cáo bài viết"}
            </button>
            {reporting && (
              <form
                className="pt-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const reason = getText(
                    new FormData(event.currentTarget),
                    "reason",
                  );
                  if (!reason) return;
                  setReports((previous) => [
                    ...previous,
                    { postId: post.id, title: post.title, reason },
                  ]);
                  setReporting(false);
                }}
              >
                <label>
                  Lý do báo cáo
                  <select name="reason" required defaultValue="">
                    <option value="" disabled>
                      Chọn lý do
                    </option>
                    <option>Nội dung không phù hợp</option>
                    <option>Thông tin sai lệch</option>
                    <option>Tiết lộ thông tin riêng tư</option>
                  </select>
                </label>
                <button className="pt-button pt-primary">Gửi báo cáo</button>
              </form>
            )}
            <h2>Bình luận ({post.comments.length})</h2>
            {post.comments.length ? (
              <ul className="pt-work-list" aria-live="polite">
                {post.comments.map((comment, index) => (
                  <li className="pt-user-text" key={index}>
                    {comment}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pt-muted">Chưa có bình luận.</p>
            )}
            <form
              className="pt-form"
              onSubmit={(event) => {
                event.preventDefault();
                const comment = getText(
                  new FormData(event.currentTarget),
                  "comment",
                );
                if (!comment) return;
                setPosts((previous) =>
                  previous.map((item) =>
                    item.id === post.id
                      ? { ...item, comments: [...item.comments, comment] }
                      : item,
                  ),
                );
                event.currentTarget.reset();
              }}
            >
              <label>
                Viết bình luận
                <textarea name="comment" rows={3} maxLength={600} required />
              </label>
              <button className="pt-button pt-primary">Đăng bình luận</button>
            </form>
          </article>
        )}
      </>
    );

  return (
    <>
      <Heading
        title="Bảng tin & hỏi đáp"
        description="Đặt câu hỏi và chia sẻ kinh nghiệm. Bài viết mẫu được lưu trên trình duyệt này."
        go={go}
        action={<Back href="/community">Community</Back>}
      />
      <section className="pt-card pt-panel">
        <div className="pt-section-top">
          <label className="pt-filter">
            Nhóm chủ đề
            <select
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
            >
              <option value="">Tất cả</option>
              {topics.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <button
            className="pt-button pt-primary"
            aria-expanded={composing}
            onClick={() => setComposing(!composing)}
          >
            {composing ? "Đóng biểu mẫu" : "Viết bài"}
          </button>
        </div>
        {composing && (
          <form className="pt-form" onSubmit={publish}>
            <label>
              Tiêu đề
              <input name="title" required maxLength={120} />
            </label>
            <label>
              Chủ đề
              <select name="topic" defaultValue={topic || topics[0]}>
                {topics.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              Nội dung
              <textarea name="body" required rows={4} maxLength={2000} />
            </label>
            <button className="pt-button pt-primary">Đăng bài</button>
          </form>
        )}
        <ul className="pt-work-list">
          {visible
            .filter((item) => !topic || item.topic === topic)
            .map((item) => (
              <li key={item.id}>
                <p className="pt-muted">
                  {item.topic} · {item.author}
                </p>
                <h2>
                  <a
                    className="pt-text-link"
                    href={`/community?view=board&post=${item.id}`}
                  >
                    {item.title}
                  </a>
                </h2>
                <p>
                  <MessageCircle size={16} /> {item.comments.length} bình luận
                </p>
              </li>
            ))}
        </ul>
        {!visible.some((item) => !topic || item.topic === topic) && (
          <p role="status">Chưa có bài viết trong chủ đề này.</p>
        )}
      </section>
    </>
  );
}

const mentors = [
  {
    id: "listing",
    name: "Mai Anh",
    area: "Đăng sản phẩm & chụp ảnh",
    detail: "Góp ý tên, ảnh, mô tả và thông tin sản phẩm trước khi đăng.",
  },
  {
    id: "shipping",
    name: "Hoàng Minh",
    area: "Đóng gói & vận hành",
    detail: "Hỗ trợ lập danh sách kiểm tra từ lúc nhận đơn đến khi bàn giao.",
  },
];

export function CommunityResources({ go }: { go: Go }) {
  const [requests, setRequests] = useLocal<Record<string, string>>(
    "enab-mentor-requests-v1",
    {},
  );
  const [selected, setSelected] = useState("");
  return (
    <>
      <Heading
        title="Mentor & nguồn lực"
        description="Tìm hỗ trợ theo công việc bạn đang thực hiện."
        go={go}
        action={<Back href="/community">Community</Back>}
      />
      <div className="pt-split">
        <section className="pt-card pt-panel">
          <h2>Danh sách mentor mẫu</h2>
          <ul className="pt-work-list">
            {mentors.map((mentor) => (
              <li key={mentor.id}>
                <p className="pt-muted">{mentor.area}</p>
                <h3>{mentor.name}</h3>
                <p>{mentor.detail}</p>
                <button
                  className="pt-button pt-outline"
                  aria-expanded={selected === mentor.id}
                  onClick={() =>
                    setSelected(selected === mentor.id ? "" : mentor.id)
                  }
                >
                  {requests[mentor.id] ? "Cập nhật yêu cầu" : "Yêu cầu hỗ trợ"}
                </button>
                {selected === mentor.id && (
                  <form
                    className="pt-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const note = getText(
                        new FormData(event.currentTarget),
                        "mentor",
                      );
                      if (!note) return;
                      setRequests((previous) => ({
                        ...previous,
                        [mentor.id]: note,
                      }));
                      setSelected("");
                    }}
                  >
                    <label>
                      Bạn cần hỗ trợ việc gì?
                      <textarea
                        name="mentor"
                        rows={3}
                        required
                        maxLength={600}
                        defaultValue={requests[mentor.id] ?? ""}
                      />
                    </label>
                    <button className="pt-button pt-primary">
                      Lưu yêu cầu mẫu
                    </button>
                  </form>
                )}
                {requests[mentor.id] && (
                  <p className="pt-muted" role="status">
                    Đã lưu yêu cầu trên thiết bị này.
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
        <aside className="pt-card pt-panel">
          <h2>Danh bạ nguồn lực</h2>
          <ul className="pt-work-list">
            <li>
              <a className="pt-text-link" href="/academy?view=courses">
                Tài liệu cho người bán
              </a>
            </li>
            <li>
              <a className="pt-text-link" href="/academy?view=sessions">
                Lịch sự kiện & workshop
              </a>
            </li>
            <li>
              <a className="pt-text-link" href="/help">
                Phản hồi & hỗ trợ enab.
              </a>
            </li>
          </ul>
        </aside>
      </div>
    </>
  );
}

const adminSections = [
  ["home", "Tổng quan"],
  ["verify", "Xác minh"],
  ["people", "Người dùng"],
  ["catalogue", "Sản phẩm & gian hàng"],
  ["content", "Nội dung"],
  ["orders", "Đơn hàng"],
  ["finance", "Tài chính"],
  ["support", "Hỗ trợ"],
  ["moderation", "Kiểm duyệt"],
  ["learning", "Học liệu & đối tác"],
  ["reporting", "Báo cáo & dữ liệu"],
  ["journal", "Nhật ký"],
  ["access", "Vai trò"],
  ["login", "Đăng nhập quản trị"],
] as const;

type AdminTask = [id: string, title: string, detail: string];
const adminTasks: Record<string, AdminTask[]> = {
  people: [
    [
      "USR-104",
      "Hồ sơ người mua",
      "Kiểm tra yêu cầu cập nhật thông tin liên hệ. Hồ sơ sử dụng dữ liệu mẫu.",
    ],
    [
      "SEL-108",
      "Quyền bán & đại diện",
      "Đối chiếu phạm vi quyền bán trước khi tiếp nhận yêu cầu xét duyệt.",
    ],
    [
      "ID-402",
      "Đồng thuận công khai",
      "Kiểm tra thời hạn đồng thuận trước khi đăng nhãn trên gian hàng.",
    ],
    [
      "APL-021",
      "Tái xác minh & kháng nghị",
      "Đọc giải trình của gian hàng trước khi chuyển yêu cầu tái xác minh.",
    ],
  ],
  catalogue: [
    [
      "CAT-031",
      "Ngành hàng & thuộc tính",
      "Xem xét bổ sung thuộc tính chất liệu cho nhóm sản phẩm thủ công.",
    ],
    [
      "SKU-324",
      "Duyệt sản phẩm",
      "Kiểm tra mô tả, ảnh và thông tin số lượng của bộ quà tặng.",
    ],
    [
      "SKU-412",
      "Sản phẩm bị báo cáo",
      "Đối chiếu báo cáo ảnh sai với mô tả sản phẩm trước khi đề xuất thu hồi.",
    ],
    [
      "STO-103",
      "Quản lý gian hàng",
      "Kiểm tra ảnh bìa, giới thiệu và thông tin liên hệ của gian hàng.",
    ],
  ],
  content: [
    [
      "CMS-501",
      "Banner trang chủ",
      "Kiểm tra nội dung và đích liên kết của banner trước khi đưa vào lịch hiển thị.",
    ],
    [
      "COL-134",
      "Bộ sưu tập nổi bật",
      "Kiểm tra gian hàng và sản phẩm được đưa vào bộ sưu tập.",
    ],
    [
      "STY-112",
      "Câu chuyện & đồng thuận",
      "Đối chiếu nguồn ảnh và đồng thuận công bố câu chuyện.",
    ],
    [
      "PRO-206",
      "Voucher & khuyến mại",
      "Kiểm tra giới hạn áp dụng, thời điểm bắt đầu và ngày hết hạn.",
    ],
    [
      "POL-041",
      "Bài trợ giúp & chính sách",
      "Đọc lại hướng dẫn đổi trả sau thay đổi về trạng thái giao nhận.",
    ],
    [
      "REV-012",
      "Báo cáo đánh giá",
      "So sánh đánh giá được báo cáo với thông tin đơn hàng mẫu.",
    ],
  ],
  orders: [
    [
      "ORD-105",
      "Chi tiết đơn hàng",
      "Đơn mẫu đang chờ đóng gói. Xem xét ghi chú của người mua trước khi chuyển xử lý.",
    ],
    [
      "DLV-221",
      "Ngoại lệ giao nhận",
      "Người mua yêu cầu hẹn lại sau lần giao không thành công.",
    ],
    [
      "RET-207",
      "Đổi trả & hoàn tiền",
      "Đối chiếu yêu cầu trả một phần với số lượng trong đơn mẫu.",
    ],
    [
      "DSP-018",
      "Tranh chấp & kháng nghị",
      "Tổng hợp mô tả của hai bên và kiểm tra chứng cứ cần bổ sung.",
    ],
    [
      "SHIP-021",
      "Đối tác vận chuyển",
      "Xem lại thời gian đáp ứng của đối tác trong khu vực giao hàng thử nghiệm.",
    ],
    [
      "RFQ-351",
      "Giám sát yêu cầu báo giá",
      "Yêu cầu mẫu đang chờ nhà cung cấp xác nhận thời gian chuẩn bị.",
    ],
  ],
  finance: [
    [
      "PAY-136",
      "Giao dịch thanh toán",
      "Đối chiếu thanh toán thử nghiệm với giá trị đơn mẫu 280.000 ₫.",
    ],
    [
      "REC-214",
      "Đối soát sai lệch",
      "Xem lại phí giao hàng của đơn trước khi xác nhận chênh lệch.",
    ],
    [
      "SET-145",
      "Chi trả & điều chỉnh",
      "Kiểm tra tổng tiền thực nhận trong đợt đối soát mẫu.",
    ],
    [
      "FEE-017",
      "Phí & ưu đãi",
      "Xem lại khoản giảm phí đang được tính cho gian hàng mẫu.",
    ],
  ],
  support: [
    [
      "SUP-027",
      "Yêu cầu hỗ trợ đang mở",
      "Người bán cần hướng dẫn nhập mô tả ảnh sản phẩm.",
    ],
    [
      "AST-105",
      "Trợ giúp theo quyền",
      "Kiểm tra tác vụ được chia sẻ và thời hạn trước khi hỗ trợ người bán.",
    ],
    [
      "QA-078",
      "Chất lượng hỗ trợ",
      "Đọc phản hồi sau khi hoàn thành một yêu cầu hỗ trợ đóng gói.",
    ],
  ],
  learning: [
    [
      "ACA-104",
      "Học liệu & bài học",
      "Rà soát bản chữ của bài chụp ảnh sản phẩm trước khi công bố.",
    ],
    [
      "MEN-204",
      "Mentor & đối tác",
      "Đối chiếu lĩnh vực hỗ trợ và khung thời gian tư vấn của mentor.",
    ],
  ],
  reporting: [
    [
      "DAT-059",
      "Dữ liệu & đồng thuận",
      "Rà soát dữ liệu nào đã có đồng thuận công khai, chỉ sử dụng dữ liệu mẫu.",
    ],
    [
      "IMP-101",
      "Báo cáo tác động",
      "Xác định số liệu có bằng chứng trước khi tổng hợp báo cáo.",
    ],
    [
      "OPS-102",
      "Báo cáo vận hành",
      "Tổng hợp hồ sơ đang chờ trong các hàng đợi thử nghiệm.",
    ],
    [
      "BCK-031",
      "Lưu trữ & phục hồi",
      "Rà soát lịch sao lưu và mô tả trường hợp phục hồi trong bản mẫu.",
    ],
  ],
};

export function AdminNavigation({ active }: { active: string }) {
  return (
    <nav
      className="pt-route-links pt-admin-links"
      aria-label="Điều hướng quản trị"
    >
      {adminSections.map(([key, label]) => (
        <a
          key={key}
          href={key === "home" ? "/admin" : `/admin?section=${key}`}
          aria-current={active === key ? "page" : undefined}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}

export type AdminDecision = {
  id: string;
  state: string;
  note: string;
  date: string;
};

export function AdminOperations({
  section,
  go,
}: {
  section: string | null;
  go: Go;
}) {
  const activeSection =
    adminSections.find(([key]) => key === section) ?? adminSections[0];
  const [key, title] = activeSection;
  const [log, setLog] = useLocal<AdminDecision[]>("enab-admin-log-v1", []);
  const [tickets] = useLocal<HelpTicket[]>("enab-help-tickets-v1", []);
  const [reports] = useLocal<Report[]>("enab-community-reports-v1", []);
  const [moderation, setModeration] = useLocal<Moderation>(
    "enab-community-moderation-v1",
    {},
  );
  const [role, setRole] = useLocal("enab-admin-preview-role-v1", "");
  const [roleError, setRoleError] = useState("");
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState("");
  const tasks =
    key === "moderation"
      ? reports.map(({ postId, title, reason }): AdminTask => [
          postId,
          title,
          reason,
        ])
      : key === "support"
        ? [
            ...tickets.map(({ id, title, detail }): AdminTask => [
              id,
              title,
              detail,
            ]),
            ...adminTasks.support,
          ]
        : (adminTasks[key] ?? []);
  const visible = tasks.filter(([id, name]) =>
    `${id} ${name}`
      .toLocaleLowerCase("vi")
      .includes(filter.trim().toLocaleLowerCase("vi")),
  );
  const canEdit = role === "" || role === "Điều phối";
  const task = visible.find(([id]) => id === selected);
  const latest = log.find((record) => record.id === selected);

  function saveDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!task || !canEdit) return;
    const data = new FormData(event.currentTarget);
    const note = getText(data, "note");
    const state = getText(data, "state");
    if (!note || !state) return;
    const date = new Intl.DateTimeFormat("vi-VN", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "Asia/Bangkok",
    }).format(new Date());
    setLog((previous) => [{ id: task[0], state, note, date }, ...previous]);
    if (key === "moderation" && (state === "Ẩn bài" || state === "Giữ bài")) {
      setModeration((previous) => ({
        ...previous,
        [task[0]]: { state, note, date },
      }));
    }
    event.currentTarget.reset();
  }

  let content: ReactNode;
  if (key === "home") {
    content = (
      <section className="pt-card pt-panel">
        <h2>Hàng đợi công việc</h2>
        <ul className="pt-work-list">
          {adminSections
            .filter(
              ([id]) =>
                id in adminTasks || id === "moderation" || id === "verify",
            )
            .map(([id, label]) => (
              <li className="pt-queue-row" key={id}>
                <a className="pt-text-link" href={`/admin?section=${id}`}>
                  {label}
                </a>
                <span className="pt-muted">
                  {id === "verify"
                    ? "Hồ sơ xác minh"
                    : `${id === "moderation" ? reports.length : adminTasks[id].length + (id === "support" ? tickets.length : 0)} mục`}
                </span>
              </li>
            ))}
        </ul>
      </section>
    );
  } else if (key === "access" || key === "login") {
    content = (
      <section className="pt-card pt-panel">
        <h2>Phiên quản trị mẫu</h2>
        <p>
          Chọn vai trò để xem các thao tác trong hàng đợi. Phiên này chỉ thay
          đổi giao diện trên thiết bị hiện tại.
        </p>
        <form
          className="pt-form"
          onSubmit={(event) => {
            event.preventDefault();
            const next = getText(new FormData(event.currentTarget), "role");
            try {
              localStorage.setItem(
                "enab-admin-preview-role-v1",
                JSON.stringify(next),
              );
              setRole(next);
              setRoleError("");
              if (key === "login") go("/admin");
            } catch {
              setRoleError("Không thể lưu vai trò trên thiết bị này.");
            }
          }}
        >
          <label>
            Vai trò
            <select key={role} name="role" defaultValue={role || "Điều phối"}>
              <option>Điều phối</option>
              <option>Chỉ xem</option>
            </select>
          </label>
          <button className="pt-button pt-primary">Mở phiên mẫu</button>
          {roleError && <p role="alert">{roleError}</p>}
          <p role="status">Vai trò đang xem: {role || "Điều phối"}</p>
        </form>
      </section>
    );
  } else if (key === "journal") {
    content = (
      <section className="pt-card pt-panel">
        <h2>Quyết định đã lưu</h2>
        {log.length ? (
          <ul className="pt-work-list">
            {log.map((record, index) => (
              <li className="pt-user-text" key={index}>
                <strong>
                  {record.id} · {record.state}
                </strong>
                <p>{record.note}</p>
                <small>{record.date}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pt-muted">Chưa có quyết định nào trong phiên mẫu.</p>
        )}
      </section>
    );
  } else {
    content = (
      <div className="pt-split">
        <section className="pt-card pt-panel">
          <h2>Hàng đợi</h2>
          <label className="pt-search-label">
            Tìm theo tên hoặc mã
            <input
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </label>
          {visible.length === 0 && <p role="status">Không có mục phù hợp.</p>}
          <ul className="pt-work-list">
            {visible.map(([id, name]) => (
              <li className="pt-queue-row" key={id}>
                <div>
                  <h3>{name}</h3>
                  <p className="pt-muted">
                    {log.find((record) => record.id === id)?.state ??
                      "Chờ xử lý"}
                  </p>
                </div>
                <button
                  className="pt-button pt-outline"
                  aria-pressed={selected === id}
                  onClick={() => setSelected(id)}
                >
                  Xem chi tiết
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="pt-card pt-panel">
          <h2>{task?.[1] ?? "Chi tiết"}</h2>
          {task ? (
            <>
              <p className="pt-user-text">{task[2]}</p>
              <p role="status">
                {latest
                  ? `${latest.state} · ${latest.note}`
                  : "Đang chờ quyết định."}
              </p>
              {canEdit ? (
                <form className="pt-form" key={task[0]} onSubmit={saveDecision}>
                  <label>
                    Quyết định
                    <select name="state" defaultValue="" required>
                      <option value="" disabled>
                        Chọn trạng thái
                      </option>
                      {(key === "moderation"
                        ? ["Giữ bài", "Ẩn bài"]
                        : ["Đang xử lý", "Cần bổ sung", "Đã hoàn tất"]
                      ).map((state) => (
                        <option key={state}>{state}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Ghi chú
                    <textarea name="note" rows={3} maxLength={600} required />
                  </label>
                  <button className="pt-button pt-primary">
                    Lưu quyết định
                  </button>
                </form>
              ) : (
                <p>Vai trò chỉ xem.</p>
              )}
            </>
          ) : (
            <p className="pt-muted">Chọn một mục để xem thông tin xử lý.</p>
          )}
        </section>
      </div>
    );
  }

  return (
    <>
      <Heading
        title={key === "home" ? "Quản trị enab." : title}
        description="Dữ liệu vận hành minh họa. Thao tác được lưu trên trình duyệt này."
        go={go}
      />
      {key !== "login" && <AdminNavigation active={key} />}
      {content}
    </>
  );
}

type HelpTicket = { id: string; topic: string; title: string; detail: string };

export function HelpRequests({
  go,
  view,
  verification,
}: {
  go: Go;
  view: "new" | "tickets";
  verification: boolean;
}) {
  const [tickets, setTickets] = useLocal<HelpTicket[]>(
    "enab-help-tickets-v1",
    [],
  );
  const [log] = useLocal<AdminDecision[]>("enab-admin-log-v1", []);
  const [sentId, setSentId] = useState("");

  if (view === "tickets")
    return (
      <>
        <Heading
          title="Yêu cầu hỗ trợ của tôi"
          description="Theo dõi yêu cầu đã lưu trên thiết bị này."
          go={go}
          action={<Back href="/help">Trợ giúp</Back>}
        />
        <section className="pt-card pt-panel">
          <a href="/help?view=new" className="pt-button pt-primary">
            Gửi yêu cầu mới
          </a>
          {!tickets.length && (
            <p role="status">Bạn chưa gửi yêu cầu hỗ trợ nào.</p>
          )}
          <ul className="pt-work-list">
            {tickets.map((ticket) => (
              <li key={ticket.id}>
                <details className="pt-question">
                  <summary>{ticket.title}</summary>
                  <p className="pt-muted">
                    {ticket.id} · {ticket.topic} ·{" "}
                    {log.find((entry) => entry.id === ticket.id)?.state ??
                      "Chờ xử lý"}
                  </p>
                  <p className="pt-user-text">{ticket.detail}</p>
                </details>
              </li>
            ))}
          </ul>
        </section>
      </>
    );

  return (
    <>
      <Heading
        title={
          verification ? "Báo cáo thông tin xác minh" : "Gửi yêu cầu hỗ trợ"
        }
        description="Mô tả vấn đề và cung cấp mã liên quan nếu có. Yêu cầu được lưu trong trình duyệt."
        go={go}
        action={<Back href="/help">Trợ giúp</Back>}
      />
      <section className="pt-card pt-panel">
        {sentId ? (
          <>
            <p role="status">Đã lưu yêu cầu {sentId}.</p>
            <a className="pt-button pt-primary" href="/help?view=tickets">
              Theo dõi yêu cầu
            </a>
          </>
        ) : (
          <form
            className="pt-form"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const title = getText(data, "title");
              const detail = getText(data, "detail");
              if (!title || !detail) return;
              const id = "SUP-" + crypto.randomUUID().slice(0, 8).toUpperCase();
              setTickets((previous) => [
                { id, title, detail, topic: getText(data, "topic") },
                ...previous,
              ]);
              setSentId(id);
            }}
          >
            <label>
              Chủ đề
              <select
                name="topic"
                defaultValue={verification ? "Xác minh" : "Đơn hàng"}
              >
                {["Đơn hàng", "Gian hàng", "Trợ năng", "Xác minh", "Khác"].map(
                  (topic) => (
                    <option key={topic}>{topic}</option>
                  ),
                )}
              </select>
            </label>
            <label>
              Tiêu đề
              <input name="title" required maxLength={120} />
            </label>
            <label>
              Mô tả
              <textarea name="detail" required maxLength={2000} rows={5} />
            </label>
            <button className="pt-button pt-primary">Gửi yêu cầu mẫu</button>
          </form>
        )}
      </section>
    </>
  );
}
