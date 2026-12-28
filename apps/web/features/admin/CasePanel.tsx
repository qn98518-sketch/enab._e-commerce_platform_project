"use client";
import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  adminScreens,
  caseSpecs,
  caseRole,
  caseActions,
  decisionFields,
  type CaseRow,
  type IntakeField,
} from "@enab/shared/admin";
import { currentAccount } from "@/lib/auth/session";
import { adminRequest } from "./api";
import styles from "./admin.module.css";
import { adminDateInput, adminInstant, adminTime } from "./presentation";
type Option = { field: string; id: string; name: string; shop_id?: string };
type Mine = {
  rows: CaseRow[];
  choices: Option[];
  shops: Option[];
  guidance: { id: string; title: string; body: string }[];
};
type Props = {
  screen: string;
  permissions?: string[];
  row?: CaseRow;
  done: () => void;
  busyChanged?: (busy: boolean) => void;
  options?: Option[];
};
const title = (id: string) =>
  adminScreens.find((s) => s.id === id)?.title ?? id;
const note: Record<string, string> = {
  sessions:
    "Phiên được ghi nhận khi mở trang quản trị bằng tài khoản đã được cấp quyền. Thu hồi chặn các yêu cầu API tiếp theo của phiên.",
  "community-accounts":
    "Khóa hoạt động Community và hủy lịch live liên quan. Tài khoản vẫn có thể mua hàng và gửi yêu cầu hỗ trợ.",
  "payment-callbacks":
    "Chỉ hiển thị sự kiện khớp đối tác và mã giao dịch. Số tiền lấy từ giao dịch gốc.",
  "access-log":
    "Các lần truy cập trang quản trị, từ chối và thay đổi quyền đã được ghi nhận.",
  "b2b-enforcement":
    "Các thay đổi theo quyền cung ứng. Đơn đã chốt tiếp tục được giữ nguyên.",
};
function Field({
  field,
  options,
  initial,
}: {
  field: IntakeField;
  options: Option[];
  initial?: unknown;
}) {
  const [key, label, type] = field,
    props = {
      required: true,
      name: key,
      defaultValue: type === "time"
        ? adminDateInput(String(initial ?? ""))
        : String(initial ?? ""),
    };
  const choices = options.filter((o) => o.field === key);
  if (type === "consent")
    return (
      <label className={styles.checkbox}>
        <input type="checkbox" name={key} required />
        {label}
      </label>
    );
  return (
    <label className={styles.field}>
      {label}
      {type === "time" ? " (giờ Việt Nam)" : ""}
      {Array.isArray(type) ? (
        <select {...props}>
          <option value="">Chọn…</option>
          {type.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      ) : type === "id" && choices.length ? (
        <select {...props}>
          <option value="">Chọn…</option>
          {choices.map((o) => (
            <option value={o.id} key={o.id}>
              {o.name} · {o.id.slice(0, 8)}
            </option>
          ))}
        </select>
      ) : type === "long" ? (
        <textarea {...props} maxLength={4000} />
      ) : (
        <input
          {...props}
          type={
            type === "time"
              ? "datetime-local"
              : type === "number" || type === "date"
                ? type
                : "text"
          }
          min={type === "number" ? (key === "cost" ? 0 : 1) : undefined}
          maxLength={250}
          placeholder={type === "id" ? "Mã UUID" : undefined}
        />
      )}
    </label>
  );
}
export function CasePanel({
  screen,
  permissions,
  row,
  done,
  busyChanged,
  options = [],
}: Props) {
  const [action, choose] = useState(""),
    [error, fail] = useState(""),
    [busy, save] = useState(false),
    [lookups, setLookups] = useState<Option[]>([]);
  const retry = useRef({ key: "", signature: "" });
  const spec = caseSpecs[screen],
    member = !permissions;
  const domain =
    spec?.domain ?? (screen === "sessions" ? "system" : "community");
  const manage = permissions?.includes("admin." + domain + ".manage");
  useEffect(() => {
    if (
      !action ||
      member ||
      !["physical", "b2b-invitations", "ai-photo"].includes(screen)
    )
      return;
    const ac = new AbortController();
    void adminRequest<Option[]>("/options/" + screen, { signal: ac.signal })
      .then((v) => {
        if (!ac.signal.aborted) setLookups(v);
      })
      .catch((e) => {
        if (!ac.signal.aborted) fail(e.message);
      });
    return () => ac.abort();
  }, [action, screen, member]);
  const hint = spec?.note ?? note[screen];
  if (!spec && !["sessions", "community-accounts"].includes(screen))
    return !row && hint ? <p className={styles.notice}>{hint}</p> : null;
  const choices = !row
    ? spec
      ? ["create"]
      : []
    : spec
      ? Object.keys(spec.steps[row.status] ?? {})
      : screen === "sessions"
        ? row.status === "active"
          ? ["revoke"]
          : []
        : [row.status === "active" ? "lock" : "activate"];
  const allowed = choices.filter((a) => {
    const role = spec ? caseRole(screen, a) : "staff";
    if (role === "creator")
      return (member || manage) && row?.created_by === currentAccount()?.id;
    if (
      !member &&
      row &&
      (row.subject_id === currentAccount()?.id ||
        (["publish", "approve"].includes(a) &&
          row.created_by === currentAccount()?.id))
    )
      return false;
    if (member) return role === "member" || role === "either";
    return (
      manage &&
      role !== "member" &&
      (!row?.assigned_to || row.assigned_to === currentAccount()?.id)
    );
  });
  const name = (a: string) =>
    a === "create"
      ? "Tạo hồ sơ"
      : a === "revoke" && screen === "violations"
        ? "Thu hồi sản phẩm"
        : a === "accept" && screen === "b2b-invitations"
          ? "Chấp nhận lời mời"
          : a === "resolve" && screen === "violations"
            ? "Kết luận không vi phạm"
            : (caseActions[a] ?? a);
  const fields = spec && action ? decisionFields(screen, action) : [];
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!allowed.includes(action) || busy) return;
    const form = new FormData(e.currentTarget);
    save(true);
    busyChanged?.(true);
    fail("");
    try {
      const fieldsData = Object.fromEntries(
        fields.map(([k, , kind]) => {
          const v = String(form.get(k) ?? "").trim();
          return [
            k,
            kind === "consent"
              ? form.has(k)
              : kind === "number"
                ? Number(v)
                : kind === "time"
                  ? adminInstant(v)
                  : v,
          ];
        }),
      );
      const body = {
        screen,
        action,
        ...(row
          ? { id: row.id, revision: row.revision }
          : { title: form.get("title") }),
        fields: fieldsData,
        reason: form.get("reason"),
      };
      const signature = JSON.stringify(body);
      if (signature !== retry.current.signature)
        retry.current = { signature, key: crypto.randomUUID() };
      await adminRequest("/workflows", {
        method: "POST",
        body: JSON.stringify({ ...body, requestKey: retry.current.key }),
      });
      retry.current = { key: "", signature: "" };
      choose("");
      done();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      save(false);
      busyChanged?.(false);
    }
  }
  if (!allowed.length)
    return !row ? (
      <p className={styles.notice}>
        {hint ??
          (spec?.source === "member"
            ? "Tiếp nhận từ mục Yêu cầu chuyên biệt trong Hỗ trợ."
            : "Dữ liệu trong phạm vi được phân quyền.")}
      </p>
    ) : null;
  const body = (
    <>
      {!row && hint && <p>{hint}</p>}
      <div className={styles.links}>
        {allowed.map((a) => (
          <button
            key={a}
            type="button"
            className={styles.outline}
            aria-expanded={a === action}
            disabled={busy}
            onClick={() => {
              choose(a === action ? "" : a);
              fail("");
            }}
          >
            {a === action ? "Đóng biểu mẫu" : name(a)}
          </button>
        ))}
      </div>
      {action && (
        <form key={action} className={styles.command} onSubmit={submit}>
          <h3>
            {name(action)} · {title(screen)}
          </h3>
          {!row && (
            <label className={styles.field}>
              Tiêu đề
              <input required minLength={3} maxLength={160} name="title" />
            </label>
          )}
          {fields.map((f) => (
            <Field
              key={f[0]}
              field={f}
              options={[...options, ...lookups]}
              initial={f[2] === "time" ? undefined : row?.data?.[f[0]]}
            />
          ))}
          <label className={styles.field}>
            {row ? "Lý do / căn cứ xử lý" : "Mô tả và căn cứ"}
            <textarea name="reason" required minLength={5} maxLength={1000} />
          </label>
          {error && (
            <p className={styles.notice} role="alert">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className="cta">
            {busy ? "Đang lưu…" : "Xác nhận thao tác"}
          </button>
        </form>
      )}
    </>
  );
  return row ? body : <section className={styles.card}>{body}</section>;
}
const states: Record<string, string> = {
  submitted: "Chờ duyệt",
  sent: "Đã mời",
  accepted: "Đã nhận lời",
  declined: "Đã từ chối",
  rejected: "Từ chối",
  approved: "Đã duyệt",
  withdrawn: "Đã rút",
  assigned: "Đã tiếp nhận",
  scheduled: "Chờ xác nhận chi phí",
  confirmed: "Đã xác nhận",
  processing: "Đang thực hiện",
  cancelled: "Đã hủy",
  resolved: "Hoàn tất",
  needs_info: "Cần bổ sung",
  expired: "Hết hạn",
  revoked: "Đã thu hồi",
  recalled: "Đã thu hồi",
};
export function MyRequests({ caseId }: { caseId: string | null }) {
  const [data, setData] = useState<Mine>(),
    [error, fail] = useState(""),
    [version, refresh] = useState(0),
    [screen, select] = useState("privacy");
  const done = () => {
    setData(undefined);
    refresh((n) => n + 1);
  };
  useEffect(() => {
    const ac = new AbortController();
    fail("");
    void adminRequest<Mine>("/requests", { signal: ac.signal })
      .then((r) => {
        if (!ac.signal.aborted) setData(r);
      })
      .catch((e) => {
        if (!ac.signal.aborted) fail(e.message);
      });
    return () => ac.abort();
  }, [version]);
  if (error)
    return (
      <p role="alert">
        {error} <button onClick={done}>Thử lại</button>
      </p>
    );
  if (!data) return <p role="status">Đang tải yêu cầu…</p>;
  const options = [
    ...data.choices,
    ...data.shops.map((s) => ({ ...s, field: "shopId" })),
  ];
  return (
    <div className={styles.requestBox}>
      {version > 0 && <p role="status">Đã cập nhật danh sách.</p>}
      <label className={styles.field}>
        Loại yêu cầu
        <select value={screen} onChange={(e) => select(e.target.value)}>
          {Object.keys(caseSpecs)
            .filter((k) => caseSpecs[k].source === "member")
            .map((k) => (
              <option key={k} value={k}>
                {title(k)}
              </option>
            ))}
        </select>
      </label>
      <CasePanel key={screen} screen={screen} done={done} options={options} />
      {data.guidance.map((g) => (
        <details key={g.id}>
          <summary>{g.title}</summary>
          <p>{g.body}</p>
        </details>
      ))}
      <h3>Hồ sơ và lời mời của tôi</h3>
      {!data.rows.length && <p>Chưa có hồ sơ.</p>}
      {caseId && !data.rows.some((r) => r.id === caseId) && (
        <p role="status">
          Không tìm thấy hồ sơ này trong các yêu cầu gần đây của bạn.
        </p>
      )}
      {[...data.rows]
        .sort((a, b) => Number(b.id === caseId) - Number(a.id === caseId))
        .map((r) => (
          <details key={r.id} open={r.id === caseId}>
            <summary>
              {r.title} · {states[r.status] ?? r.status}
            </summary>
            <p>
              {title(r.screen)} ·{" "}
              {adminTime(r.updated_at)}
            </p>
            <p>{r.reason}</p>
            {caseSpecs[r.screen]?.fields.map(([key, label, kind]) => (
              <p key={key}>
                {label} ·{" "}
                {kind === "time"
                  ? adminTime(String(r.data[key]))
                  : kind === "consent"
                    ? "Đã xác nhận"
                    : String(r.data[key])}
              </p>
            ))}
            {r.screen === "physical" && r.data.cost != null && (
              <p>
                Đội {String(r.data.team)} · Chi phí{" "}
                {Number(r.data.cost).toLocaleString("vi-VN")} đồng
              </p>
            )}
            {r.screen === "b2b-invitations" && r.status === "accepted" && (
              <Assessment
                shopId={String(r.data.shopId)}
                options={options}
                done={done}
              />
            )}
            <CasePanel
              screen={r.screen}
              row={r}
              options={options}
              done={done}
            />
          </details>
        ))}
    </div>
  );
}
function Assessment({
  shopId,
  options,
  done,
}: {
  shopId: string;
  options: Option[];
  done: () => void;
}) {
  const [error, fail] = useState(""),
    [busy, save] = useState(false),
    key = useRef({ body: "", id: "" });
  const fields: IntakeField[] = [
    ["capability", "Năng lực"],
    ["moq", "Số lượng tối thiểu", "number"],
    ["maxLot", "Lô tối đa", "number"],
    ["capacity", "Công suất", "number"],
    ["leadDays", "Thời gian chuẩn bị (ngày)", "number"],
    ["evidence", "Minh chứng", "long"],
  ];
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    save(true);
    fail("");
    const f = new FormData(e.currentTarget),
      data = {
        shopId,
        skuIds: f.getAll("sku"),
        ...Object.fromEntries(
          fields.map(([k, , kind]) => [
            k,
            kind === "number" ? Number(f.get(k)) : f.get(k),
          ]),
        ),
      };
    const body = JSON.stringify(data);
    if (key.current.body !== body)
      key.current = { body, id: crypto.randomUUID() };
    try {
      await adminRequest(
        "/assessments",
        {
          method: "POST",
          body: JSON.stringify({ data, requestKey: key.current.id }),
        },
        "b2b",
      );
      done();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      save(false);
    }
  }
  return (
    <form className={styles.command} onSubmit={send}>
      <h4>Đăng ký năng lực cung ứng</h4>
      <label className={styles.field}>
        SKU đang bán
        <select name="sku" multiple required>
          {options
            .filter((o) => o.field === "sku" && o.shop_id === shopId)
            .map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
        </select>
      </label>
      {fields.map((f) => (
        <Field key={f[0]} field={f} options={[]} />
      ))}
      {error && <p role="alert">{error}</p>}
      <button className="cta" disabled={busy}>
        Nộp hồ sơ B2B
      </button>
    </form>
  );
}
