"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { AdminList } from "@enab/shared/admin";
import { adminRequest } from "./api";
import styles from "./admin.module.css";
import { adminInstant } from "./presentation";
import CategoryForm from "./CategoryForm";
const policyFields = [
  ["title", "Tên chính sách", "text"],
  ["periodDays", "Kỳ đánh giá (90 hoặc 180 ngày)", "number"],
  ["minSample", "Mẫu số tối thiểu", "number"],
  ["minCompletionPct", "Tỷ lệ hoàn thành tối thiểu (%)", "number"],
  ["minOnTimePct", "Tỷ lệ đúng hạn tối thiểu (%)", "number"],
  ["maxDefectPct", "Tỷ lệ lỗi tối đa (%)", "number"],
  ["minRating", "Điểm đánh giá tối thiểu (1–5)", "number"],
  ["maxOpenOrders", "Đơn mở tối đa / capability", "number"],
  ["maxOrderValue", "Giá trị đơn tối đa (VND)", "number"],
  ["methodology", "Phương pháp đo và cách xử lý thiếu mẫu", "textarea"],
];
export default function AdminCreate({
  screen,
  permissions,
  done,
}: {
  screen: string;
  permissions: string[];
  done: () => void;
}) {
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [search, setSearch] = useState(""),
    [people, setPeople] = useState<
      { id: string; display_name: string; email: string }[]
    >([]),
    [roles, setRoles] = useState<Record<string, unknown>[]>([]);
  const request = useRef({ input: "", key: "" });
  const grant =
      screen === "role-assignments" && permissions.includes("system.grant"),
    policy =
      screen === "b2b-policy" && permissions.includes("admin.b2b.manage");
  const kinds: Record<string, string> = {
    topics: "topic",
    groups: "group",
    mentors: "mentor",
    partners: "partner",
  };
  const community =
    !!kinds[screen] && permissions.includes("admin.community.manage");
  useEffect(() => {
    if (!open || !grant) return;
    const ac = new AbortController();
    void adminRequest<AdminList>("/tables/roles?size=100", {
      signal: ac.signal,
    })
      .then((r) => {
        if (!ac.signal.aborted)
          setRoles(r.items.filter((x) => x.status === "true"));
      })
      .catch((e) => {
        if (!ac.signal.aborted) setError(e.message);
      });
    return () => ac.abort();
  }, [open, grant]);
  useEffect(() => {
    if (!open || !grant) return;
    const ac = new AbortController();
    const t = setTimeout(() => {
      if (search.trim().length < 3) {
        setPeople([]);
        return;
      }
      void adminRequest<typeof people>(
        "/people?" + new URLSearchParams({ q: search }),
        { signal: ac.signal },
      )
        .then((p) => {
          if (!ac.signal.aborted) setPeople(p);
        })
        .catch((e) => {
          if (!ac.signal.aborted) setError(e.message);
        });
    }, 300);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [open, grant, search]);
  if (screen === "taxonomy" && permissions.includes("admin.catalog.manage"))
    return (
      <section className={styles.card}>
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "Đóng biểu mẫu" : "Tạo danh mục"}
        </button>
        {open && (
          <CategoryForm
            done={() => {
              setOpen(false);
              done();
            }}
          />
        )}
      </section>
    );
  if (!grant && !policy && !community) return null;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    let prefix: "admin" | "b2b" | "community",
      path: string,
      input: Record<string, unknown>;
    if (grant) {
      prefix = "admin";
      path = "/role-grants";
      input = {
        userId: String(f.get("userId")),
        roleCode: String(f.get("roleCode")),
        expiresAt: adminInstant(String(f.get("expiresAt"))),
        reason: String(f.get("reason")).trim(),
      };
    } else if (policy) {
      prefix = "b2b";
      path = "/policies";
      const data: Record<string, unknown> = {};
      for (const [key, , type] of policyFields)
        data[key] =
          type === "number"
            ? Number(f.get(key))
            : String(f.get(key) ?? "").trim();
      input = { data };
    } else {
      prefix = "community";
      path = "/records";
      input = {
        kind: kinds[screen],
        title: String(f.get("title")).trim(),
        body: String(f.get("body")).trim(),
        targetAccountId: String(f.get("targetAccountId") ?? "").trim() || null,
        parentId: null,
        groupId: null,
        topicId: null,
      };
    }
    const signature = JSON.stringify(input);
    if (request.current.input !== signature)
      request.current = { input: signature, key: crypto.randomUUID() };
    try {
      await adminRequest(
        path,
        {
          method: "POST",
          body: JSON.stringify({ ...input, requestKey: request.current.key }),
        },
        prefix,
      );
      setOpen(false);
      done();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={styles.card}>
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {open
          ? "Đóng biểu mẫu"
          : grant
            ? "Gán vai trò theo nhiệm vụ"
            : policy
              ? "Soạn chính sách B2B ở bản nháp"
              : "Tạo nội dung chờ duyệt"}
      </button>
      {open && (
        <form className={styles.command} onSubmit={(e) => void submit(e)}>
          <p className={styles.muted}>
            {grant
              ? "Chỉ cấp cho tài khoản đã có, với phạm vi và hạn cụ thể. Không tự cấp quyền."
              : policy
                ? "Các con số do người soạn nhập. Bản nháp chưa cho phép cấp Pilot; cần người duyệt độc lập."
                : "Nội dung mới vào hàng chờ, cần người khác xét duyệt trước khi công bố."}
          </p>
          {grant ? (
            <>
              <label className={styles.field}>
                Tìm tài khoản theo tên hoặc email
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Nhập ít nhất 3 ký tự"
                />
              </label>
              <label className={styles.field}>
                Tài khoản nhận quyền
                <select name="userId" required>
                  <option value="">Chọn tài khoản đã đăng ký</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.display_name} · {p.email}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                Vai trò hệ thống
                <select required name="roleCode">
                  <option value="">Chọn vai trò</option>
                  {roles.map((r) => (
                    <option key={String(r.id)} value={String(r.code)}>
                      {String(r.label)} · {String(r.code)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                Hết hiệu lực (giờ Việt Nam)
                <input name="expiresAt" type="datetime-local" required />
              </label>
              <label className={styles.field}>
                Lý do và phạm vi phân công
                <textarea
                  name="reason"
                  minLength={10}
                  maxLength={1000}
                  required
                />
              </label>
            </>
          ) : policy ? (
            policyFields.map(([key, label, type]) => (
              <label key={key} className={styles.field}>
                {label}
                {type === "textarea" ? (
                  <textarea name={key} required maxLength={10000} />
                ) : (
                  <input
                    name={key}
                    type={type}
                    required
                    step={type === "number" ? "any" : undefined}
                    min={type === "number" ? 0 : undefined}
                  />
                )}
              </label>
            ))
          ) : (
            <>
              <label className={styles.field}>
                Tên / tiêu đề
                <input required maxLength={200} name="title" />
              </label>
              <label className={styles.field}>
                Thông tin / nội dung
                <textarea required maxLength={20000} name="body" />
              </label>
              {["mentors", "partners"].includes(screen) && (
                <label className={styles.field}>
                  Mã tài khoản chủ thể (nếu có)
                  <input name="targetAccountId" />
                </label>
              )}
            </>
          )}
          {error && (
            <p className={styles.notice} role="alert">
              {error}
            </p>
          )}
          <button className="cta" disabled={busy}>
            {busy
              ? "Đang lưu…"
              : grant
                ? "Xác nhận cấp quyền"
                : "Lưu để xét duyệt"}
          </button>
        </form>
      )}
    </section>
  );
}
