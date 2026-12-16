"use client";

import { useEffect, useState, type FormEvent } from "react";
import { demoRequest } from "./demoApi";
import type { DemoRole } from "./demoSession";

type HelpArticle = { id: string; kind: string; category: string; title: string; body: string; status: string; updated_at: string };
export default function HelpAdmin({ role }: { role: DemoRole }) {
  const [items, setItems] = useState<HelpArticle[]>([]), [kind, setKind] = useState("faq"), [category, setCategory] = useState(""), [title, setTitle] = useState(""), [body, setBody] = useState(""), [error, setError] = useState("");
  async function load() { setItems(await demoRequest<HelpArticle[]>("/help/admin")); }
  useEffect(() => { if (role === "reviewer") void load().catch(() => setError("Không kết nối được API thử nghiệm.")); }, [role]);
  async function create(event: FormEvent) {
    event.preventDefault();
    try { await demoRequest("/help/admin", { method: "POST", body: JSON.stringify({ kind, category, title, body }) }); setCategory(""); setTitle(""); setBody(""); setError(""); await load(); }
    catch { setError("Chưa tạo được bài trợ giúp."); }
  }
  async function publish(id: string) {
    try { await demoRequest(`/help/admin/${id}/publish`, { method: "POST" }); setError(""); await load(); }
    catch { setError("Chưa đăng được bài trợ giúp."); }
  }
  if (role !== "reviewer") return <section className="shell review-workspace"><h1>Quản lý trợ giúp</h1><p>Chỉ người duyệt thử nghiệm được truy cập.</p></section>;
  return <section className="shell review-workspace"><h1>Quản lý trợ giúp thử nghiệm</h1><p>Chỉ sử dụng nội dung mẫu. Bài nháp không hiển thị công khai.</p>{error && <p role="alert">{error}</p>}
    <form className="surface review-card" onSubmit={create}><h2>Tạo bài trợ giúp</h2><label>Loại bài<select value={kind} onChange={(event) => setKind(event.target.value)}><option value="faq">Câu hỏi thường gặp</option><option value="guide">Hướng dẫn</option></select></label><label>Chủ đề<input value={category} onChange={(event) => setCategory(event.target.value)} required maxLength={100} /></label><label>Tiêu đề<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={200} /></label><label>Nội dung<textarea value={body} onChange={(event) => setBody(event.target.value)} required maxLength={10000} /></label><button className="cta">Tạo bài nháp</button></form>
    <h2>Bài trợ giúp</h2>{items.length === 0 && <p>Chưa có bài trợ giúp.</p>}{items.map((item) => <article className="surface review-card" key={item.id}><h3>{item.title}</h3><p>{item.category} · {item.status === "published" ? "Đã đăng" : "Bản nháp"} · {new Date(item.updated_at).toLocaleDateString("vi-VN")}</p><p className="policy-body">{item.body}</p>{item.status === "draft" && <button className="cta" onClick={() => void publish(item.id)}>Duyệt và đăng</button>}</article>)}
  </section>;
}
