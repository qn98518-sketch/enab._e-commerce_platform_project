"use client";
import { useEffect, useState } from "react";
import { ShopDetails, type ProfileData } from "./ShopOperations";
import "./workspace.css";
type Article = {
  id: string;
  kind: string;
  category: string;
  title: string;
  body: string;
  updated_at: string;
  links: { title: string; href: string }[];
};
export function ManagedHelp() {
  const [rows, set] = useState<Article[]>([]),
    [error, fail] = useState(""),
    [query, search] = useState(""),
    [category, choose] = useState("");
  useEffect(() => {
    void fetch("/api/backend/workspace/help/articles", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(set)
      .catch(() => fail("Chưa tải được bài trợ giúp mới."));
  }, []);
  const shown = rows.filter(
    (r) =>
      (!category || r.category === category) &&
      [r.title, r.body, r.category]
        .join(" ")
        .toLocaleLowerCase("vi")
        .includes(query.trim().toLocaleLowerCase("vi")),
  );
  return (
    <section className="lam-workspace">
      <h2>Tra cứu hướng dẫn và hỗ trợ</h2>
      <div className="ws-toolbar">
        <label>
          Tìm câu hỏi hoặc hướng dẫn
          <input value={query} onChange={(e) => search(e.target.value)} />
        </label>
        <label>
          Chủ đề
          <select value={category} onChange={(e) => choose(e.target.value)}>
            <option value="">Tất cả chủ đề</option>
            {[...new Set(rows.map((r) => r.category))].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {!shown.length && (
        <p>
          {query || category
            ? "Không tìm thấy kết quả phù hợp. Thử từ khóa khác hoặc gửi hỗ trợ."
            : "Chưa có bài hướng dẫn mới được công bố. Bạn có thể xem nội dung trợ giúp bên dưới hoặc gửi yêu cầu."}
        </p>
      )}
      {shown.map((r) => (
        <details key={r.id} className="surface review-card">
          <summary>
            {r.title} · {r.kind === "guide" ? "Hướng dẫn" : "FAQ"}
          </summary>
          <p>Cập nhật {new Date(r.updated_at).toLocaleDateString("vi-VN")}</p>
          <div style={{ whiteSpace: "pre-wrap" }}>{r.body}</div>
          {r.links.length > 0 && (
            <div className="review-actions">
              {r.links.map((l) => (
                <a key={l.href} href={l.href}>
                  {l.title}
                </a>
              ))}
            </div>
          )}
        </details>
      ))}
      <div className="review-actions">
        <a className="cta" href="/support">
          Gửi yêu cầu hỗ trợ
        </a>
        <a className="cta outline" href="/support">
          Theo dõi yêu cầu của tôi
        </a>
      </div>
    </section>
  );
}
export function PublishedShopDetails({ id }: { id: string }) {
  const [row, set] = useState<ProfileData>();
  useEffect(() => {
    let active = true;
    void fetch(
      "/api/backend/workspace/shops/" + encodeURIComponent(id) + "/public",
      { cache: "no-store" },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((v) => {
        if (active) set(v ?? undefined);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id]);
  return row ? (
    <div className="lam-workspace">
      <ShopDetails data={row} />
    </div>
  ) : null;
}
