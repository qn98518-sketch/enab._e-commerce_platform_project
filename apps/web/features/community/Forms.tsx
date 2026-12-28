import { useState } from "react";
import { academyRequest, type Course } from "@/features/academy/api";
import {
  link,
  field,
  date,
  kinds,
  status,
  payload,
  type Mine,
  type Entry,
  type Live,
  type Queue,
  type Send,
} from "./model";
import s from "./community.module.css";
type Props = { mine: Mine; send: Send; busy: boolean };
export function Composer({
  mine,
  send,
  busy,
  kind,
  groups,
  topics,
  group,
  courses,
  lives = [],
}: {
  kind: string;
  groups: Entry[];
  topics: Entry[];
  group: string;
  courses: Course[];
  lives?: Live[];
} & Props) {
  const post = kind === "post";
  return (
    <form
      className={s.box}
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget),
          course = field(d, "course"),
          live = field(d, "live"),
          media = field(d, "media");
        const parts = [field(d, "body")];
        if (media) parts.push(`![Hình ảnh đính kèm](${media})`);
        if (course) parts.push("/academy?view=course&course=" + course);
        if (live) parts.push("/community?view=live&id=" + live);
        const body = parts.join("\n\n");
        void send(
          "/records",
          payload(
            kind,
            field(d, "title"),
            body,
            null,
            field(d, "group") || null,
            field(d, "topic") || null,
          ),
          "Đã gửi nội dung để kiểm duyệt.",
          link("activity"),
        );
      }}
    >
      <h2>{post ? "Tạo bài đăng" : "Đề xuất " + kinds[kind]?.toLowerCase()}</h2>
      {post && (
        <div className={s.pair}>
          <label>
            Nhóm
            <select name="group" defaultValue={group}>
              <option value="">Cộng đồng chung</option>
              {groups
                .filter((g) => mine.groups.includes(g.id))
                .map((g) => (
                  <option value={g.id} key={g.id}>
                    {g.title}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Chủ đề
            <select name="topic">
              <option value="">Thảo luận chung</option>
              {topics.map((g) => (
                <option value={g.id} key={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <label>
        {post ? "Tiêu đề" : "Tên " + kinds[kind]?.toLowerCase()}
        <input required name="title" maxLength={200} />
      </label>
      <label>
        {kind === "group"
          ? "Giới thiệu và nội quy nhóm"
          : kind === "mentor"
            ? "Chuyên môn và hình thức hỗ trợ"
            : "Nội dung"}
        <textarea name="body" required maxLength={19000} rows={6} />
      </label>
      {post && (
        <label>
          Ảnh minh họa (tùy chọn, đường dẫn HTTPS hoặc nội bộ)
          <input
            name="media"
            maxLength={500}
            placeholder="https://... hoặc /story1.jpg"
          />
        </label>
      )}
      {post && courses.length > 0 && (
        <label>
          Liên kết khóa học Academy
          <select name="course">
            <option value="">Không đính kèm khóa học</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {post && lives.length > 0 && (
        <label>
          Liên kết phiên livestream
          <select name="live">
            <option value="">Không đính kèm livestream</option>
            {lives.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className={s.inline}>
        <input required type="checkbox" /> Tôi tuân thủ nội quy và không đăng
        thông tin riêng tư của người khác.
      </label>
      <button className={s.primary} disabled={busy}>
        Gửi duyệt
      </button>
    </form>
  );
}
export function Support({ mentor, busy }: { mentor?: Entry; busy: boolean }) {
  const [msg, set] = useState(""),
    [saving, save] = useState(false),
    [key] = useState(() => crypto.randomUUID());
  return (
    <form
      className={s.box}
      onSubmit={async (e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        save(true);
        set("");
        try {
          await academyRequest("/support", {
            method: "POST",
            body: JSON.stringify({
              requestKey: key,
              mentorId: mentor?.id ?? null,
              title: field(d, "title"),
              body: field(d, "body"),
              category: field(d, "category"),
              channel: field(d, "channel"),
            }),
          });
          location.assign(link("requests"));
        } catch (e) {
          set((e as Error).message);
          save(false);
        }
      }}
    >
      <h2>
        {mentor
          ? "Gửi yêu cầu đến " + mentor.title
          : "Đề nghị enab phân công Mentor"}
      </h2>
      <label>
        Chủ đề
        <input name="title" required maxLength={200} />
      </label>
      <label>
        Lĩnh vực
        <input name="category" required maxLength={100} />
      </label>
      <label>
        Hình thức
        <select name="channel">
          <option value="text">Trao đổi bằng văn bản</option>
          <option value="online">Hướng dẫn trực tuyến</option>
        </select>
      </label>
      <label>
        Bạn cần hỗ trợ gì?
        <textarea name="body" minLength={10} required maxLength={8000} />
      </label>
      <p>Yêu cầu được đồng bộ với mục Hỗ trợ học tập của Academy.</p>
      {msg && <p role="alert">{msg}</p>}
      <button className={s.primary} disabled={saving || busy}>
        Gửi yêu cầu
      </button>
    </form>
  );
}
export function Verification({ mine, busy, send }: Props) {
  const [kind, choose] = useState("pwd");
  const existing = mine.tags.some(
    (t) =>
      t.kind === kind &&
      ["submitted", "needs_info", "approved"].includes(t.status),
  );
  return (
    <>
      <section className={s.box}>
        <h2>Tag xác minh Community</h2>
        <p>
          Tag giúp xác định quyền tổ chức livestream. Xác minh này độc lập với
          nhãn sản phẩm Marketplace.
        </p>
        {mine.tags.map((t) => (
          <article key={t.id}>
            <strong>
              {kinds[t.kind]} ·{" "}
              {t.status === "approved" &&
              Date.parse(t.valid_until) <= Date.now()
                ? "Hết hạn"
                : status[t.status]}
            </strong>
            {t.valid_until && <p>Hiệu lực đến {date(t.valid_until)}</p>}
            <p>{t.reason}</p>
          </article>
        ))}
      </section>
      <form
        className={s.box}
        onSubmit={(e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          void send(
            "/tags",
            {
              kind,
              evidenceRef: field(d, "ref"),
              applicationId: field(d, "application") || null,
              consent: true,
              consentVersion: "community-v1",
              consentUntil: new Date(field(d, "until")).toISOString(),
            },
            "Đã gửi hồ sơ xác minh.",
          );
        }}
      >
        <label>
          Loại hồ sơ
          <select value={kind} onChange={(e) => choose(e.target.value)}>
            <option value="pwd">Người khuyết tật</option>
            <option value="support_center">Trung tâm hỗ trợ NKT</option>
          </select>
        </label>
        {existing ? (
          <p>
            Đã có hồ sơ loại này.{" "}
            <a href="/support">
              Liên hệ hỗ trợ để bổ sung hoặc thay đổi hồ sơ.
            </a>
          </p>
        ) : (
          <>
            {kind === "support_center" && (
              <label>
                Hồ sơ tổ chức đã duyệt
                <select required name="application">
                  <option value="">Chọn tổ chức</option>
                  {mine.applications.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.organization_name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Mã tham chiếu minh chứng đã gửi riêng
              <input name="ref" maxLength={180} required />
            </label>
            <p>
              Chỉ nhập mã hồ sơ. Không điền thông tin y tế, số giấy tờ hay liên
              kết công khai. <a href="/support">Hỏi cách gửi minh chứng</a>
            </p>
            <label>
              Đồng ý hiển thị đến
              <input name="until" type="datetime-local" required />
            </label>
            <label className={s.inline}>
              <input type="checkbox" required />
              Tôi đồng ý để enab xét duyệt và công khai tag đã xác minh đến thời
              điểm trên. Minh chứng không hiển thị công khai.
            </label>
            <button className={s.primary} disabled={busy}>
              Gửi hồ sơ
            </button>
          </>
        )}
      </form>
    </>
  );
}
export function Schedule({ mine, send, busy }: Props) {
  const tags = mine.tags.filter(
    (t) =>
      t.status === "approved" &&
      Date.parse(t.valid_until) > Date.now() &&
      Date.parse(t.consent_until) > Date.now(),
  );
  return (
    <>
      {tags.length && !mine.sanctions.some((v) => v.scope === "live") ? (
        <form
          className={s.box}
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            void send(
              "/lives",
              {
                title: field(d, "title"),
                description: field(d, "description"),
                tagId: field(d, "tag"),
                startsAt: new Date(field(d, "start")).toISOString(),
                endsAt: new Date(field(d, "end")).toISOString(),
              },
              "Đã gửi lịch để xét duyệt.",
              link("live", { tab: "mine" }),
            );
          }}
        >
          <h2>Đề xuất lịch livestream</h2>
          <p>Đây là yêu cầu xếp lịch. Tính năng phát trực tiếp chưa mở.</p>
          <label>
            Quyền Host
            <select name="tag">
              {tags.map((t) => (
                <option value={t.id} key={t.id}>
                  {kinds[t.kind]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Tiêu đề
            <input name="title" required maxLength={200} />
          </label>
          <label>
            Mô tả
            <textarea name="description" required maxLength={10000} />
          </label>
          <div className={s.pair}>
            <label>
              Bắt đầu
              <input name="start" required type="datetime-local" />
            </label>
            <label>
              Kết thúc
              <input name="end" required type="datetime-local" />
            </label>
          </div>
          <button className={s.primary} disabled={busy}>
            Gửi lịch
          </button>
        </form>
      ) : (
        <a className={s.secondary} href={link("verify")}>
          Xem điều kiện và tag xác minh
        </a>
      )}
    </>
  );
}
export function Review({
  queue,
  send,
  busy,
}: {
  queue: Queue;
  send: Send;
  busy: boolean;
}) {
  return (
    <>
      <section className={s.box}>
        <h2>Quản lý danh mục</h2>
        <div className={s.actions}>
          {["topic", "mentor", "partner"].map((k) => (
            <a
              className={s.secondary}
              key={k}
              href={link("compose", { tab: k })}
            >
              Thêm {kinds[k]}
            </a>
          ))}
        </div>
      </section>
      {[
        ...queue.records.map((v) => ({
          ...v,
          type: "records",
          ref: "",
          until: "",
        })),
        ...queue.tags.map((v) => ({
          ...v,
          type: "tags",
          title: kinds[v.kind],
          body: "Mã minh chứng riêng",
          ref: v.evidence_ref,
          until: v.consent_until,
        })),
        ...queue.lives.map((v) => ({
          ...v,
          type: "lives",
          kind: "live",
          body:
            v.description + " · " + date(v.starts_at) + " – " + date(v.ends_at),
          ref: "",
          until: "",
        })),
      ].map((r) => {
        const ticket = ["mentor_request", "report", "appeal"].includes(r.kind),
          tag = r.type === "tags";
        const choices = tag
          ? r.status === "approved"
            ? ["revoke"]
            : ["approve", "needs_info", "reject"]
          : ticket
            ? r.status === "assigned"
              ? r.assigned
                ? ["resolve", "reject"]
                : []
              : ["assign", "reject"]
            : r.status === "hidden"
              ? ["restore"]
              : r.status === "submitted"
                ? ["approve", "reject"]
                : ["hide"];
        return (
          <form
            key={r.id + ":" + r.revision}
            className={s.box}
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget),
                act = field(d, "action");
              const endpoint =
                "/" +
                r.type +
                "/" +
                r.id +
                (r.type === "records" ? "/moderate" : "/decision");
              void send(
                endpoint,
                {
                  revision: r.revision,
                  reason: field(d, "reason"),
                  ...(tag
                    ? {
                        decision: act,
                        evidenceChecked: true,
                        ...(act === "approve" ? { validUntil: r.until } : {}),
                      }
                    : { action: act }),
                },
                "Đã cập nhật kết quả kiểm duyệt.",
              );
            }}
          >
            <small>
              {kinds[r.kind] || "Livestream"} · {status[r.status]}
            </small>
            <h2>{r.title}</h2>
            <p className={s.body}>
              {r.body} {r.ref}
            </p>
            {r.until && <p>Đồng thuận đến {date(r.until)}</p>}
            {r.parent_id && (
              <p>
                Đối tượng liên quan ·{" "}
                {queue.records.find((x) => x.id === r.parent_id)?.title ??
                  r.parent_id}
              </p>
            )}
            {r.own ? (
              <p>Chờ người khác xét duyệt.</p>
            ) : choices.length ? (
              <>
                <label>
                  Quyết định
                  <select name="action" required defaultValue="">
                    <option value="" disabled>
                      Chọn thao tác
                    </option>
                    {choices.map((k) => (
                      <option key={k} value={k}>
                        {
                          (
                            {
                              approve: "Duyệt",
                              reject: "Từ chối",
                              assign: "Tiếp nhận",
                              resolve: "Phản hồi và hoàn tất",
                              hide: "Ẩn",
                              restore: "Khôi phục",
                              needs_info: "Yêu cầu bổ sung",
                              revoke: "Thu hồi",
                            } as Record<string, string>
                          )[k]
                        }
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Lý do hoặc phản hồi
                  <textarea required maxLength={1000} name="reason" />
                </label>
                {tag && (
                  <label className={s.inline}>
                    <input type="checkbox" required />
                    Đã kiểm tra minh chứng và thời hạn đồng thuận.
                  </label>
                )}
                <button disabled={busy} className={s.secondary}>
                  Xác nhận quyết định
                </button>
              </>
            ) : (
              <p>Đã được người khác tiếp nhận.</p>
            )}
          </form>
        );
      })}
      {!queue.records.length && !queue.tags.length && !queue.lives.length && (
        <p>Chưa có nội dung cần duyệt.</p>
      )}
    </>
  );
}
