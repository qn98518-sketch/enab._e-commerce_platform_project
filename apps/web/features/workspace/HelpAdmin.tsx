"use client";

import { useEffect, useState, type FormEvent } from "react";
import { workspaceRequest } from "./api";
import "./workspace.css";

type HelpArticle = {
  id: string;
  kind: string;
  category: string;
  title: string;
  body: string;
  status: string;
  updated_at: string;
};
export default function HelpAdmin({ allowed }: { allowed: boolean }) {
  const [items, setItems] = useState<HelpArticle[]>([]),
    [kind, setKind] = useState("faq"),
    [category, setCategory] = useState(""),
    [title, setTitle] = useState(""),
    [body, setBody] = useState(""),
    [links, setLinks] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function load() {
    setItems(await workspaceRequest<HelpArticle[]>("/help/admin"));
  }
  useEffect(() => {
    if (allowed)
      void load().catch(() => setError("Không kết nối được dịch vụ."));
  }, [allowed]);
  async function create(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await workspaceRequest("/help/admin", {
        method: "POST",
        body: JSON.stringify({
          kind,
          category,
          title,
          body,
          links: links
            .split("\n")
            .filter((l) => l.trim())
            .map((l) => {
              const [title, ...href] = l.split("|");
              return { title: title.trim(), href: href.join("|").trim() };
            }),
        }),
      });
      setCategory("");
      setTitle("");
      setBody("");
      setLinks("");
      setError("");
      await load();
    } catch {
      setError("Chưa tạo được bài trợ giúp.");
    } finally {
      setBusy(false);
    }
  }
  async function publish(id: string) {
    if (busy) return;
    setBusy(true);
    try {
      await workspaceRequest(`/help/admin/${id}/publish`, { method: "POST" });
      setError("");
      await load();
    } catch {
      setError("Chưa đăng được bài trợ giúp.");
    } finally {
      setBusy(false);
    }
  }
  if (!allowed)
    return (
      <section className="shell review-workspace lam-workspace">
        <h1>Quản lý trợ giúp</h1>
        <p>Chỉ người duyệt được truy cập.</p>
      </section>
    );
  return (
    <section className="shell review-workspace lam-workspace">
      <h1>Quản lý trợ giúp </h1>
      <p>Bài nháp chỉ hiển thị cho người được phân quyền.</p>
      {error && <p role="alert">{error}</p>}
      <form className="surface review-card" onSubmit={create}>
        <h2>Tạo bài trợ giúp</h2>
        <label>
          Loại bài
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value)}
          >
            <option value="faq">Câu hỏi thường gặp</option>
            <option value="guide">Hướng dẫn</option>
          </select>
        </label>
        <label>
          Chủ đề
          <input
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            required
            maxLength={100}
          />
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
          Nội dung
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            required
            maxLength={10000}
          />
        </label>
        <label>Liên kết liên quan (mỗi dòng: tên | /đường-dẫn)<textarea value={links} maxLength={2000} onChange={e=>setLinks(e.target.value)}/></label>
        <button className="cta" disabled={busy}>
          Tạo bài nháp
        </button>
      </form>
      <h2>Bài trợ giúp</h2>
      {items.length === 0 && <p>Chưa có bài trợ giúp.</p>}
      {items.map((item) => (
        <article className="surface review-card" key={item.id}>
          <h3>{item.title}</h3>
          <p>
            {item.category} ·{" "}
            {item.status === "approved" || item.status === "published"
              ? "Đã đăng"
              : "Bản nháp"}{" "}
            · {new Date(item.updated_at).toLocaleDateString("vi-VN")}
          </p>
          <p className="policy-body">{item.body}</p>
          {item.status === "draft" && (
            <button
              className="cta"
              disabled={busy}
              onClick={() => void publish(item.id)}
            >
              Duyệt và đăng
            </button>
          )}
        </article>
      ))}
    </section>
  );
}
