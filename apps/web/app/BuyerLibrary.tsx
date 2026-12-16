"use client";
import { useEffect, useState } from "react";
import type { Product } from "./model";
import { demoRequest } from "./demoApi";

type View = { product_id: string; viewed_at: string };
const statuses = {
  available: "Còn dùng",
  used: "Đã dùng",
  expired: "Hết hạn",
  upcoming: "Sắp có",
};
type Voucher = {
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
    void demoRequest<View[]>("/preferences/history")
      .then(setItems)
      .catch(() => setError("Không tải được lịch sử."));
  }, []);
  async function remove(id?: string) {
    setBusy(true);
    try {
      await demoRequest(
        "/preferences/history" + (id ? "/" + encodeURIComponent(id) : ""),
        { method: "DELETE" },
      );
      setItems((prev) =>
        id ? prev?.filter((row) => row.product_id !== id) || [] : [],
      );
      setError("");
    } catch {
      setError("Không xóa được lịch sử. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="shell review-workspace">
      <h1>Lịch sử xem</h1>
      <p>Các sản phẩm đã xem trong 30 ngày gần đây, mới nhất ở trên.</p>
      {error && <p role="alert">{error}</p>}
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
                onClick={() => void remove(row.product_id)}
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
  const [items, setItems] = useState<Voucher[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    void demoRequest<Voucher[]>("/preferences/vouchers")
      .then(setItems)
      .catch(() => setError("Không tải được ví ưu đãi."));
  }, []);
  return (
    <section className="shell review-workspace">
      <h1>Ví ưu đãi</h1>
      <p>
        Mã thử nghiệm cho giỏ cá nhân. Mỗi mã dùng một lần cho mỗi tài khoản.
        Chỉ áp dụng một mã mỗi đơn, không giảm phí vận chuyển.
      </p>
      {error && <p role="alert">{error}</p>}
      {items.map((item) => (
        <article className="surface review-card" key={item.code}>
          <h2>
            {item.code} · {statuses[item.status]}
          </h2>
          <p>
            Giảm {item.percent}% tiền hàng, tối đa {money(item.cap)}. Tiền hàng
            tối thiểu {money(item.minimum)}.
          </p>
          <p>
            Từ {date(item.starts_at)} đến trước {date(item.ends_at)}.
          </p>
          {item.order_id && <p>Đã dùng cho đơn {item.order_id}</p>}
          {item.status === "available" && (
            <div>
              <a
                className="cta"
                href={"/cart?voucher=" + encodeURIComponent(item.code)}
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
