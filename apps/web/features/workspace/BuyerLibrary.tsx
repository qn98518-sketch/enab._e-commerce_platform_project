"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useState } from "react";
import type { Product } from "@/features/catalog/model";
import { workspaceRequest } from "./api";
import "./workspace.css";

type View = { sku_id: string; product_id: string; viewed_at: string };
const statuses = {
  available: "Còn dùng",
  used: "Đã dùng",
  expired: "Hết hạn",
  upcoming: "Sắp có",
  paused: "Tạm ngừng",
};
type Voucher = {
  id: string;
  saved: boolean;
  code: string;
  percent: number;
  minimum: string;
  cap: string;
  starts_at: string;
  ends_at: string;
  status: keyof typeof statuses;
  order_id?: string;
};
const date = (value: string) => new Date(value).toLocaleString("vi-VN");
const money = (value: string) => Number(value).toLocaleString("vi-VN") + " đ";

export function History({ products }: { products: Product[] }) {
  const [items, setItems] = useState<View[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void workspaceRequest<View[]>("/preferences/history")
      .then(setItems)
      .catch(() => setError("Không tải được lịch sử."));
  }, []);
  async function remove(id?: string) {
    setBusy(true);
    try {
      await workspaceRequest(
        "/preferences/history" + (id ? "/" + encodeURIComponent(id) : ""),
        { method: "DELETE" },
      );
      setItems((prev) =>
        id ? prev?.filter((row) => row.sku_id !== id) || [] : [],
      );
      setError("");
    } catch {
      setError("Không xóa được lịch sử. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="shell review-workspace lam-workspace">
      <h1>Lịch sử xem</h1>
      <p>Các sản phẩm đã xem gần đây, mới nhất ở trên.</p>
      {error && <p role="alert">{error}</p>}
      {items===null&&!error&&<p role="status">Đang tải lịch sử…</p>}
      {items?.length === 0 && <p role="status">Chưa có sản phẩm đã xem.</p>}
      {!!items?.length && (
        <button
          className="cta outline"
          disabled={busy}
          onClick={() => void remove()}
        >
          Xóa toàn bộ lịch sử
        </button>
      )}
      {items?.map((row) => {
        const product = products.find((p) => p.id === row.product_id);
        return (
          <article className="surface review-card" key={row.product_id}>
            <h2>
              {product ? (
                <a href={"/product/" + product.id}>{product.name}</a>
              ) : (
                "Sản phẩm không còn hiển thị"
              )}
            </h2>
            <time dateTime={row.viewed_at}>{date(row.viewed_at)}</time>
            <div>
              <button
                type="button"
                disabled={busy}
                className="cta outline"
                aria-label={
                  "Xóa khỏi lịch sử " + (product?.name || row.product_id)
                }
                onClick={() => void remove(row.sku_id)}
              >
                Xóa khỏi lịch sử
              </button>
            </div>
          </article>
        );
      })}
    </section>
  );
}

export function Wallet() {
  const ui = useTranslation();
  const [saving, setSaving] = useState("");
  async function saveVoucher(id: string) {
    setSaving(id);
    setError("");
    try {
      await workspaceRequest("/preferences/vouchers/" + id, { method: "POST" });
      setItems(rows => rows.map(row => row.id === id ? { ...row, saved: true } : row));
    } catch {
      setError("Chưa lưu được mã. Vui lòng thử lại.");
    } finally {
      setSaving("");
    }
  }
  const [items, setItems] = useState<Voucher[]>([]);
  const [loading,setLoading]=useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    void workspaceRequest<Voucher[]>("/preferences/vouchers")
      .then(setItems)
      .catch(() => setError("Không tải được ví ưu đãi.")).finally(()=>setLoading(false));
  }, []);
  return (
    <section className="shell review-workspace lam-workspace">
      <h1>Ví ưu đãi</h1>
      <p>
        Các mã công khai, đã lưu hoặc đã sử dụng của tài khoản này. Điều kiện và
        lượt sử dụng được kiểm tra lại khi đặt hàng.
      </p>
      {error && <p role="alert">{error}</p>}
      {loading&&<p role="status">Đang tải ví ưu đãi…</p>}
      {!loading&&!items.length&&!error&&<p>Chưa có ưu đãi phù hợp với tài khoản.</p>}
      {items.map((item) => (
        <article className="surface review-card" key={item.code}>
          <h2>
            {item.code} · {statuses[item.status]}
          </h2>
          <p>
            {ui("Giảm")} {item.percent}% tiền hàng, tối đa {money(item.cap)}. Tiền hàng
            tối thiểu {money(item.minimum)}.
          </p>
          <p>
            {ui("Từ")} {date(item.starts_at)} đến trước {date(item.ends_at)}.
          </p>
          {item.order_id && <p>Đã dùng cho đơn {item.order_id}</p>}
          {item.status === "available" && (
            <div>
              <button className="cta outline" disabled={item.saved || !!saving}
                onClick={() => void saveVoucher(item.id)}>
                {item.saved ? "Đã lưu mã" : saving === item.id ? ui("Đang lưu…") : ui("Lưu mã")}
              </button>
              <a
                className="cta"
                href={"/cart?code=" + encodeURIComponent(item.code)}
              >
                Dùng {item.code} trong giỏ
              </a>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}

export function Following() {
  const ui = useTranslation();
  const [rows, set] = useState<
      { id: string; name: string; status: string; followers: number }[]
    >([]),
    [busyId, setBusyId] = useState(""),
    [error, fail] = useState("");
  useEffect(() => {
    void workspaceRequest<typeof rows>("/preferences/follows")
      .then(set)
      .catch(() => fail("Chưa tải được gian hàng theo dõi."));
  }, []);
  return (
    <section className="lam-workspace">
      <h2>{ui("Gian hàng theo dõi")}</h2>
      {error && <p role="alert">{error}</p>}
      {!rows.length && !error && <p>Chưa theo dõi gian hàng nào.</p>}
      {rows.map((s) => (
        <article key={s.id} className="surface review-card">
          <a href={"/store?shopId=" + s.id}>{s.name}</a>
          <p>
            {s.status === "active" ? ui("Đang hoạt động") : "Tạm ngừng hiển thị"} ·{" "}
            {s.followers} người theo dõi
          </p>
          <button
            disabled={busyId === s.id}
            onClick={() => {
              if (busyId) return;
              setBusyId(s.id);
              void workspaceRequest("/preferences/follows/" + s.id, {
                method: "DELETE",
              })
                .then(() => {
                  set((v) => v.filter((x) => x.id !== s.id));
                  fail("");
                })
                .catch(() => fail("Chưa bỏ theo dõi được."))
                .finally(() => setBusyId(""));
            }}
          >
            Bỏ theo dõi
          </button>
        </article>
      ))}
    </section>
  );
}

export function UnavailableFavorites() {
  const [rows, set] = useState<{ sku_id: string; available: boolean }[]>([]),
    [busyId, setBusyId] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    void workspaceRequest<typeof rows>("/preferences/favorites")
      .then(set)
      .catch(() => {});
  }, []);
  return (
    <div className="lam-workspace">
      {error && <p role="alert">{error}</p>}
      {rows
        .filter((r) => !r.available)
        .map((r) => (
          <article className="surface review-card" key={r.sku_id}>
            <h3>Sản phẩm đã ngừng hiển thị</h3>
            <p>Sản phẩm này vẫn được lưu trong danh sách yêu thích của bạn.</p>
            <button
              disabled={busyId === r.sku_id}
              onClick={() => {
                if (busyId) return;
                setBusyId(r.sku_id);
                void workspaceRequest("/preferences/favorites/" + r.sku_id, {
                  method: "DELETE",
                })
                  .then(() => {
                    set((v) => v.filter((x) => x.sku_id !== r.sku_id));
                    setError("");
                  })
                  .catch(() => setError("Chưa bỏ lưu được sản phẩm."))
                  .finally(() => setBusyId(""));
              }}
            >
              Bỏ lưu
            </button>
          </article>
        ))}
    </div>
  );
}
