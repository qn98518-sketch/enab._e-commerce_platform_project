"use client";
import { useEffect, useState } from "react";
export default function PublicBuyerReviews({ skus }: { skus: string[] }) {
  const [items, setItems] = useState<
      {
        skuId: string;
        stars: number;
        body: string;
        reply: string | null;
        updatedAt: string;
      }[]
    >(),
    [error, setError] = useState(false),
    [n, retry] = useState(0);
  const key = [...new Set(skus)].slice(0, 100).sort().join(",");
  useEffect(() => {
    const c = new AbortController();
    setItems(undefined);
    setError(false);
    if (!key) {
      setItems([]);
      return;
    }
    fetch(
      "/api/backend/product-reviews?" + new URLSearchParams({ skus: key }),
      { cache: "no-store", signal: c.signal },
    )
      .then(async (r) => {
        if (!r.ok) throw Error();
        const a = await r.json();
        if (!Array.isArray(a)) throw Error();
        setItems(a);
        setError(false);
      })
      .catch(() => {
        if (!c.signal.aborted) setError(true);
      });
    return () => c.abort();
  }, [key, n]);
  return (
    <section className="surface ds-review">
      <h2>Đánh giá của người mua</h2>
      {error ? (
        <p role="alert">
          Chưa thể tải đánh giá.{" "}
          <button onClick={() => retry(n + 1)}>Thử lại</button>
        </p>
      ) : !items ? (
        <p role="status">Đang tải đánh giá…</p>
      ) : items.length ? (
        items.map((r, i) => (
          <article key={i}>
            <strong>Người mua đã nhận hàng · {r.stars}/5</strong>
            <small>
              {" "}
              · {new Date(r.updatedAt).toLocaleDateString("vi-VN")}
            </small>
            <p>{r.body}</p>
            {r.reply && <p>Gian hàng phản hồi: {r.reply}</p>}
          </article>
        ))
      ) : (
        <p>Chưa có đánh giá đã công khai.</p>
      )}
      {items?.length === 100 && <small>Hiển thị 100 đánh giá gần nhất.</small>}
    </section>
  );
}
