"use client";
import { useEffect, useState } from "react";
import { demoRequest } from "./demoApi";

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
  limits: Record<keyof typeof fields, string[]>;
  orders: {
    id: string;
    item: string;
    placed_at: string;
    due_at: string;
    completed: boolean;
    overdue: boolean;
  }[];
};
type Draft = {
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
  const latest = decisions.find((x) => x.draft_id === d.id);
  const product = products.find((x) => x.draft_id === d.id);
  if (!latest || latest.draft_revision !== d.revision) return "draft";
  if (latest.status === "pending") return "pending";
  if (latest.status === "rejected" || latest.status === "needs_info") return "fix";
  return product?.active ? "live" : "off";
}
export function useOperations(enabled: boolean) {
  const [ops, set] = useState<Operations>();
  useEffect(() => {
    if (enabled)
      void demoRequest<Operations>("/shops/operations")
        .then(set)
        .catch(() => set(undefined));
  }, [enabled]);
  return ops;
}
export function Overview({
  ops,
  drafts,
  open,
}: {
  ops?: Operations;
  drafts: Draft[];
  open: (id: string) => void;
}) {
  const [days, setDays] = useState(7),
    [active, select] = useState("Đơn chờ");
  if (!ops) return <p role="status">Chưa tải được dữ liệu vận hành mẫu.</p>;
  const cutoff = Date.now() - days * 86400000;
  const orders = ops.orders.filter((o) => Date.parse(o.placed_at) >= cutoff);
  const rows: Record<string, { id: string; text: string }[]> = {};
  for (const label of ["Đơn chờ", "Quá hạn", "Lịch sử đơn"]) {
    rows[label] = orders
      .filter((o) =>
        label === "Quá hạn"
          ? o.overdue
          : label === "Đơn chờ"
            ? !o.completed
            : true,
      )
      .map((o) => ({
        id: o.id,
        text:
          o.item +
          " · " +
          (o.completed
            ? "Hoàn tất"
            : "Hạn " + new Date(o.due_at).toLocaleDateString("vi-VN")),
      }));
  }
  rows["Bản nháp"] = drafts
    .filter((d) => Date.parse(d.updated_at) >= cutoff)
    .map((d) => ({ id: d.id, text: d.data.name || "Chưa đặt tên" }));
  return (
    <section aria-label="Tổng quan gian hàng" className="surface review-card">
      <h2>Việc cần làm</h2>
      <p>Đơn hàng giả lập theo ngày đặt. Bản nháp theo lần lưu cuối.</p>
      <label>
        Kỳ báo cáo
        <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={7}>7 ngày qua</option>
          <option value={30}>30 ngày qua</option>
        </select>
      </label>
      <div className="review-actions">
        {Object.keys(rows).map((k) => (
          <button
            key={k}
            className="cta outline"
            aria-pressed={active === k}
            onClick={() => select(k)}
          >
            {k} · {rows[k].length}
          </button>
        ))}
      </div>
      <h3 aria-live="polite">
        {active} · {days} ngày · {rows[active].length} kết quả
      </h3>
      <ul>
        {rows[active].map((r) => (
          <li key={r.id}>
            {active === "Bản nháp" ? (
              <button onClick={() => open(r.id)}>Mở {r.text}</button>
            ) : (
              r.id + " · " + r.text
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
export function ShopDetails({ data }: { data: ProfileData }) {
  return (
    <section className="surface review-card" data-shop-details="">
      {data.banner && (
        <img className="shop-profile-banner" src={data.banner} alt="" />
      )}
      {data.logo && (
        <img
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
        <div key={k}>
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
        Chỉ chọn các phương án mẫu của sàn. Để trống để dùng quy định chung.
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
