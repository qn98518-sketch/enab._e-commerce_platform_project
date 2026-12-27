"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Plus, X } from "lucide-react";
import {
  academyTransition,
  type AcademyRow,
  type AcademyEntity,
} from "@enab/shared/academy";
import { adminRequest, academyRequest } from "./api";
import styles from "./admin.module.css";
import AcademyQuizEditor from "./AcademyQuizEditor";
const entityMap: Record<string, { entity: AcademyEntity; kind?: string }> = {
  courses: { entity: "courses" },
  instructors: { entity: "instructors" },
  lessons: { entity: "units", kind: "lesson" },
  materials: { entity: "units", kind: "material" },
  quizzes: { entity: "units", kind: "exercise" },
  chapters: { entity: "units", kind: "chapter" },
  questions: { entity: "units", kind: "question" },
  workshops: { entity: "workshops" },
};
const statuses: Record<string, string> = {
  draft: "Bản nháp",
  submitted: "Chờ duyệt",
  needs_info: "Cần bổ sung",
  approved: "Đã duyệt",
  rejected: "Từ chối",
  published: "Đã công bố",
  hidden: "Đang ẩn",
};
const actions: Record<string, string> = {
  submit: "Gửi duyệt",
  approve: "Duyệt nội dung",
  supplement: "Yêu cầu bổ sung",
  reject: "Từ chối",
  publish: "Xuất bản",
  hide: "Ẩn nội dung",
};
type Field = {
  key: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: [string, string][];
};
const fields: Record<AcademyEntity, Field[]> = {
  instructors: [
    { key: "name", label: "Tên giảng viên / đơn vị", required: true },
    {
      key: "type",
      label: "Loại giảng viên",
      options: [
        ["person", "Cá nhân"],
        ["organization", "Đơn vị đào tạo"],
      ],
    },
    { key: "accountId", label: "Mã tài khoản enab", required: true },
    {
      key: "expertise",
      label: "Chuyên môn và căn cứ",
      type: "textarea",
      required: true,
    },
    {
      key: "consentUntil",
      label: "Đồng thuận cá nhân có hiệu lực đến (không áp dụng đơn vị)",
      type: "datetime-local",
    },
  ],
  courses: [
    { key: "title", label: "Tên khóa học", required: true },
    {
      key: "description",
      label: "Mô tả khóa học",
      type: "textarea",
      required: true,
    },
    {
      key: "instructorId",
      label: "Giảng viên",
      type: "instructor",
      required: true,
    },
    { key: "category", label: "Danh mục học tập", required: true },
    {
      key: "level",
      label: "Cấp độ",
      options: [
        ["beginner", "Cơ bản"],
        ["intermediate", "Trung cấp"],
        ["advanced", "Nâng cao"],
      ],
    },
    {
      key: "passingScore",
      label: "Điểm đạt (0–100)",
      type: "number",
      required: true,
    },
    {
      key: "certificateEnabled",
      label: "Chương trình có cấp chứng nhận",
      type: "checkbox",
    },
  ],
  units: [
    { key: "title", label: "Tên nội dung", required: true },
    { key: "courseId", label: "Khóa học", type: "course", required: true },
    { key: "parentId", label: "Mã chương (nếu có)" },
    { key: "body", label: "Nội dung", type: "textarea", required: true },
    { key: "order", label: "Thứ tự", type: "number", required: true },
    {
      key: "durationMinutes",
      label: "Thời lượng (phút)",
      type: "number",
      required: true,
    },
    { key: "required", label: "Nội dung bắt buộc", type: "checkbox" },
    { key: "resourceUrl", label: "Liên kết tài nguyên HTTPS", type: "url" },
    {
      key: "sourceUrl",
      label: "Nguồn video đang chuẩn bị (chưa công bố)",
      type: "url",
    },
    { key: "captionsUrl", label: "Phụ đề WebVTT HTTPS (nếu có)", type: "url" },
    {
      key: "quiz",
      label: "Câu hỏi trắc nghiệm",
      type: "json",
    },
    {
      key: "transcript",
      label: "Transcript / bản văn thay thế",
      type: "textarea",
    },
    {
      key: "transcriptPending",
      label: "Mở video tạm thời — chưa có bản chữ/phụ đề, sẽ bổ sung sau",
      type: "checkbox",
    },
    { key: "alt", label: "Mô tả ảnh" },
    {
      key: "passingScore",
      label: "Điểm đạt bài kiểm tra (0–100)",
      type: "number",
    },
  ],
  workshops: [
    { key: "title", label: "Tên workshop", required: true },
    { key: "description", label: "Mô tả", type: "textarea", required: true },
    { key: "courseId", label: "Khóa học liên quan", type: "course" },
    {
      key: "startsAt",
      label: "Bắt đầu",
      type: "datetime-local",
      required: true,
    },
    {
      key: "endsAt",
      label: "Kết thúc",
      type: "datetime-local",
      required: true,
    },
    { key: "capacity", label: "Sức chứa", type: "number", required: true },
    { key: "location", label: "Địa điểm / hình thức", required: true },
    { key: "joinUrl", label: "Liên kết tham dự HTTPS", type: "url" },
  ],
};
export default function AcademyAdmin({
  screen,
  canManage,
}: {
  screen: { id: string; title: string };
  canManage: boolean;
}) {
  const conf = entityMap[screen.id],
    entity = conf.entity;
  const [items, setItems] = useState<AcademyRow[]>([]),
    [total, setTotal] = useState(0),
    [page, setPage] = useState(1),
    [q, setQ] = useState(""),
    [status, setStatus] = useState(""),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [editing, setEditing] = useState<AcademyRow | null | undefined>(),
    [busy, setBusy] = useState(false),
    [choice, setChoice] = useState(""),
    [reason, setReason] = useState(""),
    [refs, setRefs] = useState<{
      courses: AcademyRow[];
      instructors: AcademyRow[];
    }>({ courses: [], instructors: [] });
  const [categories, setCategories] = useState<string[]>([]);
  useEffect(() => {
    if (entity !== "courses" || editing === undefined) return;
    const ac = new AbortController();
    void adminRequest<{ items: { title: string }[] }>(
      "/tables/course-categories?status=active&size=100",
      { signal: ac.signal },
    )
      .then((res) => {
        if (!ac.signal.aborted)
          setCategories(res.items.map((x) => x.title).filter(Boolean));
      })
      .catch(() => {
        if (!ac.signal.aborted) setCategories([]);
      });
    return () => ac.abort();
  }, [entity, editing]);
  const dialog = useRef<HTMLDialogElement>(null),
    request = useRef({ input: "", key: "" });
  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        page: String(page),
        q,
        status,
        ...(conf.kind ? { unitKind: conf.kind } : {}),
      });
      void academyRequest<{ items: AcademyRow[]; total: number }>(
        "/manage/" + entity + "?" + params,
        { signal: ac.signal },
      )
        .then((v) => {
          if (!ac.signal.aborted) {
            setItems(v.items);
            setTotal(v.total);
          }
        })
        .catch((e) => {
          if (!ac.signal.aborted) {
            setError(e.message);
            setItems([]);
          }
        })
        .finally(() => {
          if (!ac.signal.aborted) setLoading(false);
        });
    }, q ? 250 : 0);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [entity, conf.kind, page, q, status, retry]);
  useEffect(() => {
    if (editing === undefined) {
      dialog.current?.close();
      return;
    }
    dialog.current?.showModal();
    const ac = new AbortController();
    if (["courses", "units", "workshops"].includes(entity))
      void Promise.all(
        ["courses", "instructors"].map((e) =>
          academyRequest<{ items: AcademyRow[] }>(
            "/manage/" + e + "?size=100",
            { signal: ac.signal },
          ),
        ),
      )
        .then(([courses, instructors]) => {
          if (!ac.signal.aborted)
            setRefs({ courses: courses.items, instructors: instructors.items });
        })
        .catch((e) => {
          if (!ac.signal.aborted) setError(e.message);
        });
    return () => ac.abort();
  }, [editing, entity]);
  function keyFor(input: unknown) {
    const s = JSON.stringify(input);
    if (request.current.input !== s)
      request.current = { input: s, key: crypto.randomUUID() };
    return request.current.key;
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !canManage) return;
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget),
      data: Record<string, unknown> = {};
    for (const field of fields[entity]) {
      const v = String(f.get(field.key) ?? "").trim();
      data[field.key] =
        field.type === "checkbox"
          ? f.has(field.key)
          : field.type === "number"
            ? v === ""
              ? null
              : Number(v)
            : field.type === "datetime-local"
              ? v
                ? new Date(v).toISOString()
                : null
              : v;
    }
    if (entity === "units") {
      try {
        data.quiz = JSON.parse(String(data.quiz || "[]"));
      } catch {
        setError("Danh sách câu hỏi chưa hợp lệ. Vui lòng kiểm tra lại.");
        setBusy(false);
        return;
      }
      data.kind = conf.kind;
      for (const k of ["parentId", "resourceUrl", "sourceUrl", "captionsUrl"])
        if (!data[k]) data[k] = null;
    }
    if (entity === "workshops") {
      for (const k of ["courseId", "joinUrl"]) if (!data[k]) data[k] = null;
    }
    const input = { data, ...(editing ? { revision: editing.revision } : {}) };
    try {
      await academyRequest(
        "/manage/" + entity + (editing ? "/" + editing.id : ""),
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify({ ...input, requestKey: keyFor(input) }),
        },
      );
      setEditing(undefined);
      setRetry((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function transition(e: FormEvent) {
    e.preventDefault();
    if (!editing || busy || !canManage) return;
    setBusy(true);
    setError("");
    const input = { action: choice, revision: editing.revision, reason };
    try {
      await academyRequest("/resources/" + editing.id + "/transition", {
        method: "POST",
        body: JSON.stringify({
          ...input,
          requestKey: keyFor({ id: editing.id, ...input }),
        }),
      });
      setEditing(undefined);
      setRetry((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const editable =
    canManage &&
    (!editing ||
      ["draft", "needs_info", "rejected", "hidden"].includes(editing.status));
  return (
    <>
      <section className={styles.card}>
        <div className={styles.filters}>
          <label className={styles.field}>
            Tìm nội dung
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label className={styles.field}>
            Trạng thái
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả</option>
              {Object.entries(statuses).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => {
              setQ("");
              setStatus("");
              setPage(1);
            }}
          >
            Xóa bộ lọc
          </button>
          {canManage && (
            <button
              onClick={() => {
                setError("");
                setChoice("");
                setEditing(null);
              }}
            >
              <Plus size={18} />
              Tạo bản nháp
            </button>
          )}
        </div>
      </section>
      {error && (
        <div className={styles.notice} role="alert">
          {error}
          <button onClick={() => setRetry((n) => n + 1)}>Thử lại</button>
        </div>
      )}
      <section className={styles.card} aria-busy={loading}>
        <div className={styles.tableTitle}>
          <h2>{screen.title}</h2>
          <span>{total} nội dung</span>
        </div>
        {loading ? (
          <p role="status">Đang tải nội dung…</p>
        ) : items.length ? (
          <div
            className={styles.tableScroll}
            role="region"
            aria-label="Danh sách học liệu"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">Tên nội dung</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Cập nhật</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      {String(r.data.title ?? r.data.name)}
                      <small className={styles.muted}>
                        <br />
                        {r.id}
                      </small>
                    </td>
                    <td>
                      <span className={styles.badge} data-status={r.status}>
                        {statuses[r.status] ?? r.status}
                      </span>
                    </td>
                    <td>{new Date(r.updated_at).toLocaleString("vi-VN")}</td>
                    <td>
                      <button
                        onClick={() => {
                          setError("");
                          setChoice("");
                          setReason("");
                          setEditing(r);
                        }}
                      >
                        Chi tiết
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={styles.empty}>
            <h3>Chưa có nội dung phù hợp</h3>
            <p>Tạo bản nháp hoặc điều chỉnh điều kiện lọc.</p>
          </div>
        )}
        <nav className={styles.pagination} aria-label="Phân trang học liệu">
          <span>
            Trang {page} / {Math.max(1, Math.ceil(total / 12))}
          </span>
          <button
            aria-label="Trang trước"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => p - 1)}
          >
            <ArrowLeft size={18} />
          </button>
          <button
            aria-label="Trang sau"
            disabled={page * 12 >= total || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            <ArrowRight size={18} />
          </button>
        </nav>
      </section>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="academy-editor-title"
        onClose={() => setEditing(undefined)}
        onCancel={(e) => {
          if (busy) e.preventDefault();
          else setEditing(undefined);
        }}
      >
        <div className={styles.dialogHead}>
          <h2 id="academy-editor-title">
            {editing ? "Chi tiết nội dung" : "Tạo bản nháp"}
          </h2>
          <button
            aria-label="Đóng nội dung"
            disabled={busy}
            onClick={() => setEditing(undefined)}
          >
            <X />
          </button>
        </div>
        {error && (
          <p className={styles.notice} role="alert">
            {error}
          </p>
        )}
        {editing !== undefined && (
          <>
            <form onSubmit={(e) => void save(e)} key={editing?.id ?? "new"}>
              <fieldset
                disabled={!editable || busy}
                className={styles.editorFields}
              >
                {fields[entity].map((f) => {
                  const val = editing?.data[f.key];
                  if (
                    f.type === "json" &&
                    !["exercise", "question"].includes(conf.kind ?? "")
                  )
                    return null;
                  if (f.type === "json")
                    return (
                      <AcademyQuizEditor
                        key={"quiz:" + String(editing?.id ?? "new")}
                        initial={val}
                      />
                    );
                  const options =
                    f.type === "course"
                      ? refs.courses.map((r) => [r.id, String(r.data.title)])
                      : f.type === "instructor"
                        ? refs.instructors.map((r) => [
                            r.id,
                            String(r.data.name),
                          ])
                        : f.options;
                  let value =
                    f.type === "json"
                      ? JSON.stringify(val ?? [], null, 2)
                      : val == null
                        ? ""
                        : String(val);
                  if (f.type === "datetime-local" && value) {
                    const d = new Date(value);
                    value = new Date(
                      d.getTime() - d.getTimezoneOffset() * 60000,
                    )
                      .toISOString()
                      .slice(0, 16);
                  }
                  return f.type === "checkbox" ? (
                    <label key={f.key} className={styles.checkbox}>
                      <input
                        type="checkbox"
                        name={f.key}
                        defaultChecked={val === true}
                      />
                      {f.label}
                    </label>
                  ) : (
                    <label key={f.key} className={styles.field}>
                      {f.label}
                      {f.required ? " *" : ""}
                      {options ? (
                        <select
                          name={f.key}
                          defaultValue={value}
                          required={f.required}
                        >
                          <option value="">
                            Chọn {f.label.toLocaleLowerCase("vi")}
                          </option>
                          {options.map(([v, l]) => (
                            <option key={v} value={v}>
                              {l}
                            </option>
                          ))}
                        </select>
                      ) : ["textarea", "json"].includes(f.type ?? "") ? (
                        <textarea
                          name={f.key}
                          defaultValue={value}
                          required={f.required}
                        />
                      ) : (
                        <input
                          name={f.key}
                          list={
                            f.key === "category"
                              ? "course-categories"
                              : undefined
                          }
                          type={f.type ?? "text"}
                          defaultValue={
                            value ||
                            (f.type === "number" && f.key !== "passingScore"
                              ? "0"
                              : "")
                          }
                          min={f.type === "number" ? 0 : undefined}
                          max={f.key === "passingScore" ? 100 : undefined}
                          required={f.required}
                        />
                      )}
                    </label>
                  );
                })}
                <datalist id="course-categories">
                  {categories.map((x) => (
                    <option key={x} value={x} />
                  ))}
                </datalist>
                {editable && (
                  <button className="cta" disabled={busy}>
                    {busy ? "Đang lưu…" : "Lưu bản nháp"}
                  </button>
                )}
              </fieldset>
            </form>
            {editing &&
              canManage &&
              Object.keys(academyTransition[editing.status] ?? {}).length >
                0 && (
                <form
                  onSubmit={(e) => void transition(e)}
                  className={styles.command}
                >
                  <h3>Xử lý nội dung</h3>
                  <p className={styles.muted}>
                    Người tạo và người duyệt phải độc lập. Mỗi thay đổi giữ một
                    phiên bản trong lịch sử.
                  </p>
                  <label className={styles.field}>
                    Thao tác
                    <select
                      required
                      value={choice}
                      onChange={(e) => setChoice(e.target.value)}
                    >
                      <option value="">Chọn thao tác</option>
                      {Object.keys(academyTransition[editing.status] ?? {}).map(
                        (a) => (
                          <option key={a} value={a}>
                            {actions[a]}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  <label className={styles.field}>
                    Lý do
                    <textarea
                      required
                      minLength={10}
                      maxLength={1000}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </label>
                  <button disabled={busy} className="cta">
                    {busy ? "Đang xử lý…" : "Xác nhận"}
                  </button>
                </form>
              )}
          </>
        )}
      </dialog>
    </>
  );
}
