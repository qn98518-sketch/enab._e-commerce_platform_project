"use client";

import { useEffect, useState, type FormEvent } from "react";
import { readDemoSession } from "./demoSession";
import { readLocal, writeLocal } from "./demoStore";
import { demoRequest } from "./demoApi";

export const demoPolicies = [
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
const key = () => `enab.demo-policy-acceptance.${readDemoSession() || "guest"}`;
export async function loadDemoPolicies(): Promise<DisplayPolicy[]> {
  const approved = await demoRequest<PolicyRow[]>("/policies");
  return demoPolicies.map(([key]) => {
    const row = approved.find((item) => item.policy_key === key);
    if (!row)
      throw new Error(
        "Thiếu chính sách. Vui lòng chạy bản cập nhật dữ liệu mẫu.",
      );
    return {
      key,
      ref: row.id,
      title: row.title,
      body: row.body,
      version: row.version,
      owner: row.owner,
      effectiveAt: row.effective_at,
      sample: row.id.startsWith("example-"),
    };
  });
}

export function readDemoPolicyReceipt(
  policies: DisplayPolicy[],
): Receipt | null {
  const receipt = readLocal<Receipt | null>(key(), null);
  return receipt &&
    Array.isArray(receipt.policies) &&
    policies.every((policy) => receipt.policies.includes(policy.ref))
    ? receipt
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
}: {
  policies: DisplayPolicy[];
  order?: string;
}) {
  return (
    <>
      {policies.map((policy) => (
        <details
          className="surface review-card policy-article"
          key={policy.key}
          data-policy={policy.key}
        >
          <summary>{policy.title}</summary>
          <p>
            Phiên bản {policy.version} · {policy.owner}{" "}
            {policy.effectiveAt &&
              new Date(policy.effectiveAt).toLocaleDateString("vi-VN")}
          </p>
          <p className="policy-body">{policy.body}</p>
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
                {label}
              </a>
            ))}
            {policy.key === "protection" && (
              <a className="cta outline" href="/support">
                Theo dõi phiếu hỗ trợ
              </a>
            )}
            {policy.key === "privacy" && (
              <a className="cta outline" href="/history">
                Quản lý lịch sử xem
              </a>
            )}
          </div>
        </details>
      ))}
    </>
  );
}

