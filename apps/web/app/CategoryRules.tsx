"use client";
import { useEffect, useState } from "react";
import { demoRequest } from "./demoApi";
import type { DemoRole } from "./demoSession";

export type CategoryRule = { name: string; attributes: { key: string; label: string; required: boolean }[]; origin_evidence_required: boolean; revision: number };
export default function CategoryRules({ role }: { role: DemoRole }) {
  const [rules,setRules] = useState<CategoryRule[]>([]), [selected,setSelected] = useState<CategoryRule | null>(null), [fields,setFields] = useState(""), [required,setRequired] = useState(false), [message,setMessage] = useState("");
  async function load() { setRules(await demoRequest<CategoryRule[]>("/categories")); }
  useEffect(() => { if (role === "reviewer") void load().catch(() => setMessage("Không tải được danh mục mẫu.")); }, [role]);
  async function save() {
    if (!selected) return;
    try { const attributes = JSON.parse(fields); await demoRequest(`/categories/${encodeURIComponent(selected.name)}`, { method: "PUT", body: JSON.stringify({ revision: selected.revision, attributes, originEvidenceRequired: required }) }); setSelected(null); setMessage("Đã lưu quy tắc mẫu. Các bài đã gửi giữ nguyên quy tắc tại thời điểm gửi."); await load(); }
    catch { setMessage("Không lưu được. Kiểm tra JSON, khóa thuộc tính và phiên bản quy tắc."); }
  }
  if (role !== "reviewer") return <section className="shell review-workspace"><h1>Quy tắc danh mục</h1><p>Chỉ người duyệt thử nghiệm được truy cập.</p></section>;
  return <section className="shell review-workspace"><h1>Quy tắc danh mục thử nghiệm</h1><p>Các thuộc tính và yêu cầu nguồn gốc dưới đây là ví dụ, đang chờ khách hàng xác nhận.</p>{message && <p role="status">{message}</p>}
    {rules.map((rule) => <article className="surface review-card" key={rule.name}><h2>{rule.name}</h2><p>{rule.origin_evidence_required ? "Cần tài liệu nguồn gốc mẫu" : "Không bắt buộc tài liệu nguồn gốc mẫu"}</p><button className="cta" onClick={() => { setSelected(rule); setFields(JSON.stringify(rule.attributes,null,2)); setRequired(rule.origin_evidence_required); }}>Chỉnh sửa quy tắc</button></article>)}
    {selected && <section className="surface review-card"><h2>Chỉnh sửa {selected.name}</h2><p>Danh sách JSON gồm key, label và required. Khóa dùng chữ thường, số và dấu gạch dưới.</p><label>Thuộc tính mẫu<textarea value={fields} onChange={(event) => setFields(event.target.value)} rows={8} /></label><label><input type="checkbox" checked={required} onChange={(event) => setRequired(event.target.checked)} /> Yêu cầu tài liệu nguồn gốc mẫu</label><button className="cta" onClick={() => void save()}>Lưu quy tắc</button></section>}
  </section>;
}
