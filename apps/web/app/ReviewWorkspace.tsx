"use client";

import {Overview, ShopFields, stage, stages, useOperations} from "./ShopOperations";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { demoRequest, downloadDemoAttachment, readDemoBlob } from "./demoApi";
import type { DemoRole } from "./demoSession";
import { DemoPolicyGate, loadDemoPolicies, readDemoPolicyReceipt, type DisplayPolicy } from "./DemoPolicies";
import { readLocal, writeLocal } from "./demoStore";
import type { CategoryRule } from "./CategoryRules";

type RegistrationFields={representative?:string;registration?:string;scope?:string;expires?:string;priority?:boolean};
function SubjectFields({type,value,set}:{type:string;value:RegistrationFields;set:(value:RegistrationFields)=>void}){return type==="individual"?<p>Cá nhân cần tài liệu danh tính và quyền bán.</p>:<> {type==="organization"&&<><label>Mã tổ chức<input value={value.registration||""} onChange={e=>set({...value,registration:e.target.value})}/></label><label><input type="checkbox" checked={!!value.priority} onChange={e=>set({...value,priority:e.target.checked})}/>Đề nghị xét ưu tiên riêng</label></>}<label>Người đại diện<input value={value.representative||""} onChange={e=>set({...value,representative:e.target.value})}/></label><label>Phạm vi đại diện<select value={value.scope||""} onChange={e=>set({...value,scope:e.target.value})}><option value="">Chọn phạm vi</option><option value="sell">Được bán hàng</option><option value="view">Chỉ xem</option></select></label><label>Ủy quyền đến ngày<input type="date" value={value.expires||""} onChange={e=>set({...value,expires:e.target.value})}/></label></>}
type Application = { seller_id:string; id: string; seller_type: string; status: string; revision: number; priority_status?:string;priority_reason?:string; details: RegistrationFields & { name?: string; description?: string }; decision_reason?: string };
type Submission = { draft_id:string;draft_revision:number; id: string; status: string; snapshot: { origin?:string;name?: string; price?: number; category?: string; description?: string; image?: string; alt?: string; sku?: string; stock?: number; madeToOrderCapacity?: number; attributes?: Record<string,string>; originEvidenceIds?: string[]; categoryRule?: { revision: number; origin_evidence_required: boolean; attributes: { key: string; label: string; required: boolean }[] } }; decision_reason?: string };
type ProductData = { origin?:string; name: string; category: string; description: string; image: string; alt: string; sku: string; price: number; stock: number; madeToOrderCapacity: number; attributes?: Record<string,string>; originEvidenceIds?: string[] };
const draftSteps=['Thông tin sản phẩm','Ảnh sản phẩm','Giá và tồn kho','Rà soát'];
type ServerDraft = { editor_step:number; updated_at:string; id: string; revision: number; data: ProductData };
type Editor = ServerDraft & { step?:number; saved: string };
type Evidence = { purpose?:string;current?:boolean; id: string; filename: string };
function OriginReviewFiles({ submissionId }: { submissionId: string }) {
  const [files,setFiles] = useState<Evidence[]>([]), [error,setError] = useState("");
  useEffect(() => { void demoRequest<Evidence[]>(`/submissions/${submissionId}/origin-evidence`).then(setFiles).catch(() => setError("Không tải được danh sách tài liệu nguồn gốc.")); }, [submissionId]);
  return <div><h4>Tài liệu nguồn gốc riêng tư</h4>{files.map((file) => <button type="button" key={file.id} onClick={() => void downloadDemoAttachment(`/origin-evidence/${file.id}`,file.filename).catch(() => setError("Không tải được tài liệu nguồn gốc."))}>{file.filename}</button>)}{error && <p role="alert">{error}</p>}</div>;
}
type ShopData = { name: string; introduction: string; contact: string; shippingPolicy: string; returnPolicy: string; logo: string; banner: string };
type ShopProfile = { pending_revision:number|null; revision: number; draft: ShopData; published: ShopData; pending: ShopData | null; decision_reason: string | null };
type Payout = { bank_name: string; account_last_four: string; updated_at: string };
type SellerProduct = { draft_id: string; active: boolean; product: Pick<ProductData,"name"|"sku"|"price"> };
const statusLabel: Record<string, string> = { priority_approved:"Đã duyệt ưu tiên",priority_rejected:"Từ chối ưu tiên",draft: "Bản nháp", pending: "Chờ duyệt", needs_info: "Cần bổ sung", approved: "Đã duyệt", rejected: "Từ chối", appealed: "Đang khiếu nại", active: "Được phép bán", suspended: "Tạm ngừng", revoked: "Đã thu hồi" };

function ApplicationEditor({ application, onSaved }: { application: Application; onSaved: () => Promise<void> }) {
  const [fields,setFields]=useState<RegistrationFields>(application.details);
  const [name, setName] = useState(application.details.name || "");
  const [description, setDescription] = useState(application.details.description || "");
  const [sellerType, setSellerType] = useState(application.seller_type);
  const [error, setError] = useState("");
  useEffect(() => { setName(application.details.name || ""); setDescription(application.details.description || ""); setSellerType(application.seller_type); }, [application.id, application.revision]);
  async function save(event: FormEvent) {
    event.preventDefault();
    try { await demoRequest(`/seller-applications/${application.id}`, { method: "PATCH", body: JSON.stringify({ ...fields,sellerType, name, description, revision: application.revision }) }); setError(""); await onSaved(); }
    catch { setError("Chưa lưu được hồ sơ. Tải lại nếu hồ sơ đã thay đổi ở nơi khác."); }
  }
  return <form onSubmit={save} className="review-card"><h4>Chỉnh sửa hồ sơ</h4><label>Tên người bán<input value={name} onChange={(event) => setName(event.target.value)} required maxLength={200} /></label><label>Loại người bán<select value={sellerType} onChange={(event) => setSellerType(event.target.value)}><option value="individual">Cá nhân</option><option value="representative">Người đại diện</option><option value="organization">Tổ chức</option></select></label><SubjectFields type={sellerType} value={fields} set={setFields}/><label>Thông tin bổ sung<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} /></label>{error && <p role="alert">{error}</p>}<button className="cta">Lưu thay đổi hồ sơ</button></form>;
}

