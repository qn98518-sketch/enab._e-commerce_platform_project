"use client";

import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronDown } from "lucide-react";

import { workspaceRequest } from "./api";
import "./workspace.css";

export const policyLabels = [
  ["purchase", "Điều kiện mua hàng"],
  ["shipping", "Vận chuyển"],
  ["returns", "Đổi trả và hoàn tiền"],
  ["protection", "Bảo vệ người mua"],
  ["terms", "Điều khoản sử dụng"],
  ["privacy", "Quyền riêng tư"],
  ["accessibility", "Tuyên bố trợ năng"],
] as const;
type Receipt = { version: string; policies: string[]; acceptedAt: string };
export type DisplayPolicy = {
  key: string;
  ref: string;
  title: string;
  body: string;
  version: string;
  owner: string;
  effectiveAt?: string;
  sample: boolean;
};
export async function loadWorkspacePolicies(
  id?: string,
): Promise<DisplayPolicy[]> {
  const r = await fetch(
    "/api/backend/workspace/policies" +
      (id ? "?id=" + encodeURIComponent(id) : ""),
    { cache: "no-store", signal: AbortSignal.timeout(15000) },
  );
  if (!r.ok) throw Error("Chưa tải được chính sách.");
  const rows = (await r.json()) as PolicyRow[];
  return rows.map((row) => ({
    key: row.policy_key,
    ref: row.id,
    title: row.title,
    body: row.body,
    version: String(row.version),
    owner: row.owner,
    effectiveAt: row.effective_at,
    sample: false,
  }));
}
export async function readPolicyReceipt(
  policies: DisplayPolicy[],
): Promise<Receipt | null> {
  const rows = await workspaceRequest<
    { content_id: string; accepted: boolean; recorded_at: string }[]
  >("/policies/acceptances");
  const required = policies.filter((p) => p.key !== "accessibility");
  return required.every((p) =>
    rows.some((r) => r.content_id === p.ref && r.accepted),
  )
    ? {
        version: policies.map((p) => p.key + ":" + p.version).join(","),
        policies: required.map((p) => p.ref),
        acceptedAt: rows[0]?.recorded_at ?? "",
      }
    : null;
}

