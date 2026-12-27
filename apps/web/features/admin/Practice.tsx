"use client";
import { useState, useEffect, type FormEvent, type ReactNode } from "react";
import {
  adminRequirements,
  type TrialEvent,
  type TrialState,
  type AdminScreen,
} from "@enab/shared/admin";
import { adminRequest } from "./api";
import { adminHref } from "./navigation";
import styles from "./admin.module.css";
type Snapshot = { revision: number; state: TrialState };
const labels: Record<string, string> = {
  start: "Bắt đầu",
  advance: "Tăng thời gian",
  lot: "Tạo lô",
  bid: "Đặt giá",
  chat: "Gửi chat",
  moderate: "Kiểm duyệt",
  donate: "Ủng hộ",
  pay: "Thanh toán",
  callback: "Nhận callback",
  match: "Đối soát",
  refund: "Hoàn tiền",
  ship: "Bàn giao",
  complain: "Khiếu nại",
  receive: "Nhận hàng",
  order: "Xử lý đơn",
  control: "Điều khiển phiên",
  payout: "Duyệt chi",
  record: "Ghi nhận chi",
  reset: "Đặt lại",
  pending: "Đang xác minh",
  confirmed: "Đã xác nhận",
  matched: "Đã đối soát",
  refunded: "Đã hoàn",
  exception: "Sai lệch",
  approved: "Đã duyệt",
  paid: "Đã thanh toán",
  unpaid: "Chờ thanh toán",
  expired: "Quá hạn",
  cancelled: "Đã hủy",
  disputed: "Tranh chấp",
  shipping: "Đang giao",
  delivered: "Đã nhận",
  completed: "Hoàn tất",
  submitted: "Chờ mở",
  open: "Đang mở",
  paused: "Tạm dừng",
  ended: "Đã đóng",
};
function Flows({
  visible,
  minute,
}: {
  visible: AdminScreen[];
  minute: number;
}) {
  const [deadline, setDeadline] = useState(30);
  const time = adminRequirements.find((r) => r.kind === "Mô phỏng");
  const [find, set] = useState("");
  const query = find.trim().toLocaleLowerCase("vi");
  const matches = (r: (typeof adminRequirements)[number]) =>
    [r.id, r.title, r.group, r.ref, r.screen].join(" ").toLocaleLowerCase("vi").includes(query);
  const flows = adminRequirements.filter(
    (r) =>
      r.kind.includes("Luồng") &&
      matches(r),
  );
  return (
    <section className={styles.card}>
      <h2>Tra cứu luồng liên thông</h2>
      <label className={styles.field}>
        Tìm theo mã hoặc nghiệp vụ (nhóm, mã FR, màn hình)
        <input
          type="search"
          value={find}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <p role="status">{flows.length} luồng</p>
      <p>Đây là hướng dẫn kiểm tra. Mở màn hình chưa xác nhận dữ liệu đã đồng bộ.</p>
      {time && matches(time) && (
          <details className={styles.flow}>
            <summary>
              {time.id} · {time.title}
            </summary>
            <p>
              Chọn mốc tính từ lúc bắt đầu phiên thử. Dùng nút tăng thời gian ở
              trên để kiểm tra khi qua mốc. Đồng hồ này chỉ áp dụng trong phiên
              thử.
            </p>
            <label className={styles.field}>
              Mốc thử (phút)
              <input
                type="number"
                min={1}
                max={1440}
                value={deadline || ""}
                onChange={(e) => setDeadline(Number(e.target.value))}
              />
            </label>
            {deadline >= 1 && deadline <= 1440 && (
              <p role="status">
                Phút {minute} ·{" "}
                {minute >= deadline
                  ? "Đã tới lịch phát. Lời mời và quyền có thời hạn đã hết hạn. Đã hết thời gian hạn chế."
                  : "Chưa tới lịch phát. Lời mời và quyền có thời hạn còn hiệu lực. Hạn chế vẫn áp dụng."}
              </p>
            )}
          </details>
        )}
      {flows.map((r) => {
        const links = visible.filter(
          (s) =>
            s.requirements.includes(r.id) ||
            r.screen.split(/[ ,/]+/).includes(s.id),
        );
        return (
          <details className={styles.flow} key={r.id}>
            <summary>
              {r.id} · {r.title}
            </summary>
            <p>{r.group} · {r.ref}</p>
            <p>{r.rules}</p>
            {links.length ? (
              <nav className={styles.links}>
                {links.map((s) => (
                  <a key={s.id} href={adminHref(s.id)}>
                    {s.title}
                  </a>
                ))}
              </nav>
            ) : (
              <p>Chưa được cấp quyền mở màn đích.</p>
            )}
          </details>
        );
      })}
    </section>
  );
}
type Build = (data: FormData) => TrialEvent;
function Form({
  children,
  label,
  build,
  send,
}: {
  children?: ReactNode;
  label: string;
  build: Build;
  send: (e: TrialEvent) => void;
}) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    send(build(new FormData(e.currentTarget)));
  }
  return (
    <form className={styles.trialForm} onSubmit={submit}>
      {children}
      <button className={styles.outline}>{label}</button>
    </form>
  );
}
const value = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const who = (f: FormData) => value(f, "actor") as "A" | "B";
const actor = (
  <label className={styles.field}>
    Người thử
    <select name="actor">
      <option>A</option>
      <option>B</option>
    </select>
  </label>
);
const amount = (label: string, key = "amount", max = 1000000000) => (
  <label className={styles.field}>
    {label}
    <input name={key} required type="number" min={1} max={max} />
  </label>
);
const textField = (label: string, key = "reason") => (
  <label className={styles.field}>
    {label}
    <input name={key} required maxLength={120} />
  </label>
);
const money = (n: number) => n.toLocaleString("vi-VN") + " đ";
export default function Practice({
  screen,
  visible,
}: {
  screen: AdminScreen;
  visible: AdminScreen[];
}) {
  const [snapshot, update] = useState<Snapshot>(),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false),
    [retry, reload] = useState(0);
  useEffect(() => {
    const ac = new AbortController();
    fail("");
    void adminRequest<Snapshot>("/practice", { signal: ac.signal })
      .then((r) => {
        if (!ac.signal.aborted) update(r);
      })
      .catch((e) => {
        if (!ac.signal.aborted) fail(e.message);
      });
    return () => ac.abort();
  }, [retry]);
  async function send(event: TrialEvent) {
    if (!snapshot || busy) return;
    fail("");
    setBusy(true);
    try {
      update(
        await adminRequest<Snapshot>("/practice", {
          method: "POST",
          body: JSON.stringify({ revision: snapshot.revision, event }),
        }),
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const s = snapshot?.state,
    l = s?.lot,
    o = s?.order;
  const initial =
    screen.id === "live-chat"
      ? "chat"
      : screen.id.startsWith("donate")
        ? "donate"
        : screen.id === "auction-finance"
          ? "finance"
          : ["auction-orders", "auction-aftersales"].includes(screen.id)
            ? "orders"
            : "lot";
  const [tab, choose] = useState(initial);
  const action = (label: string, event: TrialEvent) => (
    <button
      type="button"
      className={styles.outline}
      onClick={() => void send(event)}
    >
      {label}
    </button>
  );
  const source = tab === "donate" ? "donate" : "auction",
    tx = s?.[source];
  return (
    <>
      <section className={styles.card}>
        <h2>Phiên thử riêng · {screen.title}</h2>
        <p role="note">
          Chỉ dùng dữ liệu giả lập. Không nhập thông tin thật. Không phát video,
          gửi tiền, tạo đơn Marketplace hay thay đổi tồn kho. Mỗi phiên thử có
          một lô và một khoản Donate.
        </p>
        {error && (
          <p role="alert" className={styles.notice}>
            {error}
            <button onClick={() => reload((n) => n + 1)}>Tải lại</button>
          </p>
        )}
        {!s ? (
          !error && <p role="status">Đang tải phiên thử…</p>
        ) : (
          <fieldset className={styles.editorFields} disabled={busy}>
            <legend>
              Phút {s.minute} ·{" "}
              {s.on
                ? "Đang phát thử"
                : s.log.length
                  ? "Đã dừng"
                  : "Chưa bắt đầu"}
            </legend>
            {!s.log.length ? (
              <Form
                send={send}
                label="Bắt đầu phiên thử"
                build={(f) => ({
                  type: "start",
                  tag: value(f, "tag") as "pwd" | "support_center",
                  donations: f.has("donations"),
                })}
              >
                <label className={styles.field}>
                  Quyền Host giả lập
                  <select name="tag">
                    <option value="pwd">Người khuyết tật</option>
                    <option value="support_center">Trung tâm hỗ trợ</option>
                  </select>
                </label>
                <label className={styles.checkbox}>
                  <input name="donations" type="checkbox" />
                  Cho phép Donate
                </label>
              </Form>
            ) : (
              <>
                <div className={styles.links}>
                  {action("+ 5 phút", { type: "advance", minutes: 5 })}
                  {action("+ 30 phút", { type: "advance", minutes: 30 })}
                  {s.on &&
                    action("Dừng phiên", { type: "control", action: "stop" })}
                  {s.tag &&
                    action("Thu hồi quyền Host", {
                      type: "control",
                      action: "revoke",
                    })}
                  <button
                    type="button"
                    className={styles.outline}
                    onClick={() => {
                      if (window.confirm("Xóa dữ liệu phiên thử của bạn?"))
                        void send({ type: "reset" });
                    }}
                  >
                    Đặt lại phiên thử
                  </button>
                </div>
                <div className={styles.links}>
                  {[
                    ["lot", "Lô và giá đặt"],
                    ["chat", "Trò chuyện"],
                    ["orders", "Đơn và hậu mãi"],
                    ["finance", "Tiền đấu giá"],
                    ["donate", "Donate và chi trả"],
                  ].map(([id, t]) => (
                    <button
                      key={id}
                      type="button"
                      className={tab === id ? "cta" : styles.outline}
                      aria-pressed={tab === id}
                      onClick={() => choose(id)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                {tab === "lot" &&
                  (!l ? (
                    <Form
                      send={send}
                      label="Tạo lô"
                      build={(f) => ({
                        type: "lot",
                        name: value(f, "name"),
                        opening: Number(f.get("opening")),
                        step: Number(f.get("step")),
                        minutes: Number(f.get("minutes")),
                      })}
                    >
                      {textField("Sản phẩm thử", "name")}
                      {amount("Giá mở", "opening")}
                      {amount("Bước giá", "step")}
                      {amount("Số phút", "minutes", 120)}
                    </Form>
                  ) : (
                    <>
                      <h3>
                        {l.name} · {labels[l.status]} · kết thúc phút {l.end}
                      </h3>
                      <p>
                        Giá mở {money(l.opening)} · bước giá {money(l.step)} ·{" "}
                        {s.bids.length} lượt đặt
                      </p>
                      <div className={styles.links}>
                        {l.status === "submitted" &&
                          action("Mở lô", { type: "control", action: "open" })}
                        {l.status === "open" &&
                          action("Tạm dừng", {
                            type: "control",
                            action: "pause",
                          })}
                        {l.status === "paused" &&
                          action("Tiếp tục", {
                            type: "control",
                            action: "resume",
                          })}
                        {["open", "paused"].includes(l.status) &&
                          action("Chốt lô", { type: "control", action: "end" })}
                        {!["ended", "cancelled"].includes(l.status) &&
                          action("Hủy lô", {
                            type: "control",
                            action: "cancel",
                          })}
                      </div>
                      {l.status === "open" && (
                        <Form
                          send={send}
                          label="Đặt giá"
                          build={(f) => ({
                            type: "bid",
                            actor: who(f),
                            amount: Number(f.get("amount")),
                          })}
                        >
                          {actor}
                          {amount("Giá đặt")}
                        </Form>
                      )}
                      {s.bids.map((b, i) => (
                        <p key={i}>
                          #{i + 1} · Người {b.actor} · {money(b.amount)} · phút{" "}
                          {b.at}
                        </p>
                      ))}
                      {o && (
                        <p>
                          Người thắng {o.winner} · {money(o.amount)}
                        </p>
                      )}
                    </>
                  ))}
                {tab === "chat" && (
                  <>
                    {s.on && (
                      <Form
                        label="Gửi chat thử"
                        send={send}
                        build={(f) => ({
                          type: "chat",
                          actor: who(f),
                          body: value(f, "body"),
                        })}
                      >
                        {actor}
                        {textField("Tin nhắn", "body")}
                      </Form>
                    )}
                    {s.chat.map((m, index) => (
                      <div key={index}>
                        <p>
                          Người {m.actor} · phút {m.at} ·{" "}
                          {m.hidden ? "Đã ẩn" : m.body} {m.reason}
                        </p>
                        <Form
                          send={send}
                          label={m.hidden ? "Khôi phục" : "Ẩn tin"}
                          build={(f) => ({
                            type: "moderate",
                            index,
                            reason: value(f, "reason"),
                          })}
                        >
                          {textField("Lý do")}
                        </Form>
                      </div>
                    ))}
                  </>
                )}
                {tab === "orders" &&
                  (!o ? (
                    <p>Chốt lô có giá đặt hợp lệ để tạo đơn cho người thắng.</p>
                  ) : (
                    <>
                      <h3>
                        Người thắng {o.winner} · {money(o.amount)} ·{" "}
                        {labels[o.status]}
                      </h3>
                      <p>
                        Hạn thanh toán phút {o.due} ·{" "}
                        {o.tracking || "Chưa có vận đơn"} · {o.reason}
                      </p>
                      {o.status === "unpaid" && !s.auction && (
                        <Form
                          send={send}
                          label="Khởi tạo thanh toán"
                          build={(f) => ({ type: "pay", actor: who(f) })}
                        >
                          {actor}
                        </Form>
                      )}
                      {s.auction && (
                        <button
                          type="button"
                          className={styles.outline}
                          onClick={() => choose("finance")}
                        >
                          Đối chiếu thanh toán
                        </button>
                      )}
                      {o.status === "paid" && (
                        <Form
                          send={send}
                          label="Bàn giao"
                          build={(f) => ({
                            type: "ship",
                            tracking: value(f, "tracking"),
                          })}
                        >
                          {textField("Vận đơn", "tracking")}
                        </Form>
                      )}
                      {o.status === "shipping" && (
                        <Form
                          send={send}
                          label="Nhận hàng"
                          build={(f) => ({ type: "receive", actor: who(f) })}
                        >
                          {actor}
                        </Form>
                      )}
                      {["paid", "shipping", "delivered"].includes(o.status) && (
                        <Form
                          send={send}
                          label="Khiếu nại"
                          build={(f) => ({
                            type: "complain",
                            actor: who(f),
                            reason: value(f, "reason"),
                          })}
                        >
                          {actor}
                          {textField("Lý do")}
                        </Form>
                      )}
                      {[
                        "unpaid",
                        "expired",
                        "paid",
                        "shipping",
                        "delivered",
                        "disputed",
                      ].includes(o.status) && (
                        <Form
                          label="Xử lý đơn"
                          send={send}
                          build={(f) => ({
                            type: "order",
                            action: value(f, "action") as
                              "resolve" | "flag" | "cancel" | "complete",
                            reason: value(f, "reason"),
                          })}
                        >
                          <label className={styles.field}>
                            Quyết định
                            <select name="action">
                              {["unpaid", "expired", "disputed"].includes(
                                o.status,
                              ) && <option value="cancel">Hủy đơn</option>}
                              {o.status === "disputed" && (
                                <option value="resolve">Đóng tranh chấp</option>
                              )}
                              {["paid", "shipping", "delivered"].includes(
                                o.status,
                              ) && <option value="flag">Mở tranh chấp</option>}
                              {o.status === "delivered" && (
                                <option value="complete">Hoàn tất</option>
                              )}
                            </select>
                          </label>
                          {textField("Căn cứ")}
                        </Form>
                      )}
                    </>
                  ))}
                {["finance", "donate"].includes(tab) &&
                  (!tx ? (
                    source === "donate" ? (
                      <Form
                        send={send}
                        label="Gửi Donate thử"
                        build={(f) => ({
                          type: "donate",
                          actor: who(f),
                          amount: Number(f.get("amount")),
                        })}
                      >
                        {actor}
                        {amount("Khoản hỗ trợ")}
                      </Form>
                    ) : (
                      <p>
                        Người thắng cần khởi tạo thanh toán trong mục Đơn và hậu
                        mãi.
                      </p>
                    )
                  ) : (
                    <>
                      <h3>
                        {source === "auction" ? "Đấu giá" : "Donate cho Host"} ·{" "}
                        {money(tx.amount)} · {labels[tx.status]}
                      </h3>
                      {["pending", "exception"].includes(tx.status) && (
                        <Form
                          send={send}
                          label="Kiểm tra callback thử"
                          build={(f) => ({
                            type: "callback",
                            source,
                            key: value(f, "key"),
                            amount: Number(f.get("amount")),
                          })}
                        >
                          {textField("Mã callback", "key")}
                          {amount("Số tiền xác nhận")}
                        </Form>
                      )}
                      {s.callbacks
                        .filter((c) => c.source === source)
                        .map((c) => (
                          <p key={c.key}>
                            {c.key} · {money(c.amount)} ·{" "}
                            {c.ok ? "Hợp lệ" : "Cần điều tra"}
                          </p>
                        ))}
                      {tx.status === "confirmed" &&
                        action("Đối soát", { type: "match", source })}
                      {["confirmed", "matched"].includes(tx.status) &&
                        (source === "donate"
                          ? !s.payout
                          : ["disputed", "cancelled"].includes(
                              o?.status ?? "",
                            )) && (
                          <Form
                            send={send}
                            label="Hoàn tiền thử"
                            build={(f) => ({
                              type: "refund",
                              source,
                              reason: value(f, "reason"),
                            })}
                          >
                            {textField("Lý do")}
                          </Form>
                        )}
                      {source === "donate" &&
                        tx.status === "matched" &&
                        !s.payout && (
                          <Form
                            label="Duyệt chi thử"
                            send={send}
                            build={() => ({
                              type: "payout",
                              approved: true,
                              verified: true,
                            })}
                          >
                            <label>
                              <input type="checkbox" required /> Đã kiểm tra
                              đúng tài khoản của Host
                            </label>
                            <label>
                              <input type="checkbox" required /> Đã kiểm tra
                              chính sách chi trả thử
                            </label>
                          </Form>
                        )}
                      {source === "donate" && s.payout === "approved" && (
                        <Form
                          label="Ghi nhận chi thử"
                          send={send}
                          build={(f) => ({
                            type: "record",
                            receipt: value(f, "receipt"),
                          })}
                        >
                          {textField("Mã biên nhận thử", "receipt")}
                        </Form>
                      )}
                      {source === "donate" && s.receipt && (
                        <p>Đã ghi nhận chi thử · {s.receipt}</p>
                      )}
                    </>
                  ))}
                <details className={styles.flow}>
                  <summary>Nhật ký · {s.log.length} thao tác thử</summary>
                  {s.log.map((a, i) => (
                    <p key={i}>
                      Phút {a.at} · {labels[a.type]}
                    </p>
                  ))}
                </details>
              </>
            )}
          </fieldset>
        )}
      </section>
      {screen.id === "channel-preview" && (
        <Flows visible={visible} minute={s?.minute ?? 0} />
      )}
    </>
  );
}