function ApplicationHistory({ id, revision }: { id: string; revision: number }) {
  const [events, setEvents] = useState<{ id: string; kind: string; created_at: string; details: { reason?: string; revision?:number; previousRevision?:number;details?:{name?:string} } }[]>([]);
  useEffect(() => { void demoRequest<typeof events>(`/seller-applications/${id}/events`).then(setEvents).catch(() => {}); }, [id, revision]);
  return <details><summary>Lịch sử hồ sơ</summary><ol>{events.map((event) => <li key={event.id}>{statusLabel[event.kind] || (event.kind === "submitted" ? "Đã gửi" : event.kind === "appealed" ? "Đã khiếu nại" : event.kind)} · <time dateTime={event.created_at}>{new Date(event.created_at).toLocaleString("vi-VN")}</time>{event.details.previousRevision && <> · Từ bản {event.details.previousRevision} {event.details.details?.name}</>}{event.details.reason ? ` · ${event.details.reason}` : ""}</li>)}</ol></details>;
}

function ReviewImage({ image, alt, mode = "review" }: { image: string; alt: string; mode?: "review" | "draft" }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!image.startsWith("image:")) { setUrl(image); return; }
    let cancelled = false, objectUrl = "";
    void readDemoBlob(`/product-images/${encodeURIComponent(image.slice(6))}/${mode}`).then((blob) => {
      objectUrl = URL.createObjectURL(blob);
      if (cancelled) URL.revokeObjectURL(objectUrl); else setUrl(objectUrl);
    }).catch(() => setUrl(""));
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [image, mode]);
  return url ? <img className="review-image" src={url} alt={alt} /> : <p>Ảnh đang chờ tải hoặc không còn khả dụng.</p>;
}

function ApplicationEvidence({ application, role }: { application: Application; role: DemoRole }) {
  const [files, setFiles] = useState<Evidence[]>([]);
  const [error, setError] = useState("");
  const [purpose,setPurpose]=useState("identity");
  async function load() { setFiles(await demoRequest<Evidence[]>(`/seller-applications/${application.id}/evidence`)); }
  useEffect(() => { void load().catch(() => setError("Không tải được danh sách tài liệu thử nghiệm.")); }, [application.id]);
  async function upload(file: File | undefined) {
    if (!file) return;
    if (file.size > 5_000_000) { setError("Tệp phải nhỏ hơn hoặc bằng 5 MB."); return; }
    try {
      const content = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
      await demoRequest(`/seller-applications/${application.id}/evidence`, { method: "POST", body: JSON.stringify({ revision:application.revision,purpose, filename: file.name, content }) });
      await load(); setError("");
    } catch { setError("Chưa lưu được tài liệu. Kiểm tra tệp và khóa mã hóa của API thử nghiệm."); }
  }
  return <div><h4>Tài liệu thử nghiệm</h4><p>Chỉ tải tệp giả lập; không sử dụng giấy tờ thật.</p>
    {role === "seller" && ["draft", "needs_info", "rejected"].includes(application.status) && <><p>Lưu thay đổi trước khi tải. Tệp gắn với thông tin đã lưu.</p><label>Loại bằng chứng<select value={purpose} onChange={e=>setPurpose(e.target.value)}><option value="identity">Danh tính và quyền bán</option><option value="authority">Giấy ủy quyền</option><option value="priority">Tài liệu ưu tiên</option></select></label><label>Thêm tệp ảnh hoặc PDF (tối đa 5 MB)<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ""; }} /></label></>}
    {files.map((file) => <div key={file.id}><span>{file.purpose==="priority"?"Ưu tiên":file.purpose==="authority"?"Ủy quyền":"Danh tính và quyền bán"}{file.current?"":" (thông tin cũ)"} </span><button type="button" onClick={() => void downloadDemoAttachment(`/seller-applications/${application.id}/evidence/${file.id}`, file.filename).catch(() => setError("Không tải được tài liệu."))}>{file.filename}</button></div>)}
    {error && <p role="alert">{error}</p>}
  </div>;
}