const links: Record<string, [string, string][]> = {
  shipping: [["shipping", "Báo giao hàng thất bại"]],
  returns: [["return", "Yêu cầu đổi trả"]],
  protection: [
    ["report", "Báo cáo vấn đề"],
    ["dispute", "Gửi tranh chấp"],
  ],
  privacy: [
    ["correct", "Yêu cầu chỉnh sửa dữ liệu"],
    ["erase", "Yêu cầu xóa dữ liệu"],
  ],
  accessibility: [["barrier", "Báo rào cản bằng văn bản"]],
};
export function PolicyArticles({
  policies,
  order,
  activeKey,
}: {
  policies: DisplayPolicy[];
  order?: string;
  activeKey?: string;
}) {
  const ui = useTranslation();
  const [openKey, setOpenKey] = useState<string | undefined>(activeKey);
  const articleRefs = useRef<Record<string, HTMLDetailsElement | null>>({});

  useEffect(() => {
    if (!activeKey) return;
    setOpenKey(activeKey);
    const target = articleRefs.current[activeKey];
    if (target) {
      target.open = true;
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [activeKey, policies]);

  return (
    <>
      {policies.map((policy) => {
        const isActive = activeKey === policy.key;
        const isOpen = openKey === policy.key;
        return (
          <details
            ref={(el) => {
              articleRefs.current[policy.key] = el;
            }}
            className={`surface review-card policy-article${isActive ? " policy-article-active" : ""}`}
            key={policy.key}
            id={`policy-${policy.key}`}
            data-policy={policy.key}
            open={isOpen}
            onToggle={(event) => {
              if (event.currentTarget.open) {
                setOpenKey(policy.key);
              } else if (openKey === policy.key) {
                setOpenKey(undefined);
              }
            }}
          >
            <summary className="policy-summary">
              <span>{ui(policy.title)}</span>
              <ChevronDown
                size={18}
                className="policy-chevron"
                aria-hidden="true"
              />
            </summary>
            <p className="policy-meta">
              {ui("Phiên bản")} {policy.version} · {ui(policy.owner)}
              {policy.effectiveAt
                ? ` · ${ui("Hiệu lực")} ${new Date(policy.effectiveAt).toLocaleDateString("vi-VN")}`
                : ""}
            </p>
            <p className="policy-body">{ui(policy.body)}</p>
            <div className="review-actions">
              {links[policy.key]?.map(([topic, label]) => (
                <a
                  className="cta outline"
                  key={topic}
                  href={
                    "/support?" +
                    new URLSearchParams({ topic, ...(order ? { order } : {}) })
                  }
                >
                  {ui(label)}
                </a>
              ))}
              {policy.key === "protection" && (
                <a className="cta outline" href="/support">
                  {ui("Theo dõi phiếu hỗ trợ")}
                </a>
              )}
              {policy.key === "privacy" && (
                <a className="cta outline" href="/history">
                  {ui("Quản lý lịch sử xem")}
                </a>
              )}
            </div>
          </details>
        );
      })}
    </>
  );
}

export function WorkspacePolicyPage({
  id,
  section,
}: {
  id?: string;
  section?: string;
}) {
  const ui = useTranslation();
  const [policies, setPolicies] = useState<DisplayPolicy[]>([]);
  const [selected, setSelected] = useState<string | undefined>(section);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    setSelected(section);
  }, [section]);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    void loadWorkspacePolicies(id)
      .then((rows) => {
        if (!live) return;
        setPolicies(rows);
        setLoading(false);
      })
      .catch(() => {
        if (!live) return;
        setError("Không thể tải chính sách. Hãy kiểm tra kết nối và dữ liệu.");
        setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [id]);
  const activeKey =
    selected && policies.some((p) => p.key === selected)
      ? selected
      : policies[0]?.key;
  return (
    <section className="shell review-workspace lam-workspace policy-page">
      <h1>{ui("Chính sách của enab.")}</h1>
      <p>
        {ui("Phiên bản, ngày hiệu lực và đơn vị phụ trách được ghi tại từng chính sách.")}
      </p>
      {policies.length > 1 && (
        <nav className="policy-nav" aria-label={ui("Danh mục chính sách")}>
          {policies.map((policy) => (
            <button
              key={policy.key}
              type="button"
              className="policy-pill"
              aria-pressed={activeKey === policy.key}
              onClick={() => setSelected(policy.key)}
            >
              {ui(policy.title)}
            </button>
          ))}
        </nav>
      )}
      {error && <p role="alert">{ui(error)}</p>}
      {loading && !error && (
        <p role="status">{ui("Đang tải chính sách…")}</p>
      )}
      {!loading && !error && !policies.length && (
        <p role="status">
          {ui("Chưa có chính sách chính thức được công bố trong mục này.")}
        </p>
      )}
      <PolicyArticles policies={policies} activeKey={activeKey} />
    </section>
  );
}

type PolicyRow = {
  id: string;
  policy_key: string;
  title: string;
  body: string;
  version: string;
  owner: string;
  effective_at: string;
  status: string;
  sample?: boolean;
};
export function WorkspacePolicyAdmin({ allowed }: { allowed: boolean }) {
  const ui = useTranslation();
  const [items, setItems] = useState<PolicyRow[]>([]),
    [policyKey, setPolicyKey] = useState("purchase"),
    [title, setTitle] = useState(""),
    [body, setBody] = useState(""),
    [version, setVersion] = useState(""),
    [owner, setOwner] = useState(""),
    [effectiveAt, setEffectiveAt] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");

  async function load() {
    setItems(await workspaceRequest<PolicyRow[]>("/policies/drafts"));
  }
  useEffect(() => {
    if (allowed)
      void load().catch(() =>
        setError("Chưa tải được dữ liệu. Vui lòng thử lại."),
      );
  }, [allowed]);
  async function create(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const parsedDate = new Date(effectiveAt);
      if (Number.isNaN(parsedDate.getTime()))
        throw Error("Ngày hiệu lực không hợp lệ.");
      await workspaceRequest("/policies/drafts", {
        method: "POST",
        body: JSON.stringify({
          key: policyKey,
          title,
          body,
          owner,
          effectiveAt: parsedDate.toISOString(),
        }),
      });
      setTitle("");
      setBody("");
      setVersion("");
      setOwner("");
      setEffectiveAt("");
      setError("");
      await load();
    } catch {
      setError(
        "Chưa tạo được phiên bản. Kiểm tra nội dung, ngày hiệu lực và mã phiên bản.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function approve(id: string) {
    if (busy) return;
    setBusy(true);
    try {
      await workspaceRequest(`/policies/${encodeURIComponent(id)}/approve`, {
        method: "POST",
      });
      setError("");
      await load();
    } catch {
      setError("Chưa duyệt được phiên bản. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }
  if (!allowed)
    return (
      <section className="shell review-workspace lam-workspace">
        <h1>Quản lý chính sách</h1>
        <p>Chỉ vai trò quản lý chính sách được truy cập.</p>
      </section>
    );
  return (
    <section className="shell review-workspace lam-workspace">
      <h1>Quản lý chính sách </h1>
      <p>
        Nội dung mẫu được giữ ở nháp. Chỉ công bố phiên bản chính thức sau khi
        được người phụ trách rà soát.
      </p>
      {error && <p role="alert">{ui(error)}</p>}
      <form className="surface review-card" onSubmit={create}>
        <h2>Tạo phiên bản chính thức ở nháp</h2>
        <label>
          Loại chính sách
          <select
            value={policyKey}
            onChange={(event) => setPolicyKey(event.target.value)}
          >
            {policyLabels.map(([id, label]) => (
              <option value={id} key={id}>
                {ui(label)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tiêu đề
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
            maxLength={200}
          />
        </label>
        <label>
          {ui("Nội dung")}
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            required
            maxLength={20000}
          />
        </label>
        <p>Phiên bản được cấp tự động khi lưu.</p>
        <label>
          Đơn vị phụ trách
          <input
            value={owner}
            onChange={(event) => setOwner(event.target.value)}
            required
            maxLength={200}
          />
        </label>
        <label>
          Thời điểm hiệu lực
          <input
            type="datetime-local"
            step="1"
            value={effectiveAt}
            onChange={(event) => setEffectiveAt(event.target.value)}
            required
          />
        </label>
        <button className="cta" disabled={busy}>
          Tạo bản nháp
        </button>
      </form>
      <h2>Các phiên bản</h2>
      {items.length === 0 && <p>Chưa có phiên bản.</p>}
      {items.map((item) => (
        <article key={item.id} className="surface review-card">
          <h3>
            {item.title} · {item.version}
          </h3>
          <p>
            {item.status === "approved" ? ui("Đã duyệt") + " " : ui("Bản nháp")} ·{" "}
            {item.owner} · Hiệu lực{" "}
            {new Date(item.effective_at).toLocaleString("vi-VN")}
          </p>
          {item.sample && <p>Nháp mẫu — không được công bố.</p>}
          <p>{item.body}</p>
          {item.status === "draft" && !item.sample && (
            <button
              className="cta"
              disabled={busy}
              onClick={() => void approve(item.id)}
            >
              Công bố phiên bản
            </button>
          )}
        </article>
      ))}
    </section>
  );
}

export function PolicyGate({
  policies,
  onAccept,
  onCancel,
}: {
  policies: DisplayPolicy[];
  onAccept: (receipt: Receipt) => void;
  onCancel: () => void;
}) {
  const ui = useTranslation();
  const [read, setRead] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const atEnd = (id: string, element: HTMLElement) => {
    if (element.scrollTop + element.clientHeight >= element.scrollHeight - 2)
      setRead((previous) =>
        previous.includes(id) ? previous : [...previous, id],
      );
  };
  async function accept() {
    if (read.length !== policies.length || saving) return;
    setSaving(true);
    const receipt = {
      version: policies
        .map((policy) => `${policy.key}:${policy.version}`)
        .join(","),
      policies: policies.map((policy) => policy.ref),
      acceptedAt: new Date().toISOString(),
    };
    try {
      const acceptedVersions = policies
        .filter((policy) => policy.key !== "accessibility")
        .map((policy) => policy.ref);
      if (acceptedVersions.length)
        await workspaceRequest("/policies/acceptances", {
          method: "POST",
          body: JSON.stringify({ policyVersionIds: acceptedVersions }),
        });

      onAccept(receipt);
    } catch {
      setError(
        "Không thể lưu xác nhận hoặc chính sách đã thay đổi. Vui lòng thử lại.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <section
      className="surface policy-gate"
      aria-labelledby="workspace-policy-title"
    >
      <h2 id="workspace-policy-title">Xem chính sách trước khi tiếp tục</h2>
      <p>
        Mở từng mục để đọc nội dung đang có hiệu lực. Bạn có thể dùng chuột, bàn
        phím hoặc thiết bị hỗ trợ.
      </p>
      {policies.map((policy) => (
        <details
          key={policy.key}
          onToggle={(event) => {
            if (event.currentTarget.open) {
              const panel =
                event.currentTarget.querySelector<HTMLElement>(
                  ".policy-scroll",
                );
              if (panel) requestAnimationFrame(() => atEnd(policy.key, panel));
            }
          }}
        >
          <summary>
            {ui(policy.title)}{" "}
            {read.includes(policy.key) ? "— Đã xem đến cuối" : "— Chưa xem hết"}
          </summary>
          <div
            className="policy-scroll"
            tabIndex={0}
            aria-label={ui(policy.title)}
            onScroll={(event) => atEnd(policy.key, event.currentTarget)}
          >
            <h3>{ui(policy.title)}</h3>
            <p>
              Phiên bản: {policy.version} · {ui(policy.owner)}
              {policy.effectiveAt
                ? ` · ${new Date(policy.effectiveAt).toLocaleString("vi-VN")}`
                : ""}
            </p>
            <p className="policy-body">{ui(policy.body)}</p>
            <p>Vui lòng đọc nội dung trước khi xác nhận.</p>
            <p>Bạn đã đến cuối phần nội dung này.</p>
          </div>
        </details>
      ))}
      <p>
        Chọn Tiếp tục để đồng ý với điều khoản. Hệ thống ghi tài khoản, phiên
        bản và thời điểm. Tuyên bố trợ năng chỉ cần đọc.
      </p>
      {error && <p role="alert">{ui(error)}</p>}
      <div className="review-actions">
        <button
          className="cta"
          disabled={read.length !== policies.length || saving}
          onClick={() => void accept()}
        >
          {ui("Tiếp tục")}
        </button>
        <button type="button" disabled={saving} onClick={onCancel}>
          Từ chối và quay lại
        </button>
      </div>
    </section>
  );
}
