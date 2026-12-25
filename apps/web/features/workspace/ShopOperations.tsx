"use client";
import { useEffect, useState } from "react";
import WorkspaceImage from "./WorkspaceImage";
import { workspaceRequest } from "./api";

export type ProfileData = {
  name: string;
  introduction: string;
  contact: string;
  shippingPolicy: string;
  returnPolicy: string;
  logo: string;
  banner: string;
};
const fields = {
  shippingPolicy: "Chính sách vận chuyển",
  returnPolicy: "Chính sách đổi trả",
  contact: "Thông tin liên hệ",
};
type Operations = {
  serverNow: string;
  days: number;
  kind: string;
  offset: number;
  total: number;
  hasMore: boolean;
  counts: Record<string, number>;
  limits: Record<keyof typeof fields, string[]>;
  orders: {
    id: string;
    number?: string;
    item: string;
    placed_at: string;
    due_at?: string;
    status?: string;
    completed?: boolean;
  }[];
};
type Draft = {
  status?: string;
  id: string;
  revision: number;
  updated_at: string;
  data: { name: string; sku: string };
};
type Decision = { draft_id: string; draft_revision: number; status: string };
type Product = { draft_id: string; active: boolean };
export const stages = {
  draft: "Nháp",
  pending: "Chờ duyệt",
  fix: "Cần sửa",
  live: "Đang bán",
  off: "Ngừng bán",
};
export function stage(d: Draft, decisions: Decision[], products: Product[]) {
  if (d.status) {
    if (d.status === "submitted") return "pending";
    if (["needs_info", "rejected"].includes(d.status)) return "fix";
    if (d.status === "draft") return "draft";
    return products.find((p) => p.draft_id === d.id)?.active ? "live" : "off";
  }
  const latest = decisions.find((x) => x.draft_id === d.id);
  const product = products.find((x) => x.draft_id === d.id);
  if (!latest || latest.draft_revision !== d.revision) return "draft";
  if (latest.status === "pending") return "pending";
  if (latest.status === "rejected" || latest.status === "needs_info")
    return "fix";
  return product?.active ? "live" : "off";
}
export function useOperations(enabled: boolean) {
  const [ops, set] = useState<Operations>();
  useEffect(() => {
    if (enabled)
      void workspaceRequest<Operations>("/shops/operations")
        .then(set)
        .catch(() => set(undefined));
  }, [enabled]);
  return ops;
}
export function Overview({
  ops,
  open,
}: {
  ops?: Operations;
  drafts: Draft[];
  open: (id: string) => void;
}) {
  const [data, setData] = useState(ops),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => setData(ops), [ops]);
  async function load(days: number, kind: string, offset = 0) {
    setBusy(true);
    try {
      setData(
        await workspaceRequest<Operations>(
          `/shops/operations?days=${days}&kind=${kind}&offset=${offset}`,
        ),
      );
      setError("");
    } catch {
      setError("Chưa tải được tổng quan. Giữ bộ lọc hiện tại và thử lại.");
    } finally {
      setBusy(false);
    }
  }
  if (!data) return <p role="status">Đang tải dữ liệu vận hành…</p>;
  const labels: Record<string, string> = {
    pending: "Đơn chờ",
    overdue: "Quá hạn",
    all: "Lịch sử đơn",
    drafts: "Bản nháp",
  };
  return (
    <section className="surface review-card" aria-label="Tổng quan gian hàng">
      <h2>Việc cần làm</h2>
      <p>Số liệu từ máy chủ, theo ngày đặt đơn hoặc lần lưu nháp cuối.</p>
      <label>
        Kỳ báo cáo
        <select
          value={data.days}
          disabled={busy}
          onChange={(e) => void load(Number(e.target.value), data.kind)}
        >
          <option value={7}>7 ngày qua</option>
          <option value={30}>30 ngày qua</option>
        </select>
      </label>
      <div className="review-actions">
        {Object.entries(labels).map(([k, label]) => (
          <button
            key={k}
            disabled={busy}
            aria-pressed={data.kind === k}
            onClick={() => void load(data.days, k)}
          >
            {label} · {data.counts[k]}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert">
          {error}
          <button onClick={() => void load(data.days, data.kind, data.offset)}>
            Thử lại
          </button>
        </p>
      )}
      <h3 aria-live="polite">
        {labels[data.kind]} · {data.total} kết quả
      </h3>
      {busy && <p role="status">Đang tải…</p>}
      <ul>
        {data.orders.map((r) => (
          <li key={r.id}>
            {data.kind === "drafts" ? (
              <button onClick={() => open(r.id)}>
                {r.item || "Chưa đặt tên"}
              </button>
            ) : (
              <a href="/seller?section=orders">
                EN-{r.number} · {r.status} ·{" "}
                {new Date(r.placed_at).toLocaleString("vi-VN")}
              </a>
            )}
          </li>
        ))}
      </ul>
      <div className="review-actions">
        {data.offset > 0 && (
          <button
            disabled={busy}
            onClick={() =>
              void load(data.days, data.kind, Math.max(0, data.offset - 25))
            }
          >
            Trang trước
          </button>
        )}
        {data.hasMore && (
          <button
            disabled={busy}
            onClick={() => void load(data.days, data.kind, data.offset + 25)}
          >
            Trang sau
          </button>
        )}
      </div>
    </section>
  );
}
export function ShopDetails({ data }: { data: ProfileData }) {
  return (
    <section className="surface review-card" data-shop-details="">
      {data.banner && (
        <WorkspaceImage
          className="shop-profile-banner"
          src={data.banner}
          alt=""
        />
      )}
      {data.logo && (
        <WorkspaceImage
          className="shop-profile-logo"
          src={data.logo}
          alt={"Logo " + data.name}
        />
      )}
      {data.introduction && <p>{data.introduction}</p>}
      {data.contact && (
        <p>
          <strong>Liên hệ:</strong> {data.contact}
        </p>
      )}
      {data.shippingPolicy && (
        <p>
          <strong>Vận chuyển:</strong> {data.shippingPolicy}
        </p>
      )}
      {data.returnPolicy && (
        <p>
          <strong>Đổi trả:</strong> {data.returnPolicy}
        </p>
      )}
    </section>
  );
}
export function ShopFields({
  data,
  limits,
  update,
}: {
  data: ProfileData;
  limits?: Operations["limits"];
  update: (patch: Partial<ProfileData>) => void;
}) {
  const [mobile, setMobile] = useState(true),
    [error, setError] = useState("");
  async function pick(field: "logo" | "banner", file?: File) {
    if (!file) return;
    try {
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 2000000
      )
        throw Error();
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas"),
        ratio = Math.min(
          1,
          (field === "logo" ? 240 : 960) /
            Math.max(bitmap.width, bitmap.height),
        );
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error();
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const url = canvas.toDataURL("image/jpeg", 0.8);
      if (url.length > 700000) throw Error();
      update({ [field]: url });
      setError("");
    } catch {
      setError("Ảnh không hợp lệ. Chọn lại JPG, PNG hoặc WebP tối đa 2 MB.");
    }
  }
  return (
    <>
      <label>
        Tên gian hàng
        <input
          required
          maxLength={120}
          value={data.name}
          onChange={(e) => update({ name: e.target.value })}
        />
      </label>
      <label>
        Giới thiệu
        <textarea
          maxLength={2000}
          value={data.introduction}
          onChange={(e) => update({ introduction: e.target.value })}
        />
      </label>
      {(["logo", "banner"] as const).map((k) => (
        <div key={k} className="ws-upload-row">
          <label>
            {k === "logo" ? "Logo gian hàng" : "Ảnh bìa gian hàng"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                void pick(k, e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {data[k] && (
            <button type="button" onClick={() => update({ [k]: "" })}>
              {k === "logo" ? "Xóa logo" : "Xóa ảnh bìa"}
            </button>
          )}
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
      <p>
        Chọn phương án trong giới hạn của sàn. Để trống để dùng quy định chung.
      </p>
      {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
        <label key={k}>
          {fields[k]}
          <select
            value={data[k]}
            onChange={(e) => update({ [k]: e.target.value })}
          >
            <option value="">Theo quy định chung</option>
            {limits?.[k].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          {limits && data[k] && !limits[k].includes(data[k]) && (
            <span role="alert">Vui lòng chọn lại {fields[k]}.</span>
          )}
        </label>
      ))}
      <div className="review-actions">
        {["Di động", "Máy tính"].map((label, i) => (
          <button
            type="button"
            key={label}
            aria-pressed={mobile === (i === 0)}
            className="cta outline"
            onClick={() => setMobile(i === 0)}
          >
            {label}
          </button>
        ))}
      </div>
      <div style={{ overflowX: "auto", maxWidth: "100%" }}>
        <div
          data-shop-preview=""
          style={{
            width: mobile ? 390 : 1024,
            maxWidth: mobile ? "100%" : undefined,
            overflowWrap: "anywhere",
          }}
        >
          <h3>Xem trước: {data.name}</h3>
          <ShopDetails data={data} />
        </div>
      </div>
    </>
  );
}