export default function ReviewWorkspace({ role, focus }: { role: DemoRole; focus?:string|null }) {
  const [applications, setApplications] = useState<Application[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const ops=useOperations(role==="seller");
  const [query,setQuery]=useState(""),[filter,setFilter]=useState("");
  const [drafts, setDrafts] = useState<ServerDraft[]>([]);
  const [categories, setCategories] = useState<CategoryRule[]>([]);
  const [originFiles, setOriginFiles] = useState<Evidence[]>([]);
  const [sellerProducts, setSellerProducts] = useState<SellerProduct[]>([]);
  const activeDraft=useRef("");
  const preview=useRef<HTMLDialogElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const currentStep=editor?.step??editor?.editor_step??1;
  const unsavedStep=editor && currentStep!==editor.editor_step;
  function activateStep(step:number){
    setEditor(prev=>prev && (prev.step??prev.editor_step)!==step?{...prev,step}:prev);
  }
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saveNonce, setSaveNonce] = useState(0);
  const saveNow = useRef(false);
  const [uploading, setUploading] = useState(false);
  const [conflict, setConflict] = useState<ServerDraft | null>(null);
  const [name, setName] = useState("");
  const [fields,setFields]=useState<RegistrationFields>({});
  const [sellerType, setSellerType] = useState("individual");
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("");
  const [shopStatus, setShopStatus] = useState("active");
  const [shopProfile, setShopProfile] = useState<ShopProfile | null>(null);
  const [shopForm, setShopForm] = useState<ShopData | null>(null);
  const [payout, setPayout] = useState<Payout | null>(null);
  const [bank, setBank] = useState(""), [accountNumber, setAccountNumber] = useState(""), [confirmation, setConfirmation] = useState("");
  const [pendingApplication, setPendingApplication] = useState<Application | null>(null);
  const [gatePolicies, setGatePolicies] = useState<DisplayPolicy[]>([]);

  async function load() {
    try {
      const [nextApplications, nextSubmissions] = await Promise.all([
        demoRequest<Application[]>("/seller-applications"), demoRequest<Submission[]>("/submissions"),
      ]);
      setApplications(nextApplications); setSubmissions(nextSubmissions); setNotice("");
      if (role === "seller") {
        const [nextDrafts, nextProducts] = await Promise.all([demoRequest<ServerDraft[]>("/drafts"), demoRequest<SellerProduct[]>("/seller/products")]);
        setDrafts(nextDrafts); setSellerProducts(nextProducts);
      }
      setShopStatus((await demoRequest<{ status: string }>("/shops/demo-seller/status")).status);
      const nextProfile = await demoRequest<ShopProfile>("/shops/profile");
      setShopProfile(nextProfile); setShopForm(nextProfile.draft);
      setCategories(await demoRequest<CategoryRule[]>("/categories"));
      if (role === "seller") setPayout(await demoRequest<Payout | null>("/payout-settings"));
    } catch { setNotice("Không kết nối được API thử nghiệm. Hãy chạy cơ sở dữ liệu và API trước."); }
  }
  useEffect(() => { if (role === "seller" || role === "reviewer") void load(); }, [role]);
  const focused=useRef("");
  useEffect(()=>{
    if(!focus?.startsWith("draft-") || focused.current===focus)return;
    const item=drafts.find(d=>d.id===focus.slice(6));
    if(item){focused.current=focus;openServerDraft(item)}
  },[focus,drafts]);
  useEffect(()=>{
    if(!focus || focused.current===focus)return;
    const el=document.getElementById("review-"+focus);
    if(el){focused.current=focus; el.focus(); el.scrollIntoView({block:"center"});}
  },[focus,applications,submissions,shopProfile,payout]);
  const editData = editor ? JSON.stringify(editor.data) : "";
  useEffect(() => { if (editor) void demoRequest<Evidence[]>(`/drafts/${editor.id}/origin-evidence`).then(setOriginFiles).catch(() => setOriginFiles([])); else setOriginFiles([]); }, [editor?.id]);
  useEffect(() => {
    if (editor) { try { writeLocal(`enab.server-draft.${editor.id}`, editor); } catch { /* The server save remains available. */ } }
  }, [editor]);
  useEffect(() => {
    if (!editor || saving || saveFailed || conflict || (!unsavedStep && editData === editor.saved)) return;
    const current = editor;
    const delay = saveNow.current ? 0 : 800;
    saveNow.current = false;
    const timer = window.setTimeout(async () => {
      setSaving(true);
      try {
        if(editData===current.saved){
          await demoRequest("/drafts/"+current.id+"/step",{method:"PATCH",body:JSON.stringify({step:currentStep,revision:current.revision})});
          setEditor(prev=>prev?.id===current.id?{...prev,editor_step:currentStep}:prev);
          setDrafts(items=>items.map(item=>item.id===current.id?{...item,editor_step:currentStep}:item));
          if(activeDraft.current===current.id)setNotice("");
          return;
        }
        const updated = await demoRequest<ServerDraft>(`/drafts/${encodeURIComponent(current.id)}`, { method: "PATCH", body: JSON.stringify({ revision: current.revision, step:currentStep, data: current.data }) });
        setDrafts(items=>items.map(d=>d.id===updated.id?updated:d));
        setEditor((previous) => previous?.id === current.id ? { ...previous, revision: updated.revision, editor_step:updated.editor_step, saved: editData } : previous);
        setNotice("Đã lưu bản nháp trên máy chủ thử nghiệm.");
      } catch (error) {
        if(activeDraft.current!==current.id)return;
        if (error instanceof Error && error.message.includes("draft changed")) {
          const latest = await demoRequest<ServerDraft[]>("/drafts").catch(() => []);
          if(activeDraft.current!==current.id)return;
          const remote=latest.find((item)=>item.id===current.id);
          if(!remote){setSaveFailed(true);setNotice("Không tải được bản mới để so sánh. Hãy thử lại.");return}
          setDrafts(latest);
          setConflict(remote);
          setNotice("Bản nháp đã thay đổi ở nơi khác. So sánh trước khi tiếp tục.");
        } else { setSaveFailed(true); setNotice("Chưa lưu được bản nháp. Thay đổi vẫn còn trên màn hình."); }
      } finally { setSaving(false); }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [editor, editData, saving, saveFailed, conflict, saveNonce]);
  async function action(path: string, body: unknown) {
    try { await demoRequest(path, { method: "POST", body: JSON.stringify(body) }); setNotice(""); setReason(""); await load(); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Không thể thực hiện. Vui lòng thử lại."); }
  }
  async function create(event: FormEvent) {
    event.preventDefault();
    try {
      await demoRequest("/seller-applications", { method: "POST", body: JSON.stringify({ ...fields,name, sellerType, description: "" }) });
      setName("");setFields({}); await load();
    } catch { setNotice("Không thể tạo hồ sơ. Vui lòng thử lại."); }
  }
  async function submitApplication(item: Application) {
    try {
      const policies = await loadDemoPolicies();
      if (readDemoPolicyReceipt(policies)) await action(`/seller-applications/${item.id}/submit`, { revision: item.revision });
      else { setGatePolicies(policies); setPendingApplication(item); }
    } catch { setNotice("Không thể kiểm tra phiên bản chính sách. Vui lòng thử lại."); }
  }
  async function saveShop(event: FormEvent) {
    event.preventDefault();
    if (!shopProfile || !shopForm) return;
    try {
      const saved = await demoRequest<ShopProfile>("/shops/profile", { method: "PATCH", body: JSON.stringify({ revision: shopProfile.revision, data: shopForm }) });
      setShopProfile(saved); setShopForm(saved.draft); setNotice("Đã lưu bản nháp gian hàng. Hãy gửi duyệt để thay đổi hiển thị công khai.");
    } catch (error) { setNotice(error instanceof Error && error.message.includes("phù hợp")?error.message:"Chưa lưu được hồ sơ gian hàng. Kiểm tra nội dung hoặc tải lại nếu đã có thay đổi ở nơi khác."); }
  }
  async function savePayout(event: FormEvent) {
    event.preventDefault();
    try {
      const {token}=await demoRequest<{token:string}>("/payout-settings/reauth",{method:"POST",body:JSON.stringify({confirmation})});
      const saved = await demoRequest<Payout>("/payout-settings", { method: "POST", body: JSON.stringify({ bankName: bank, accountNumber, token }) });
      setPayout(saved); setBank(""); setAccountNumber(""); setConfirmation(""); setNotice("Đã lưu thông tin nhận tiền thử nghiệm.");
    } catch { setNotice("Chưa lưu được thông tin. Dùng số mẫu TEST- theo sau là 4–20 chữ số và kiểm tra khóa API."); }
  }
  function openServerDraft(item: ServerDraft) {
    activeDraft.current=item.id;
    setNotice("");

    const local = readLocal<Editor | null>(`enab.server-draft.${item.id}`, null);
    setSaveFailed(false);
    const dirty=local && local.id===item.id && (JSON.stringify(local.data)!==local.saved || (local.step && local.step!==local.editor_step));
    requestAnimationFrame(()=>document.getElementById("draft-step-"+(dirty&&local?local.step??local.editor_step??1:item.editor_step))?.focus());
    if (dirty && local) {
      setEditor(local);
      setConflict(local.revision === item.revision ? null : item);
    } else { setConflict(null); setEditor({ ...item, saved: JSON.stringify(item.data) }); }
  }
  async function createServerDraft() {
    try {
      const data: ProductData = { name: "", category: "", description: "", image: "", alt: "", sku: "", price: 0, stock: 0, madeToOrderCapacity: 0 };
      const created = await demoRequest<ServerDraft>("/drafts", { method: "POST", body: JSON.stringify(data) });
      setDrafts((previous) => [created, ...previous]); openServerDraft(created); setNotice("Đã tạo bản nháp trên máy chủ thử nghiệm.");
    } catch { setNotice("Chưa tạo được bản nháp. Kiểm tra API và thử lại."); }
  }
  async function uploadDraftImage(file: File | undefined) {
    if (!file || !editor) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2_000_000) { setNotice("Chọn ảnh JPG, PNG hoặc WebP tối đa 2 MB."); return; }
    setUploading(true);
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas unavailable");
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
      const uploaded = await demoRequest<{ image: string }>("/product-images", { method: "POST", body: JSON.stringify({ image: canvas.toDataURL("image/jpeg", 0.82) }) });
      setEditor((previous) => previous?.id === editor.id ? { ...previous, data: { ...previous.data, image: uploaded.image } } : previous);
      setNotice("Đã tải ảnh lên bản nháp riêng tư.");
    } catch { setNotice("Chưa tải được ảnh. Vui lòng thử lại."); }
    finally { setUploading(false); }
  }
  async function uploadOrigin(file: File | undefined) {
    if (!file || !editor) return;
    if ((editor.data.originEvidenceIds || []).length >= 10) { setNotice("Mỗi bản nháp đính kèm tối đa 10 tài liệu nguồn gốc."); return; }
    if (file.size > 5_000_000) { setNotice("Tài liệu nguồn gốc tối đa 5 MB."); return; }
    setUploading(true);
    try {
      const content = await new Promise<string>((resolve,reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
      const item = await demoRequest<Evidence>(`/drafts/${editor.id}/origin-evidence`, { method: "POST", body: JSON.stringify({ filename: file.name, content }) });
      setOriginFiles((previous) => [...previous,item]);
      setEditor((previous) => previous?.id === editor.id ? { ...previous, data: { ...previous.data, originEvidenceIds: [...(previous.data.originEvidenceIds || []),item.id] } } : previous);
      setNotice("Đã thêm tài liệu nguồn gốc thử nghiệm.");
    } catch { setNotice("Chưa tải được tài liệu. Kiểm tra loại tệp và khóa mã hóa thử nghiệm."); }
    finally { setUploading(false); }
  }
  function goStep(step:number){
    if(!editor)return;
    const d=editor.data;
    const error=!d.name.trim()||!d.category.trim()||!d.description.trim()?"Nhập tên, danh mục và mô tả sản phẩm.":step>=3&&(!d.image||!d.alt.trim())?"Thêm ảnh chính và mô tả ảnh.":step>=4&&(!d.sku.trim()||d.price<1000||![d.stock,d.madeToOrderCapacity,d.price].every(n=>Number.isInteger(n)&&n>=0))?"Kiểm tra SKU, giá nguyên từ 1.000 đ, tồn và công suất nguyên không âm.":"";
    if(error){setNotice(error);return false}
    setNotice("");document.getElementById("draft-step-"+step)?.focus();return true;
  }
  async function submitEditor() {
    if(!goStep(4))return;
    if (!editor) return;
    const rule = categories.find((item) => item.name === editor.data.category);
    if (!rule) { setNotice("Chọn danh mục mẫu trước khi gửi duyệt."); return; }
    const missing = rule.attributes.find((field) => field.required && !editor.data.attributes?.[field.key]?.trim());
    if (missing) { setNotice(`Vui lòng nhập ${missing.label}.`); return; }
    if (rule.origin_evidence_required && !editor.data.originEvidenceIds?.length) { setNotice("Vui lòng đính kèm tài liệu nguồn gốc mẫu."); return; }
    preview.current?.showModal();
  }
  async function setAvailability(id: string, active: boolean) {
    try { await demoRequest(`/products/${id}/availability`, { method: "PATCH", body: JSON.stringify({ active }) }); await load(); setNotice(active ? "Đã mở bán sản phẩm." : "Đã ngừng bán sản phẩm; lịch sử đơn hàng được giữ lại."); }
    catch { setNotice("Chưa thay đổi được trạng thái bán. Kiểm tra quyền bán của gian hàng."); }
  }
  if (role !== "seller" && role !== "reviewer") return <section className="shell surface blank"><h1>Khu vực thử nghiệm</h1><p>Đăng nhập bằng vai trò người bán hoặc người duyệt để tiếp tục.</p></section>;
  return (
    <section className="shell review-workspace">
      <h1>{role === "reviewer" ? "Duyệt hồ sơ và sản phẩm thử nghiệm" : "Hồ sơ và sản phẩm đã gửi"}</h1>
      <p>Chỉ sử dụng dữ liệu giả lập. Hồ sơ và quyết định được lưu qua API thử nghiệm.</p>
      {notice && <p role="alert">{notice}</p>}
      {role==="seller"&&<Overview ops={ops} drafts={drafts.filter(d=>stage(d,submissions,sellerProducts)==="draft")} open={id=>openServerDraft(drafts.find(d=>d.id===id)!)}/>}
      {pendingApplication && <DemoPolicyGate policies={gatePolicies} onCancel={() => setPendingApplication(null)} onAccept={() => {
        const application = pendingApplication;
        setPendingApplication(null);
        void submitApplication(application);
      }} />}
      {role==="reviewer" && <a href="/label-sample">Duyệt nhãn mô phỏng riêng</a>}
      {role === "seller" && (
        <><section className="surface review-card"><h2>Trước khi đăng ký bán</h2><p>Đăng nhập, dùng thông tin mẫu và đồng ý với các chính sách. Sau khi được duyệt và kích hoạt, bạn có thể quản lý gian hàng, đăng sản phẩm và nhận tin nhắn.</p><ul><li>Cá nhân cung cấp danh tính và quyền bán.</li><li>Người đại diện bổ sung giấy ủy quyền bán còn hạn, ghi đúng người và chủ thể.</li><li>Tổ chức khai thêm mã tổ chức. Nếu đề nghị ưu tiên, nộp tài liệu riêng để xét độc lập.</li></ul><a href="/support">Hỗ trợ đăng ký bán</a><a href="/label-sample">Mô phỏng đồng thuận nhãn riêng</a></section><form className="surface review-card" onSubmit={create}>
          <h2>Tạo hồ sơ người bán thử nghiệm</h2>
          <p>Chưa thu thập giấy tờ thật; quy định và thời gian lưu trữ đang chờ khách hàng xác nhận.</p>
          <label>Tên người bán <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={200} /></label>
          <label>Loại người bán <select value={sellerType} onChange={(event) => setSellerType(event.target.value)}><option value="individual">Cá nhân</option><option value="representative">Người đại diện</option><option value="organization">Tổ chức</option></select></label>
          <SubjectFields type={sellerType} value={fields} set={setFields}/>
          <button className="cta" type="submit">Tạo bản nháp hồ sơ</button>
        </form></>
      )}
      {role === "reviewer" && <label className="review-reason">Lý do khi yêu cầu bổ sung hoặc từ chối <textarea value={reason} onChange={(event) => setReason(event.target.value)} /></label>}
      {role === "reviewer" && <section className="surface review-card"><h2>Quyền bán của Nhà Mây thử nghiệm</h2><p>Trạng thái: {statusLabel[shopStatus] || shopStatus}</p><p>Dùng lý do ở trên khi thay đổi quyền bán.</p><div className="review-actions">{([['active', 'Cho phép bán'], ['suspended', 'Tạm ngừng bán'], ['revoked', 'Thu hồi quyền bán']] as const).map(([status, label]) => <button className="cta" key={status} disabled={!reason.trim() || shopStatus === status} onClick={() => action('/shops/demo-seller/status', { status, reason })}>{label}</button>)}</div></section>}
      {role === "seller" && shopProfile && shopForm && <form className="surface review-card" onSubmit={saveShop} id="review-shop" tabIndex={-1}><h2>Hồ sơ gian hàng</h2><p>Quyền bán · {statusLabel[shopStatus] || shopStatus}</p>
        <p>Bản xem trước riêng tư. Nội dung mới chỉ công khai sau khi được duyệt và phải phù hợp chính sách nền tảng.</p>
        {shopProfile.decision_reason && <p>Lý do từ người duyệt: {shopProfile.decision_reason}</p>}
        <ShopFields data={shopForm} limits={ops?.limits} update={patch=>setShopForm(prev=>prev&&({...prev,...patch}))}/>
        <div className="review-actions"><button className="cta" type="submit">Lưu hồ sơ gian hàng</button><button className="cta" type="button" disabled={Boolean(shopProfile.pending) || JSON.stringify(shopForm) !== JSON.stringify(shopProfile.draft)} onClick={() => action('/shops/profile/submit', { revision: shopProfile.revision })}>{shopProfile.pending ? "Đang chờ duyệt" : "Gửi hồ sơ gian hàng để duyệt"}</button></div>
      </form>}
      {role === "reviewer" && shopProfile?.pending && <section className="surface review-card"><h2>Hồ sơ gian hàng đang chờ duyệt</h2><h3>{shopProfile.pending.name}</h3><p>{shopProfile.pending.introduction}</p><p>Liên hệ: {shopProfile.pending.contact}</p><p>Vận chuyển: {shopProfile.pending.shippingPolicy}</p><p>Đổi trả: {shopProfile.pending.returnPolicy}</p>{shopProfile.pending.banner && <img className="shop-profile-banner" src={shopProfile.pending.banner} alt="" />}{shopProfile.pending.logo && <img className="shop-profile-logo" src={shopProfile.pending.logo} alt={`Logo ${shopProfile.pending.name}`} />}<div className="review-actions"><button className="cta" onClick={() => action('/shops/demo-seller/profile/decision', { revision:shopProfile.pending_revision,action: 'approved' })}>Duyệt hồ sơ gian hàng</button><button className="cta" disabled={!reason.trim()} onClick={() => action('/shops/demo-seller/profile/decision', { revision:shopProfile.pending_revision,action: 'rejected', reason })}>Từ chối hồ sơ gian hàng</button></div></section>}
      {role === "seller" && <form className="surface review-card" id="review-payout" tabIndex={-1} onSubmit={savePayout}><h2>Thông tin nhận tiền thử nghiệm</h2><p>Chỉ dùng dữ liệu giả bắt đầu bằng TEST-. Không có giao dịch hay xác thực tài khoản thật.</p>
        {payout && <p>Đã lưu: {payout.bank_name} · •••• {payout.account_last_four}</p>}
        <label>Tên ngân hàng mẫu<input value={bank} onChange={(event) => setBank(event.target.value)} required maxLength={100} /></label>
        <label>Số tài khoản mẫu<input value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} required placeholder="TEST-12345678" pattern="TEST-[0-9]{4,20}" /></label>
        <label>Nhập XACNHAN để xác nhận thao tác thử nghiệm<input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required pattern="XACNHAN" /></label>
        <button className="cta" type="submit">Lưu thông tin nhận tiền mẫu</button>
      </form>}
      <h2>Hồ sơ người bán</h2>
      {applications.length === 0 && <p>Chưa có hồ sơ.</p>}
      {applications.map((item) => <article id={"review-application-"+item.id} tabIndex={-1} className="surface review-card" key={item.id}>
        <h3>{item.details.name || "Hồ sơ thử nghiệm"}</h3><p>Trạng thái: {statusLabel[item.status] || item.status}</p>
        <p>Mã hồ sơ {item.id} · Bản {item.revision} · Người nộp thử nghiệm {item.seller_id}</p>
        <p>{item.seller_type==="organization"?"Tổ chức "+(item.details.registration||""):item.seller_type==="individual"?"Cá nhân":"Người đại diện"} {item.details.representative} {item.details.scope==="sell"?"· Được bán hàng":" "} {item.details.expires}</p>
        {item.priority_status && <div><p>Xét ưu tiên riêng · {statusLabel[item.priority_status]} {item.priority_reason}</p>{role==="reviewer"&& item.priority_status==="pending" && ["pending","approved","appealed"].includes(item.status)&& <div className="review-actions">{["approved","rejected"].map(a=><button key={a} className="cta" disabled={!reason.trim()} onClick={()=>action("/seller-applications/"+item.id+"/priority",{revision:item.revision,action:a,reason})}>{a==="approved"?"Chấp thuận ưu tiên":"Từ chối ưu tiên"}</button>)}</div>}</div>}
        {item.details.description && <p>{item.details.description}</p>}
        {item.decision_reason && <p>Lý do: {item.decision_reason}</p>}
        <ApplicationHistory key={item.priority_status} id={item.id} revision={item.revision} />
        <ApplicationEvidence key={item.revision} application={item} role={role} />
        {role === "seller" && ["draft", "needs_info", "rejected"].includes(item.status) && <ApplicationEditor application={item} onSaved={load} />}
        {role === "seller" && ["draft", "needs_info", "rejected"].includes(item.status) && <button className="cta" onClick={() => void submitApplication(item)}>Gửi hồ sơ để duyệt</button>}
        {role === "seller" && item.status === "rejected" && <><label>Lý do khiếu nại <textarea value={reason} onChange={(event) => setReason(event.target.value)} /></label><button className="cta" disabled={!reason.trim()} onClick={() => action(`/seller-applications/${item.id}/appeal`, { revision:item.revision,reason })}>Gửi khiếu nại</button></>}
        {role === "reviewer" && ["pending", "appealed"].includes(item.status) && <div className="review-actions"><button className="cta" onClick={() => action(`/seller-applications/${item.id}/decision`, { revision:item.revision, action: "approved" })}>Duyệt</button><button className="cta" disabled={!reason.trim()} onClick={() => action(`/seller-applications/${item.id}/decision`, { revision:item.revision, action: "needs_info", reason })}>Yêu cầu bổ sung</button><button className="cta" disabled={!reason.trim()} onClick={() => action(`/seller-applications/${item.id}/decision`, { revision:item.revision, action: "rejected", reason })}>Từ chối</button></div>}
      </article>)}
      <h2>Sản phẩm đã gửi</h2>
      {submissions.length === 0 && <p>Chưa có sản phẩm gửi duyệt.</p>}
      {submissions.map((item) => <article id={"review-submission-"+item.id} tabIndex={-1} className="surface review-card" key={item.id}>
        <h3>{item.snapshot.name || "Sản phẩm"}</h3><p>Trạng thái: {statusLabel[item.status] || item.status}</p>
        <p>Danh mục: {item.snapshot.category} · SKU: {item.snapshot.sku} · Giá: {item.snapshot.price?.toLocaleString("vi-VN")} ₫ · Tồn kho: {item.snapshot.stock}</p>
        <p>{item.snapshot.description}</p>
        {item.snapshot.origin&&<p>Nguồn gốc · {item.snapshot.origin}</p>}
        {item.snapshot.categoryRule && <p>Quy tắc danh mục mẫu phiên bản {item.snapshot.categoryRule.revision} · {item.snapshot.categoryRule.origin_evidence_required ? "Cần tài liệu nguồn gốc" : "Không bắt buộc tài liệu nguồn gốc"}</p>}
        {item.snapshot.attributes && Object.entries(item.snapshot.attributes).map(([key,value]) => <p key={key}>{item.snapshot.categoryRule?.attributes.find((field) => field.key === key)?.label || key}: {value}</p>)}
        {role === "reviewer" && Boolean(item.snapshot.originEvidenceIds?.length) && <OriginReviewFiles submissionId={item.id} />}
        {role === "reviewer" && item.status === "pending" && item.snapshot.image && <ReviewImage image={item.snapshot.image} alt={item.snapshot.alt || "Ảnh sản phẩm chờ duyệt"} />}
        {item.decision_reason && <p>Lý do: {item.decision_reason}</p>}
        {role === "reviewer" && item.status === "pending" && <div className="review-actions"><button className="cta" onClick={() => action(`/submissions/${item.id}/decision`, { action: "approved" })}>Duyệt sản phẩm</button><button className="cta" disabled={!reason.trim()} onClick={() => action(`/submissions/${item.id}/decision`, { action: "rejected", reason })}>Từ chối sản phẩm</button><button className="cta" disabled={!reason.trim()} onClick={()=>action("/submissions/"+item.id+"/decision",{action:"needs_info",reason})}>Yêu cầu sửa sản phẩm</button></div>}
      </article>)}
      {role === "seller" && <><h2 id="review-drafts" tabIndex={-1}>Bản nháp đã lưu trên máy chủ</h2>
        <button className="cta" onClick={() => void createServerDraft()}>Tạo bản nháp sản phẩm trên máy chủ</button>
        {drafts.length === 0 && <p>Chưa có bản nháp trên máy chủ.</p>}
        <label>Tìm theo tên hoặc SKU<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <label>Trạng thái sản phẩm<select aria-label="Trạng thái sản phẩm" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Tất cả</option>{Object.entries(stages).map(([key,text])=><option key={key} value={key}>{text}</option>)}</select></label>
        <div data-inventory="">{drafts.map(item=>{
          const published=sellerProducts.find(p=>p.draft_id===item.id);
          const state=stage(item,submissions,sellerProducts);
          const matches=(data:Pick<ProductData,"name"|"sku">)=>[data.name,data.sku].some(v=>v.toLowerCase().includes(query.trim().toLowerCase()));
          const inEditor=(!filter||filter===state)&&matches(item.data);
          const liveState=published?.active?"live":"off";
          const inStore=published&&(!filter||filter===liveState)&&matches(published.product);
          if(!inEditor&&!inStore)return null;
          const row=inStore&&!inEditor?published.product:item.data;
          return <article className="surface review-card" key={item.id}>
            <h3>{row.name||"Bản nháp"}</h3><p>{row.sku} · {stages[inEditor?state:liveState]}</p>
            {published&&inEditor&&state!==liveState&&<p>{stages[liveState]} · {published.product.name} · {published.product.sku} · {published.product.price.toLocaleString("vi-VN")} ₫</p>}
            <div className="review-actions"><button className="cta" onClick={() => openServerDraft(item)}>Chỉnh sửa bản nháp</button>{published && <button className="cta" onClick={() => void setAvailability(item.id, !published.active)}>{published.active ? "Ngừng bán" : "Mở bán lại"}</button>}</div></article>; })}
        </div>
        {editor && <section id="edit-product" tabIndex={-1} className="surface review-card"><h3>Chỉnh sửa {editor.data.name}</h3>
          <p>Bước {currentStep} · {draftSteps[currentStep-1]}</p>
          <p role="status">{saving ? "Đang lưu…" : saveFailed || conflict ? "Chưa lưu" : !unsavedStep && editData === editor.saved ? "Đã lưu trên máy chủ thử nghiệm" : "Có thay đổi chưa lưu"}</p>
          {saveFailed && <button type="button" onClick={() => {saveNow.current=true;setSaveFailed(false)}}>Thử lưu lại</button>}
          {conflict && <div role="alert"><p>Bản lưu trên máy chủ khác với thay đổi của bạn. Đối chiếu hai bản trước khi chọn nội dung cần giữ.</p><h4>Thay đổi của bạn</h4><pre>{JSON.stringify(editor.data, null, 2)}</pre><h4>Bản trên máy chủ</h4><pre>{JSON.stringify(conflict.data, null, 2)}</pre><button onClick={() => { setEditor({ ...conflict, saved: JSON.stringify(conflict.data) }); setConflict(null);setNotice(""); }}>Dùng bản trên máy chủ</button><button onClick={()=>{setEditor({...editor,revision:conflict.revision,editor_step:conflict.editor_step,saved:JSON.stringify(conflict.data)});setConflict(null);setSaveFailed(editData!==JSON.stringify(conflict.data)||currentStep!==conflict.editor_step);setNotice("Bấm Lưu bản nháp để xác nhận thay đổi.")}}>Giữ bản của tôi để lưu lại</button></div>}

          <fieldset className="review-card" id="draft-step-1" onFocus={()=>activateStep(1)} tabIndex={-1} style={{minWidth:0}}><legend>1. Thông tin sản phẩm</legend>
          {([['name', 'Tên sản phẩm'], ['description', 'Mô tả']] as const).map(([field, label]) => <label key={field}>{label}<input value={editor.data[field]} onChange={(event) => setEditor({ ...editor, data: { ...editor.data, [field]: event.target.value } })} /></label>)}
<label>Nguồn gốc sản phẩm<input value={editor.data.origin||""} onChange={e=>setEditor({...editor,data:{...editor.data,origin:e.target.value}})}/></label>
          <label>Danh mục<select aria-label="Danh mục" value={editor.data.category} onChange={(event) => setEditor({ ...editor, data: { ...editor.data, category: event.target.value, attributes: {} } })}><option value="">Chọn danh mục mẫu</option>{categories.map((rule) => <option key={rule.name} value={rule.name}>{rule.name}</option>)}</select></label>
          {categories.find((rule) => rule.name === editor.data.category)?.attributes.map((field) => <label key={field.key}>{field.label}{field.required ? " *" : ""}<input value={editor.data.attributes?.[field.key] || ""} onChange={(event) => setEditor({ ...editor, data: { ...editor.data, attributes: { ...(editor.data.attributes || {}), [field.key]: event.target.value } } })} /></label>)}
          {Object.entries(editor.data.attributes || {}).filter(([key]) => !categories.find((rule) => rule.name === editor.data.category)?.attributes.some((field) => field.key === key)).map(([key,value]) => <p key={key}>Thuộc tính cũ {key}: {value} <button type="button" onClick={() => { const attributes = { ...(editor.data.attributes || {}) }; delete attributes[key]; setEditor({ ...editor, data: { ...editor.data, attributes } }); }}>Xóa thuộc tính cũ</button></p>)}
          {categories.find((rule) => rule.name === editor.data.category)?.origin_evidence_required && <p>Cần tài liệu nguồn gốc theo quy tắc mẫu để gửi duyệt.</p>}
          <label>Tài liệu nguồn gốc giả lập (ảnh hoặc PDF, tối đa 5 MB)<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={uploading} onChange={(event) => { void uploadOrigin(event.target.files?.[0]); event.target.value = ""; }} /></label>
          {originFiles.map((file) => <label key={file.id}><input type="checkbox" checked={(editor.data.originEvidenceIds || []).includes(file.id)} onChange={(event) => setEditor({ ...editor, data: { ...editor.data, originEvidenceIds: event.target.checked ? [...(editor.data.originEvidenceIds || []), file.id] : (editor.data.originEvidenceIds || []).filter((id) => id !== file.id) } })} /> Đính kèm {file.filename}</label>)}
<button type="button" className="cta outline" onClick={()=>goStep(2)}>Tiếp theo · Ảnh sản phẩm</button></fieldset><fieldset style={{minWidth:0}} className="review-card" id="draft-step-2" onFocus={()=>activateStep(2)} tabIndex={-1}><legend>2. Ảnh sản phẩm</legend>
          <label>Ảnh chính (JPG, PNG hoặc WebP, tối đa 2 MB)<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={(event) => { void uploadDraftImage(event.target.files?.[0]); event.target.value = ""; }} /></label>
<label>Mô tả ảnh<input value={editor.data.alt||""} onChange={e=>setEditor({...editor,data:{...editor.data,alt:e.target.value}})}/></label>
          {editor.data.image && <ReviewImage image={editor.data.image} alt={editor.data.alt || "Ảnh bản nháp"} mode="draft" />}<p>Ảnh sản phẩm được lưu riêng tư trong bản nháp.</p>
<button type="button" className="cta outline" onClick={()=>goStep(3)}>Tiếp theo · Giá và tồn kho</button></fieldset><fieldset style={{minWidth:0}} className="review-card" id="draft-step-3" onFocus={()=>activateStep(3)} tabIndex={-1}><legend>3. Giá và tồn kho</legend><label>SKU<input value={editor.data.sku||""} onChange={e=>setEditor({...editor,data:{...editor.data,sku:e.target.value}})}/></label>
          {([['price', 'Giá bán'], ['stock', 'Tồn kho'], ['madeToOrderCapacity', 'Khả năng làm theo đơn']] as const).map(([field, label]) => <label key={field}>{label}<input type="number" min={field==="price"?1000:0} step={1} value={editor.data[field]} onChange={(event) => setEditor({ ...editor, data: { ...editor.data, [field]: Number(event.target.value) } })} /></label>)}
<button type="button" className="cta outline" onClick={()=>goStep(4)}>Tiếp theo · Rà soát</button></fieldset><fieldset style={{minWidth:0}} className="review-card" id="draft-step-4" onFocus={()=>activateStep(4)} tabIndex={-1}><legend>4. Rà soát</legend>
          {Object.entries(editor.data.attributes||{}).map(([key,value])=><p key={key}>{categories.find(c=>c.name===editor.data.category)?.attributes.find(a=>a.key===key)?.label||key} · {value}</p>)}
          <p>Chứng từ riêng tư · {editor.data.originEvidenceIds?.length||0}</p>
          <p>{editor.data.name} · {editor.data.category} · {editor.data.description}</p>
          <p>{editor.data.origin} · {editor.data.alt} · SKU {editor.data.sku}</p>
          <p>{editor.data.price.toLocaleString("vi-VN")} đ · Có sẵn {editor.data.stock} · Làm theo đơn {editor.data.madeToOrderCapacity}</p>
          </fieldset>
          <dialog ref={preview} aria-labelledby="preview-title" className="draft-preview">
            <h2 id="preview-title">Xem trước bản gửi duyệt</h2>
            <h3>{editor.data.name}</h3>
            {editor.data.image&&<ReviewImage image={editor.data.image} alt={editor.data.alt} mode="draft"/>}
            <p>Mô tả ảnh · {editor.data.alt}</p><p>{editor.data.description}</p>
            <p>{editor.data.category} · SKU {editor.data.sku}</p>
            <p>{editor.data.price.toLocaleString("vi-VN")} ₫ · Có sẵn {editor.data.stock} · Làm theo đơn {editor.data.madeToOrderCapacity}</p>
            {Object.entries(editor.data.attributes||{}).map(([key,value])=><p key={key}>{categories.find(c=>c.name===editor.data.category)?.attributes.find(a=>a.key===key)?.label||key} · {value}</p>)}
            <p>Nguồn gốc · {editor.data.origin||"Chưa khai"}</p>
            <p>Chứng từ riêng tư · {originFiles.filter(f=>editor.data.originEvidenceIds?.includes(f.id)).map(f=>f.filename).join(", ")||"Không có"}</p>
            <div className="review-actions">
              <button className="cta outline" onClick={()=>preview.current?.close()}>Quay lại chỉnh sửa</button>
              <button className="cta" disabled={saving||!!unsavedStep||!!conflict||saveFailed||editData!==editor.saved} onClick={()=>{preview.current?.close();void action("/drafts/"+editor.id+"/submit",{revision:editor.revision})}}>Xác nhận gửi duyệt</button>
            </div>
          </dialog>
          <a href={`/support?draft=${encodeURIComponent(editor.id)}&step=${encodeURIComponent(draftSteps[currentStep-1])}`}>Yêu cầu hỗ trợ bản nháp này</a>
          <div className="review-actions"><button className="cta" type="button" disabled={saving || Boolean(conflict) || (!unsavedStep && editData === editor.saved)} onClick={() => { setSaveFailed(false); saveNow.current = true; setSaveNonce((value) => value + 1); }}>Lưu bản nháp</button><button className="cta" disabled={saving || uploading || Boolean(conflict) || Boolean(unsavedStep) || editData !== editor.saved} onClick={() => void submitEditor()}>Gửi phiên bản đã lưu để duyệt</button><button className="cta" onClick={() => void demoRequest(`/products/${editor.id}/stock`, { method: "PATCH", body: JSON.stringify({ stock: editor.data.stock }) }).then(() => setNotice("Đã cập nhật tồn kho đang bán.")).catch(() => setNotice("Chưa có sản phẩm đang bán để cập nhật tồn kho."))}>Cập nhật tồn kho đang bán</button></div>
        </section>}
      </>}
    </section>
  );
}
