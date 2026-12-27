"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useState } from "react";
import { MessageCircle, Star } from "lucide-react";
import styles from "./public-buyer-reviews.module.css";
type Review = {
  skuId: string;
  stars: number;
  body: string;
  reply: string | null;
  updatedAt: string;
};
export default function PublicBuyerReviews({ skus }: { skus: string[] }) {
  const ui = useTranslation();
  const [items, setItems] = useState<Review[]>(),
    [error, setError] = useState(false),
    [attempt, retry] = useState(0),
    [filter, setFilter] = useState(0),
    [visible, show] = useState(5);
  const key = [...new Set(skus)].slice(0, 100).sort().join(",");
  useEffect(() => {
    const c = new AbortController();
    setItems(undefined);
    setError(false);
    setFilter(0);
    show(5);
    if (!key) {
      setItems([]);
      return () => c.abort();
    }
    fetch(
      "/api/backend/product-reviews?" + new URLSearchParams({ skus: key }),
      {
        cache: "no-store",
        signal: AbortSignal.any([c.signal, AbortSignal.timeout(15000)]),
      },
    )
      .then(async (r) => {
        if (!r.ok) throw Error();
        const rows = await r.json();
        if (!Array.isArray(rows)) throw Error();
        const allowed = new Set(key.split(","));
        return rows.filter(
          (r: Review) =>
            r &&
            allowed.has(r.skuId) &&
            Number.isInteger(r.stars) &&
            r.stars >= 1 &&
            r.stars <= 5 &&
            typeof r.body === "string" &&
            typeof r.updatedAt === "string" &&
            Number.isFinite(Date.parse(r.updatedAt)) &&
            (r.reply === null || typeof r.reply === "string"),
        );
      })
      .then((rows) => {
        if (!c.signal.aborted) {
          setItems(rows);
          setError(false);
        }
      })
      .catch(() => {
        if (!c.signal.aborted) setError(true);
      });
    return () => c.abort();
  }, [key, attempt]);
  const filtered = items?.filter((r) => !filter || r.stars === filter) ?? [],
    average = items?.length
      ? items.reduce((n, r) => n + r.stars, 0) / items.length
      : 0;
  return (
    <section
      className={"surface ds-review " + styles.section}
      aria-busy={!items && !error}
    >
      <h2>{ui("Đánh giá của người mua")}</h2>
      {error ? (
        <div className={styles.empty} role="alert">
          <MessageCircle size={30} />
          <div>
            <strong>{ui("Chưa thể tải đánh giá")}</strong>
            <p>{ui("Vui lòng thử tải lại để xem đánh giá đã được công khai.")}</p>
            <button className="cta outline" onClick={() => retry((n) => n + 1)}>
              {ui("Thử lại")}
            </button>
          </div>
        </div>
      ) : !items ? (
        <p role="status">{ui("Đang tải đánh giá…")}</p>
      ) : items.length ? (
        <>
          <div className={styles.summary}>
            <div className={styles.average}>
              <strong>
                {average.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}
                <small>/5</small>
              </strong>
              <span role="img" aria-label={average.toFixed(1) + " " + ui("trên 5 sao")}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    size={20}
                    fill={n <= Math.round(average) ? "currentColor" : "none"}
                    aria-hidden="true"
                  />
                ))}
              </span>
              <p>
                {items.length === 100
                  ? ui("Trong 100 đánh giá gần nhất")
                  : items.length + " " + ui("đánh giá công khai")}
              </p>
            </div>
            <div
              className={styles.filters}
              aria-label={ui("Lọc đánh giá theo số sao")}
            >
              {[0, 5, 4, 3, 2, 1].map((n) => (
                <button
                  key={n}
                  className="cta outline"
                  aria-pressed={filter === n}
                  onClick={() => {
                    setFilter(n);
                    show(5);
                  }}
                >
                  {n ? n + " sao" : ui("Tất cả")}{" "}
                  <span>
                    (
                    {n
                      ? items.filter((r) => r.stars === n).length
                      : items.length}
                    )
                  </span>
                </button>
              ))}
            </div>
          </div>
          <p className={styles.note}>
            {ui("Đánh giá từ người mua đã nhận hàng. Nội dung chỉ hiển thị khi được công khai.")}
          </p>
          {filtered.length ? (
            <div className={styles.list}>
              {filtered.slice(0, visible).map((r, i) => (
                <article key={r.skuId + ":" + r.updatedAt + ":" + i}>
                  <header>
                    <strong>{ui("Người mua đã nhận hàng")}</strong>
                    <time dateTime={r.updatedAt}>
                      {new Date(r.updatedAt).toLocaleDateString("vi-VN")}
                    </time>
                  </header>
                  <div
                    className={styles.stars}
                    role="img"
                    aria-label={r.stars + " " + ui("trên 5 sao")}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        size={16}
                        key={n}
                        fill={n <= r.stars ? "currentColor" : "none"}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <p className={styles.body}>
                    {r.body || ui("Người mua đã đánh giá bằng số sao.")}
                  </p>
                  {r.reply && (
                    <div className={styles.reply}>
                      <strong>{ui("Phản hồi từ gian hàng")}</strong>
                      <p>{r.reply}</p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className={styles.empty} role="status">
              <MessageCircle size={28} />
              <p>{ui("Chưa có đánh giá")} {filter} {ui("sao đã công khai.")}</p>
            </div>
          )}
          {filtered.length > visible && (
            <button className="cta outline" onClick={() => show((n) => n + 5)}>
              {ui("Xem thêm đánh giá (")}{filtered.length - visible})
            </button>
          )}
          {items.length === 100 && (
            <p className={styles.note}>
              {ui("Hiển thị tối đa 100 đánh giá gần nhất.")}
            </p>
          )}
        </>
      ) : (
        <div className={styles.empty}>
          <MessageCircle size={32} aria-hidden="true" />
          <div>
            <strong>{ui("Chưa có đánh giá đã công khai")}</strong>
            <p>
              {ui("Đánh giá từ người mua sẽ xuất hiện tại đây khi có dữ liệu công khai.")}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