export function DemoPolicyPage() {
  const [policies, setPolicies] = useState<DisplayPolicy[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    void loadDemoPolicies()
      .then(setPolicies)
      .catch(() =>
        setError(
          "Không thể tải chính sách. Hãy kiểm tra kết nối và dữ liệu mẫu.",
        ),
      );
  }, []);
  return (
    <section className="shell review-workspace">
      <h1>Chính sách của enab.</h1>
      <p>
        Các quy định và thời hạn sau đây chỉ là ví dụ thử nghiệm, chưa được
        khách hàng phê duyệt.
      </p>
      {error && <p role="alert">{error}</p>}
      <PolicyArticles policies={policies} />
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
};
export function DemoPolicyAdmin() {
  const [items, setItems] = useState<PolicyRow[]>([]),
    [policyKey, setPolicyKey] = useState("purchase"),
    [title, setTitle] = useState(""),
    [body, setBody] = useState(""),
    [version, setVersion] = useState(""),
    [owner, setOwner] = useState(""),
    [effectiveAt, setEffectiveAt] = useState(""),
    [error, setError] = useState("");
  const allowed = readDemoSession() === "policy-owner";
  async function load() {
    setItems(await demoRequest<PolicyRow[]>("/policies/drafts"));
  }
  useEffect(() => {
    if (allowed)
      void load().catch(() => setError("Không kết nối được API thử nghiệm."));
  }, [allowed]);
  async function create(event: FormEvent) {
    event.preventDefault();
    try {
      await demoRequest("/policies/drafts", {
        method: "POST",
        body: JSON.stringify({
          policyKey,
          title,
          body,
          version,
          owner,
          effectiveAt: new Date(effectiveAt).toISOString(),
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
    }
  }
  async function approve(id: string) {
    try {
      await demoRequest(`/policies/${encodeURIComponent(id)}/approve`, {
        method: "POST",
      });
      setError("");
      await load();
    } catch {
      setError("Chưa duyệt được phiên bản. Vui lòng thử lại.");
    }
  }
  if (!allowed)
    return (
      <section className="shell review-workspace">
        <h1>Quản lý chính sách</h1>
        <p>Chỉ vai trò quản lý chính sách thử nghiệm được truy cập.</p>
      </section>
    );
  return (
    <section className="shell review-workspace">
      <h1>Quản lý chính sách thử nghiệm</h1>
      <p>
        Chỉ nhập nội dung giả lập. Việc duyệt ở đây không có nghĩa là khách hàng
        đã phê duyệt điều khoản.
      </p>
      {error && <p role="alert">{error}</p>}
      <form className="surface review-card" onSubmit={create}>
        <h2>Tạo phiên bản mẫu</h2>
        <label>
          Loại chính sách
          <select
            value={policyKey}
            onChange={(event) => setPolicyKey(event.target.value)}
          >
            {demoPolicies.map(([id, label]) => (
              <option value={id} key={id}>
                {label}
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
          Nội dung mẫu
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            required
            maxLength={30000}
          />
        </label>
        <label>
          Mã phiên bản
          <input
            value={version}
            onChange={(event) => setVersion(event.target.value)}
            required
            maxLength={100}
          />
        </label>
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
        <button className="cta">Tạo bản nháp</button>
      </form>
      <h2>Các phiên bản</h2>
      {items.length === 0 && <p>Chưa có phiên bản.</p>}
      {items.map((item) => (
        <article key={item.id} className="surface review-card">
          <h3>
            {item.title} · {item.version}
          </h3>
          <p>
            {item.status === "approved" ? "Đã duyệt thử nghiệm" : "Bản nháp"} ·{" "}
            {item.owner} · Hiệu lực{" "}
            {new Date(item.effective_at).toLocaleString("vi-VN")}
          </p>
          <p>{item.body}</p>
          {item.status === "draft" && (
            <button className="cta" onClick={() => void approve(item.id)}>
              Duyệt phiên bản mẫu
            </button>
          )}
        </article>
      ))}
    </section>
  );
}

export function DemoPolicyGate({
  policies,
  onAccept,
  onCancel,
}: {
  policies: DisplayPolicy[];
  onAccept: (receipt: Receipt) => void;
  onCancel: () => void;
}) {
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
        await demoRequest("/policies/acceptances", {
          method: "POST",
          body: JSON.stringify({ policyVersionIds: acceptedVersions }),
        });
      writeLocal(key(), receipt);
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
      aria-labelledby="demo-policy-title"
    >
      <h2 id="demo-policy-title">Xem chính sách trước khi tiếp tục</h2>
      <p>
        Đây chỉ là bản mẫu cho thử nghiệm, không phải nội dung pháp lý đã được
        phê duyệt. Mở từng mục và cuộn đến cuối bằng chuột, bàn phím hoặc thiết
        bị hỗ trợ.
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
            {policy.title}{" "}
            {read.includes(policy.key) ? "— Đã xem đến cuối" : "— Chưa xem hết"}
          </summary>
          <div
            className="policy-scroll"
            tabIndex={0}
            aria-label={policy.title}
            onScroll={(event) => atEnd(policy.key, event.currentTarget)}
          >
            <h3>{policy.title}</h3>
            <p>
              Phiên bản thử nghiệm: {policy.version} · {policy.owner}
              {policy.effectiveAt
                ? ` · ${new Date(policy.effectiveAt).toLocaleString("vi-VN")}`
                : ""}
            </p>
            <p className="policy-body">{policy.body}</p>
            <p>
              Nội dung này chỉ dành cho môi trường thử nghiệm, không phải cam
              kết pháp lý đã được khách hàng phê duyệt.
            </p>
            <p>Bạn đã đến cuối phần nội dung mẫu này.</p>
          </div>
        </details>
      ))}
      <p>
        Chọn Tiếp tục để đồng ý với điều khoản mẫu. Hệ thống ghi tài khoản,
        phiên bản và thời điểm. Tuyên bố trợ năng chỉ cần đọc.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="review-actions">
        <button
          className="cta"
          disabled={read.length !== policies.length || saving}
          onClick={() => void accept()}
        >
          Tiếp tục
        </button>
        <button type="button" disabled={saving} onClick={onCancel}>
          Từ chối và quay lại
        </button>
      </div>
    </section>
  );
}
