"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import FilePicker from "@/features/seller/FilePicker";
import ProductHub, {GalleryEditor,VariantEditor,ProductSummary,type Variant,type LiveSku,type Photo} from "@/features/seller/ProductHub";
import StoreManagement, {type StoreProfile,type StoreFields} from "@/features/seller/StoreManagement";
import ReviewDetails from "@/features/admin/ReviewDetails";
import { sellerChanges } from "@/features/admin/seller-changes";
import SellerApplicationSummary from "./SellerApplicationSummary";

import {
  Overview,
  ShopFields,
  stage,
  stages,
  useOperations,
} from "./ShopOperations";
import { useSellerSimple } from "./useSellerSimple";
import WorkspaceImage from "./WorkspaceImage";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  workspaceRequest,
  sellerToolsRequest,
  downloadWorkspaceAttachment,
  readWorkspaceBlob,
} from "./api";
import {
  businessNeedOptions,
  type BusinessNeed,
  type WorkspaceCapabilities,
  type SellerApplication,
} from "@enab/shared/workspace";
import { currentAccount } from "@/lib/auth/session";
import SellerRegistration, {
  ApplicationPrivateDetails,
} from "./SellerRegistration";
import "./workspace.css";
type WorkspaceRole = "seller" | "reviewer";
import {
  PolicyGate,
  loadWorkspacePolicies,
  readPolicyReceipt,
  type DisplayPolicy,
} from "./Policies";
import {
  readDraftRecovery as readLocal,
  writeDraftRecovery as writeLocal,
} from "./api";
type CategoryRule = {
  name: string;
  revision: number;
  origin_evidence_required: boolean;
  attributes: { key: string; label: string; required: boolean }[];
};

function SubmissionHistory({
  collapsed,
  count,
  children,
}: {
  collapsed: boolean;
  count: number;
  children: ReactNode;
}) {
  const ui = useTranslation();
  return collapsed ? (
    <details className="submission-history">
      <summary>{ui("Lịch sử gửi duyệt (")}{count})</summary>
      {children}
    </details>
  ) : (
    <>{children}</>
  );
}

type Application = SellerApplication;
export type Submission = {
  version?:number; updated_at?:string;
  draft_id: string;
  draft_revision: number;
  id: string;
  status: string;
  snapshot: {
    variants?:Variant[]; gallery?:Photo[];variant?:string;unit?:string;
    origin?: string;
    name?: string;
    price?: number;
    category?: string;
    description?: string;
    image?: string;
    alt?: string;
    sku?: string;
    stock?: number;
    madeToOrderCapacity?: number;
    attributes?: Record<string, string>;
    originEvidenceIds?: string[];
    businessNeeds?: BusinessNeed[];
    categoryRule?: {
      revision: number;
      origin_evidence_required: boolean;
      attributes: { key: string; label: string; required: boolean }[];
    };
  };
  decision_reason?: string;
};
export type ProductData = {
  variants?:Variant[]; gallery?:Photo[];variant?:string;unit?:string;
  businessNeeds?: BusinessNeed[];
  origin?: string;
  name: string;
  category: string;
  description: string;
  image: string;
  alt: string;
  sku: string;
  price: number;
  stock: number;
  madeToOrderCapacity: number;
  attributes?: Record<string, string>;
  originEvidenceIds?: string[];
};
const draftSteps = [
  "Thông tin sản phẩm",
  "Ảnh sản phẩm",
  "Giá và tồn kho",
  "Rà soát",
];
export type ServerDraft = {
  version?:number;reason?:string;skus?:LiveSku[];
  assistance_pending?: boolean;
  status?: string;
  editor_step: number;
  updated_at: string;
  id: string;
  revision: number;
  data: ProductData;
};
type Editor = ServerDraft & { step?: number; saved: string };
type Evidence = {
  purpose?: string;
  current?: boolean;
  id: string;
  filename: string;
};
function OriginReviewFiles({ submissionId }: { submissionId: string }) {
  const ui = useTranslation();
  const [files, setFiles] = useState<Evidence[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    void workspaceRequest<Evidence[]>(
      `/submissions/${submissionId}/origin-evidence`,
    )
      .then(setFiles)
      .catch(() => setError("Không tải được danh sách tài liệu nguồn gốc."));
  }, [submissionId]);
  return (
    <div>
      <h4>{ui("Tài liệu nguồn gốc riêng tư")}</h4>
      {files.map((file) => (
        <button
          type="button"
          key={file.id}
          onClick={() =>
            void downloadWorkspaceAttachment(
              `/origin-evidence/${file.id}`,
              file.filename,
            ).catch(() => setError("Không tải được tài liệu nguồn gốc."))
          }
        >
          {file.filename}
        </button>
      ))}
      {error && <p role="alert">{ui(error)}</p>}
    </div>
  );
}
type ShopData = StoreFields;
type ShopProfile = StoreProfile;
type Payout = { masked_label: string; updated_at: string };
export type SellerProduct = {
  draft_id: string;
  active: boolean;
  product: Pick<ProductData, "name" | "sku" | "price">;
};
const statusLabel: Record<string, string> = {
  priority_approved: "Đã duyệt ưu tiên",
  priority_rejected: "Từ chối ưu tiên",
  draft: "Bản nháp",
  pending: "Chờ duyệt",
  needs_info: "Cần bổ sung",
  approved: "Đã duyệt",
  rejected: "Từ chối",
  appealed: "Đang khiếu nại",
  active: "Được phép bán",
  suspended: "Tạm ngừng",
  revoked: "Đã thu hồi",
};

function ApplicationHistory({
  current,
  id,
  revision,
}: {
  id: string;
  revision: number;
  current?: Application;
}) {
  const ui = useTranslation();
  const [events, setEvents] = useState<
    {
      id: string;
      kind: string;
      created_at: string;
      details: {
        reason?: string;
        revision?: number;
        previousRevision?: number;
        previous?: Application;
        evidenceIds?: string[];
        details?: { name?: string };
      };
    }[]
  >([]);
  useEffect(() => {
    void workspaceRequest<typeof events>(`/seller-applications/${id}/events`)
      .then(setEvents)
      .catch(() => {});
  }, [id, revision]);
  const diff = current && sellerChanges(id, revision, current.details, events);
  return (
    <details>
      <summary>{ui("Lịch sử hồ sơ")}</summary>
      {diff && diff.previous !== undefined && (
        <section>
          <h4>Thay đổi từ bản lưu {diff.previous} đến bản {revision}</h4>
          {diff.changes.length === 0 && <p>Không đổi các trường đối chiếu.</p>}
          {diff.changes.map(c => <p key={c.label}><strong>{c.label}</strong> · {c.before} → {c.after}</p>)}
        </section>
      )}
      {diff?.evidence && <p>Hai lần nộp gần nhất · Thêm {diff.evidence.added} tài liệu, bỏ {diff.evidence.removed} tài liệu.</p>}
      <ol>
        {events.map((event) => (
          <li key={event.id}>
            {statusLabel[event.kind] ||
              (event.kind === "submitted"
                ? ui("Đã gửi")
                : event.kind === "appealed"
                  ? ui("Đã khiếu nại")
                  : event.kind)}{" "}
            ·{" "}
            <time dateTime={event.created_at}>
              {new Date(event.created_at).toLocaleString("vi-VN")}
            </time>
            {event.details.previousRevision && (
              <>
                {" "}
                {ui("· Từ bản")} {event.details.previousRevision}{" "}
                {event.details.details?.name}
              </>
            )}
            {event.details.reason ? ` · ${event.details.reason}` : ""}
          </li>
        ))}
      </ol>
    </details>
  );
}

function ReviewImage({
  image,
  alt,
  mode = "review",
}: {
  image: string;
  alt: string;
  mode?: "review" | "draft";
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!image.startsWith("image:")) {
      setUrl(image);
      return;
    }
    let cancelled = false,
      objectUrl = "";
    void readWorkspaceBlob(
      `/product-images/${encodeURIComponent(image.slice(6))}/${mode}`,
    )
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (cancelled) URL.revokeObjectURL(objectUrl);
        else setUrl(objectUrl);
      })
      .catch(() => setUrl(""));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [image, mode]);
  return url ? (
    <img className="review-image" src={url} alt={alt} />
  ) : (
    <p>Ảnh đang chờ tải hoặc không còn khả dụng.</p>
  );
}

function ApplicationEvidence({
  application,
  role,
}: {
  application: Application;
  role: WorkspaceRole;
}) {
  const ui = useTranslation();
  const [files, setFiles] = useState<Evidence[]>([]);
  const [error, setError] = useState("");
  const [purpose, setPurpose] = useState("identity");
  async function load() {
    setFiles(
      await workspaceRequest<Evidence[]>(
        `/seller-applications/${application.id}/evidence`,
      ),
    );
  }
  useEffect(() => {
    void load().catch(() => setError("Không tải được danh sách tài liệu."));
  }, [application.id]);
  async function upload(file: File | undefined) {
    if (!file) return;
    if (file.size > 2_097_152) {
      setError("Tệp phải nhỏ hơn hoặc bằng 2 MB.");
      return;
    }
    try {
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      await workspaceRequest(
        `/seller-applications/${application.id}/evidence`,
        {
          method: "POST",
          body: JSON.stringify({
            revision: application.revision,
            purpose,
            filename: file.name,
            content,
          }),
        },
      );
      await load();
      setError("");
    } catch {
      setError("Chưa lưu được tài liệu. Kiểm tra định dạng tệp và thử lại.");
    }
  }
  return (
    <div>
      <h4>{ui("Tài liệu hồ sơ")}</h4>
      <p>Chỉ tải tài liệu cần thiết cho hồ sơ.</p>
      {role === "seller" &&
        ["draft", "needs_info", "rejected"].includes(application.status) && (
          <>
            <p>Lưu thay đổi trước khi tải. Tệp gắn với thông tin đã lưu.</p>
            <label>
              {ui("Loại bằng chứng")}
              <select
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
              >
                <option value="identity">{ui("Danh tính và quyền bán")}</option>
                {application.seller_type !== "individual" && (
                  <option value="authority">{ui("Giấy ủy quyền")}</option>
                )}
                {application.seller_type === "organization" &&
                  application.details.priority && (
                    <option value="priority">{ui("Tài liệu ưu tiên")}</option>
                  )}
              </select>
            </label>
            <label>
              {ui("Thêm tệp ảnh hoặc PDF (tối đa 2 MB)")}
              <FilePicker
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(event) => {
                  void upload(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </label>
          </>
        )}
      {files.map((file) => (
        <div key={file.id}>
          <span>
            {file.purpose === "priority"
              ? ui("Ưu tiên")
              : file.purpose === "authority"
                ? ui("Ủy quyền")
                : ui("Danh tính và quyền bán")}
            {file.current ? "" : " " + ui("(thông tin cũ)")}{" "}
          </span>
          <button
            type="button"
            onClick={() =>
              void downloadWorkspaceAttachment(
                `/seller-applications/${application.id}/evidence/${file.id}`,
                file.filename,
              ).catch(() => setError("Không tải được tài liệu."))
            }
          >
            {file.filename}
          </button>
        </div>
      ))}
      {error && <p role="alert">{ui(error)}</p>}
    </div>
  );
}

export default function SellerManagement({
  role,
  focus,
  onReviewed,
  caps,
  view = "all",
  applicationId,
  panel,
  shopId,
  hideHeading = false,
}: {
  role: WorkspaceRole;
  focus?: string | null;
  onReviewed?:()=>void;
  view?: "all" | "products" | "shop" | "onboarding";
  applicationId?: string;
  panel?: string;
  shopId?: string;
  hideHeading?: boolean;
  caps: WorkspaceCapabilities & { payoutConfigured: boolean };
}) {
  const ui = useTranslation();
  const {
    simple,
    setSimple,
    busy: simpleSaving,
  } = useSellerSimple(role === "seller");
  const workspaceRoot = useRef<HTMLElement>(null);
  const draftKey = useRef(crypto.randomUUID());
  const hasShop = caps.shops.length > 0;
  const [initialized, setInitialized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    if (!initialized || view === "all") return;
    const active = document.activeElement;
    if (
      active !== document.body &&
      active?.id !== "main" &&
      active?.tagName !== "H1"
    )
      return;
    const heading = workspaceRoot.current?.querySelector("h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }, [initialized, view]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [ops, setOps] = useState<Parameters<typeof Overview>[0]["ops"]>();
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("");
  const [drafts, setDrafts] = useState<ServerDraft[]>([]);
  const [categories, setCategories] = useState<CategoryRule[]>([]);
  const [originFiles, setOriginFiles] = useState<Evidence[]>([]);
  const [sellerProducts, setSellerProducts] = useState<SellerProduct[]>([]);
  const activeDraft = useRef("");
  const preview = useRef<HTMLDialogElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const currentStep = editor?.step ?? editor?.editor_step ?? 1;
  const unsavedStep = editor && currentStep !== editor.editor_step;
  function activateStep(step: number) {
    setEditor((prev) =>
      prev && (prev.step ?? prev.editor_step) !== step
        ? { ...prev, step }
        : prev,
    );
  }
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saveNonce, setSaveNonce] = useState(0);
  const saveNow = useRef(false);
  const [uploading, setUploading] = useState(false);
  const [conflict, setConflict] = useState<ServerDraft | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("");
  const [shopStatus, setShopStatus] = useState("active");
  const [shopProfile, setShopProfile] = useState<ShopProfile | null>(null);
  const [shopForm, setShopForm] = useState<ShopData | null>(null);
  const [payout, setPayout] = useState<Payout | null>(null);
  const [bank, setBank] = useState(""),
    [accountNumber, setAccountNumber] = useState(""),
    [confirmation, setConfirmation] = useState("");
  const [pendingApplication, setPendingApplication] =
    useState<Application | null>(null);
  const [gatePolicies, setGatePolicies] = useState<DisplayPolicy[]>([]);

  async function load() {
    setLoading(true);
    setLoadError("");
    try {
      const data = await workspaceRequest<{
        applications: Application[];
        submissions: Submission[];
        drafts: ServerDraft[];
        published: SellerProduct[];
        profile: ShopProfile | null;
        status: { status: string };
        categories: CategoryRule[];
        payout: Payout | null;
        ops: Parameters<typeof Overview>[0]["ops"];
      }>(
        "/bootstrap?mode=" +
          (role === "reviewer"
            ? "review"
            : view === "onboarding"
              ? "onboarding"
              : "seller") + (view==="shop" && shopId ? "&shopId="+encodeURIComponent(shopId) : ""),
      );
      setApplications(data.applications);
      setSubmissions(data.submissions);
      setDrafts(data.drafts);
      setSellerProducts(data.published);
      setShopProfile(data.profile);
      setShopForm(data.profile?.draft ?? null);
      setShopStatus(data.status.status);
      setCategories(data.categories);
      setPayout(data.payout);
      setOps(data.ops);
      setNotice("");
      setInitialized(true);
    } catch (e) {
      setLoadError(
        e instanceof Error
          ? e.message
          : "Chưa tải được dữ liệu. Vui lòng thử lại.",
      );
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (role === "seller" || role === "reviewer") void load();
  }, [role]);
  const focused = useRef("");
  useEffect(() => {
    if (!focus?.startsWith("draft-") || focused.current === focus) return;
    const item = drafts.find((d) => d.id === focus.slice(6));
    if (item) {
      focused.current = focus;
      openServerDraft(item);
    }
  }, [focus, drafts]);
  useEffect(() => {
    if (!focus || focused.current === focus) return;
    const el = document.getElementById("review-" + focus);
    if (el) {
      focused.current = focus;
      el.focus();
      el.scrollIntoView({ block: "center" });
    }
  }, [focus, applications, submissions, shopProfile, payout]);
  const editData = editor ? JSON.stringify(editor.data) : "";
  const mutating = useRef(false);
  useEffect(() => {
    let active = true;
    if (editor)
      void workspaceRequest<Evidence[]>(`/drafts/${editor.id}/origin-evidence`)
        .then((rows) => {
          if (active) setOriginFiles(rows);
        })
        .catch(() => {
          if (active) setOriginFiles([]);
        });
    else setOriginFiles([]);
    return () => {
      active = false;
    };
  }, [editor?.id]);
  useEffect(() => {
    if (editor) {
      try {
        writeLocal(`enab.server-draft.${editor.id}`, editor);
      } catch {
        /* The server save remains available. */
      }
    }
  }, [editor]);
  useEffect(() => {
    if (
      !editor ||
      saving ||
      saveFailed ||
      conflict ||
      (!unsavedStep && editData === editor.saved)
    )
      return;
    const current = editor;
    const delay = saveNow.current ? 0 : 800;
    saveNow.current = false;
    const timer = window.setTimeout(async () => {
      setSaving(true);
      try {
        if (editData === current.saved) {
          const next = await workspaceRequest<ServerDraft>(
            "/drafts/" + current.id + "/step",
            {
              method: "PATCH",
              body: JSON.stringify({
                step: currentStep,
                revision: current.revision,
              }),
            },
          );
          setEditor((prev) =>
            prev?.id === current.id
              ? {
                  ...prev,
                  revision: next.revision,
                  editor_step: next.editor_step,
                }
              : prev,
          );
          setDrafts((items) =>
            items.map((item) => (item.id === current.id ? {...item,...next} : item)),
          );
          if (activeDraft.current === current.id) setNotice("");
          return;
        }
        const updated = await workspaceRequest<ServerDraft>(
          `/drafts/${encodeURIComponent(current.id)}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              revision: current.revision,
              step: currentStep,
              data: current.data,
            }),
          },
        );
        setDrafts((items) =>
          items.map((d) => (d.id === updated.id ? {...d,...updated} : d)),
        );
        setEditor((previous) =>
          previous?.id === current.id
            ? {
                ...previous,
                revision: updated.revision,
                editor_step: updated.editor_step,
                saved: editData,
              }
            : previous,
        );
        setNotice("Đã lưu bản nháp trên máy chủ.");
      } catch (error) {
        if (activeDraft.current !== current.id) return;
        if (
          error instanceof Error &&
          "status" in error &&
          error.status === 409
        ) {
          const latest = await workspaceRequest<ServerDraft[]>("/drafts").catch(
            () => [],
          );
          if (activeDraft.current !== current.id) return;
          const remote = latest.find((item) => item.id === current.id);
          if (!remote) {
            setSaveFailed(true);
            setNotice("Không tải được bản mới để so sánh. Hãy thử lại.");
            return;
          }
          setDrafts(latest);
          setConflict(remote);
          setNotice(
            "Bản nháp đã thay đổi ở nơi khác. So sánh trước khi tiếp tục.",
          );
        } else {
          setSaveFailed(true);
          setNotice("Chưa lưu được bản nháp. Thay đổi vẫn còn trên màn hình.");
        }
      } finally {
        setSaving(false);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [editor, editData, saving, saveFailed, conflict, saveNonce]);
  async function action(path: string, body: unknown, inline=false) {
    if (mutating.current) return;
    mutating.current = true;
    try {
      await workspaceRequest(path, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setNotice("");
      setReason("");
      onReviewed?.();
      await load();
      if(path.startsWith("/drafts/")&&path.endsWith("/submit")){setEditor(null);activeDraft.current="";setNotice("Đã gửi phiên bản để duyệt.")}
    } catch (error) {
      if(inline) throw error;
      setNotice(
        error instanceof Error
          ? error.message
          : "Không thể thực hiện. Vui lòng thử lại.",
      );
    } finally {
      mutating.current = false;
    }
  }
  async function submitApplication(item: Application) {
    try {
      const policies = await loadWorkspacePolicies();
      if (!policies.length || (await readPolicyReceipt(policies)))
        await action(`/seller-applications/${item.id}/submit`, {
          revision: item.revision,
        });
      else {
        setGatePolicies(policies);
        setPendingApplication(item);
      }
    } catch {
      setNotice("Không thể kiểm tra phiên bản chính sách. Vui lòng thử lại.");
    }
  }
  async function saveShop(event: FormEvent) {
    event.preventDefault();
    if (!shopProfile || !shopForm || mutating.current) return;
    mutating.current = true;
    try {
      const saved = await workspaceRequest<ShopProfile>("/shops/profile", {
        method: "PATCH",
        body: JSON.stringify({
          revision: shopProfile.revision,
          data: shopForm,
        }),
      });
      setShopProfile(saved);
      setShopForm(saved.draft);
      setNotice(
        "Đã lưu bản nháp gian hàng. Hãy gửi duyệt để thay đổi hiển thị công khai.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error && error.message.includes("phù hợp")
          ? error.message
          : "Chưa lưu được hồ sơ gian hàng. Kiểm tra nội dung hoặc tải lại nếu đã có thay đổi ở nơi khác.",
      );
    } finally {
      mutating.current = false;
    }
  }
  async function savePayout(event: FormEvent) {
    event.preventDefault();
    if (mutating.current) return;
    mutating.current = true;
    try {
      const saved = await workspaceRequest<Payout>("/payout-settings" + (shopId ? "?shopId=" + encodeURIComponent(shopId) : ""), {
        method: "POST",
        body: JSON.stringify({
          bankName: bank,
          accountNumber,
          password: confirmation,
        }),
      });
      setPayout(saved);
      setBank("");
      setAccountNumber("");
      setConfirmation("");
      setNotice("Đã lưu thông tin nhận tiền. Chưa phát sinh chi trả.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Chưa lưu được thông tin.");
    } finally {
      mutating.current = false;
    }
  }
  function openServerDraft(item: ServerDraft, step?:number) {
    if(item.status==="submitted"){setNotice("Phiên bản này đang chờ duyệt.");return}
    if(step)item={...item,editor_step:step};
    if(item.skus?.length && item.status==="approved"){
      const stockFor=(code:string,stock:number)=>item.skus?.find(k=>k.sku===code)?.stock??stock;
      item={...item,data:{...item.data,stock:stockFor(item.data.sku,item.data.stock),variants:item.data.variants?.map(v=>({...v,stock:stockFor(v.sku,v.stock)}))}}
    }
    activeDraft.current = item.id;
    setNotice("");

    const local = readLocal<Editor | null>(
      `enab.server-draft.${item.id}`,
      null,
    );
    setSaveFailed(false);
    const dirty =
      local &&
      local.id === item.id &&
      (JSON.stringify(local.data) !== local.saved ||
        (local.step && local.step !== local.editor_step));
    requestAnimationFrame(() =>
      document
        .getElementById(
          "draft-step-" +
            (dirty && local
              ? (local.step ?? local.editor_step ?? 1)
              : item.editor_step),
        )
        ?.focus(),
    );
    if (dirty && local) {
      setEditor(local);
      setConflict(local.revision === item.revision ? null : item);
    } else {
      setConflict(null);
      setEditor({ ...item, saved: JSON.stringify(item.data) });
    }
  }
  async function createServerDraft() {
    if (mutating.current) return;
    mutating.current = true;
    try {
      const data: ProductData = {
        name: "",
        category: "",
        description: "",
        image: "",
        alt: "",
        sku: "",
        price: 0,
        stock: 0,
        madeToOrderCapacity: 0,
      };
      const created = await workspaceRequest<ServerDraft>("/drafts", {
        method: "POST",
        body: JSON.stringify({ requestKey: draftKey.current, data }),
      });
      draftKey.current = crypto.randomUUID();
      setDrafts((previous) => [
        created,
        ...previous.filter((d) => d.id !== created.id),
      ]);
      openServerDraft(created);
      setNotice("Đã tạo bản nháp trên máy chủ.");
    } catch {
      setNotice("Chưa tạo được bản nháp. Kiểm tra API và thử lại.");
    } finally {
      mutating.current = false;
    }
  }
  async function uploadDraftImage(file: File | undefined) {
    if (!file || !editor) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 2097152
    ) {
      setNotice("Chọn JPG, PNG hoặc WebP tối đa 2 MB.");
      return;
    }
    setUploading(true);
    try {
      const image = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(Error());
        r.readAsDataURL(file);
      });
      const uploaded = await workspaceRequest<{ image: string }>(
        "/product-images",
        { method: "POST", body: JSON.stringify({ draftId: editor.id, image }) },
      );
      setEditor((prev) =>
        prev?.id === editor.id
          ? { ...prev, data: prev.data.image ? {...prev.data,gallery:[...(prev.data.gallery??[]),{image:uploaded.image,alt:""}]} : { ...prev.data, image: uploaded.image } }
          : prev,
      );
      setNotice("Đã tải ảnh riêng tư của bản nháp.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Chưa tải được ảnh.");
    } finally {
      setUploading(false);
    }
  }
  async function uploadOrigin(file: File | undefined) {
    if (!file || !editor) return;
    if ((editor.data.originEvidenceIds || []).length >= 10) {
      setNotice("Mỗi bản nháp đính kèm tối đa 10 tài liệu nguồn gốc.");
      return;
    }
    if (file.size > 2_097_152) {
      setNotice("Tài liệu nguồn gốc tối đa 2 MB.");
      return;
    }
    setUploading(true);
    try {
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      const item = await workspaceRequest<Evidence>(
        `/drafts/${editor.id}/origin-evidence`,
        {
          method: "POST",
          body: JSON.stringify({ filename: file.name, content }),
        },
      );
      setOriginFiles((previous) => [...previous, item]);
      setEditor((previous) =>
        previous?.id === editor.id
          ? {
              ...previous,
              data: {
                ...previous.data,
                originEvidenceIds: [
                  ...(previous.data.originEvidenceIds || []),
                  item.id,
                ],
              },
            }
          : previous,
      );
      setNotice("Đã thêm tài liệu nguồn gốc .");
    } catch {
      setNotice("Chưa tải được tài liệu. Kiểm tra loại tệp và khóa mã hóa .");
    } finally {
      setUploading(false);
    }
  }
  function goStep(step: number) {
    if (!editor) return;
    const d = editor.data;
    const error =
      !d.name.trim() || !d.category.trim() || !d.description.trim()
        ? "Nhập tên, danh mục và mô tả sản phẩm."
        : step >= 3 && (!d.image || !d.alt.trim())
          ? "Thêm ảnh chính và mô tả ảnh."
          : step >= 4 &&
              (!d.sku.trim() ||
                d.price < 1000 ||
                ![d.stock, d.madeToOrderCapacity, d.price].every(
                  (n) => Number.isInteger(n) && n >= 0,
                ))
            ? "Kiểm tra SKU, giá nguyên từ 1.000 đ, tồn và công suất nguyên không âm."
            : "";
    if (error) {
      setNotice(error);
      return false;
    }
    setNotice("");
    document.getElementById("draft-step-" + step)?.focus();
    return true;
  }
  async function stock(sku:string,qty:number){
    if(!editor||!sku||!Number.isInteger(qty)||qty<0)return;
    const id=editor.id;
    if(!confirm("Cập nhật tồn thực tế của "+sku+" thành "+qty+"?"))return;
    try{
      await workspaceRequest("/products/"+id+"/stock",{method:"PATCH",body:JSON.stringify({sku,stock:qty})});
      setDrafts(items=>items.map(d=>d.id!==id?d:{...d,skus:d.skus?.map(k=>k.sku===sku?{...k,stock:qty}:k)}));
      setNotice("Đã cập nhật tồn kho của "+sku+".");
    }catch(e){setNotice(e instanceof Error?e.message:"Không cập nhật được tồn kho.")}
  }
  async function submitEditor() {
    if (!goStep(4)) return;
    if (!editor) return;
    const codes=[editor.data.sku,...(editor.data.variants??[]).map(v=>v.sku)].map(x=>x.trim());
    if(new Set(codes).size!==codes.length||editor.data.variants?.some(v=>!v.sku.trim()||!v.variant.trim()||v.price<1000)){
      setNotice("Kiểm tra tên biến thể, mã SKU không trùng và giá từ 1.000 ₫.");return;
    }
    if(editor.data.gallery?.some(p=>!p.alt.trim())){setNotice("Nhập mô tả cho từng ảnh.");return}
    const rule = categories.find((item) => item.name === editor.data.category);
    if (!rule) {
      setNotice("Chọn danh mục  trước khi gửi duyệt.");
      return;
    }
    const missing = rule.attributes.find(
      (field) => field.required && !editor.data.attributes?.[field.key]?.trim(),
    );
    if (missing) {
      setNotice(`Vui lòng nhập ${missing.label}.`);
      return;
    }
    if (
      rule.origin_evidence_required &&
      !editor.data.originEvidenceIds?.length
    ) {
      setNotice("Vui lòng đính kèm tài liệu nguồn gốc .");
      return;
    }
    preview.current?.showModal();
  }
  async function setAvailability(id: string, active: boolean) {
    try {
      await workspaceRequest(`/products/${id}/availability`, {
        method: "PATCH",
        body: JSON.stringify({ active }),
      });
      await load();
      setNotice(
        active
          ? "Đã mở bán sản phẩm."
          : "Đã ngừng bán sản phẩm; lịch sử đơn hàng được giữ lại.",
      );
    } catch {
      setNotice(
        "Chưa thay đổi được trạng thái bán. Kiểm tra quyền bán của gian hàng.",
      );
    }
  }
  if (role !== "seller" && role !== "reviewer")
    return (
      <section className="shell surface blank">
        <h1>{ui("Khu vực")} </h1>
        <p>Đăng nhập bằng vai trò người bán hoặc người duyệt để tiếp tục.</p>
      </section>
    );
  if (!initialized)
    return (
      <section className="lam-workspace">
        {!hideHeading && (
          <h1>
            {view === "products"
              ? ui("Quản lý sản phẩm")
              : view === "shop"
                ? ui("Quản lý gian hàng")
                : view === "onboarding"
                  ? ui("Hồ sơ bán hàng")
                  : ui("Hồ sơ và sản phẩm")}
          </h1>
        )}
        {loading ? (
          <p role="status">{ui("Đang tải dữ liệu gian hàng…")}</p>
        ) : (
          <div role="alert">
            <p>{loadError || ui("Chưa tải được dữ liệu.")}</p>
            <button type="button" className="cta" onClick={() => void load()}>
              {ui("Thử lại")}
            </button>
          </div>
        )}
      </section>
    );
  if(view==="products"&&role==="seller"&&!editor){
    if(!shopId||shopProfile?.shopId!==shopId||!caps.shops.some(x=>x.id===shopId))
      return <p role="alert">{ui("Vui lòng chọn lại gian hàng.")}</p>;
    return <ProductHub shopId={shopId} paused={shopProfile.paused} drafts={drafts} submissions={submissions} published={sellerProducts} add={createServerDraft} edit={openServerDraft} toggle={setAvailability} notice={loadError||notice}/>;
  }
  const payoutForm = role==="seller" && hasShop && caps.payoutConfigured && (
    <form
            className="surface review-card"
            id="review-payout"
            tabIndex={-1}
            onSubmit={savePayout}
          >
            <h2>{ui("Thông tin nhận tiền")}</h2>
            <p>
              Cần xác thực lại bằng mật khẩu hiện tại. Thông tin được mã hóa và
              chưa được xác minh với ngân hàng.
            </p>
            {payout && <p>{ui("Đã lưu:")} {payout.masked_label}</p>}
            <label>
              {ui("Tên ngân hàng")}
              <input
                value={bank}
                onChange={(event) => setBank(event.target.value)}
                required
                maxLength={100}
              />
            </label>
            <label>
              {ui("Số tài khoản")}
              <input
                value={accountNumber}
                onChange={(event) => setAccountNumber(event.target.value)}
                required
                inputMode="numeric"
                pattern="[0-9]{6,30}"
              />
            </label>
            <label>
              {ui("Mật khẩu hiện tại")}
              <input
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <button className="cta" type="submit">
              {ui("Lưu thông tin nhận tiền")}
            </button>
          </form>
  );
  if(role==="seller"&&view==="onboarding"&&panel&&panel!=="flow"){
 const item=applications.find(a=>a.id===applicationId&&(!a.shop_id||a.shop_id===shopId))
 if(!item)return <p role="status">Tài khoản chưa có hồ sơ liên kết với gian hàng này.</p>
 return <section className="lam-workspace"><article className="review-card">
 <h2>{item.details.name} · {item.code||item.id}</h2>
 <p>{statusLabel[item.status]||item.status} {ui("· Phiên bản")} {item.revision}</p>
 {item.decision_reason&&<p>{item.decision_reason}</p>}
 {panel==="documents"&&<ApplicationEvidence application={item} role="seller"/>}
 {panel==="checklist"&&<p>{item.status==="needs_info"?"Mở quy trình đăng ký để bổ sung theo yêu cầu xét duyệt.":ui("Không có yêu cầu bổ sung đang chờ.")}</p>}
 {["decisions","appeals"].includes(panel)&&<ApplicationHistory id={item.id} revision={item.revision}/>}
 {panel==="status"&&item.updated_at&&<p>{ui("Cập nhật")} {new Date(item.updated_at).toLocaleString("vi-VN")}</p>}
 </article></section>
 }
  if(role==="seller" && view==="shop"){
    const selected=caps.shops.find(item=>item.id===shopId);
    if (!selected || !shopProfile || shopProfile.shopId!==selected.id)
      return <p role="alert">Không thể mở hồ sơ của gian hàng này. Vui lòng chọn lại gian hàng.</p>;
    return <StoreManagement key={selected.id} shop={selected} shops={caps.shops} initial={shopProfile}
      focus={focus} payout={payoutForm && <div className="lam-workspace">{notice&&<p role="status">{ui(notice)}</p>}{payoutForm}</div>}/>;
  }
  return (
    <section
      ref={workspaceRoot}
      className="shell review-workspace lam-workspace"
      data-seller-unsaved={
        Boolean(
          (editor && (editData !== editor.saved || unsavedStep || saving)) ||
          (shopForm &&
            shopProfile &&
            JSON.stringify(shopForm) !== JSON.stringify(shopProfile.draft)),
        ) || undefined
      }
    >
      {!hideHeading && (
        <>
          <h1>
            {view === "products"
              ? ui("Quản lý sản phẩm")
              : view === "onboarding"
                  ? ui("Hồ sơ bán hàng")
                  : role === "reviewer"
                    ? ui("Duyệt hồ sơ và sản phẩm")
                    : ui("Hồ sơ và sản phẩm đã gửi")}
          </h1>
          <p>
            Hồ sơ, bản nháp và kết quả được lưu theo tài khoản và quyền của bạn.
          </p>
        </>
      )}
      {notice && <p role="alert">{ui(notice)}</p>}
      {loadError && (
        <div role="alert">
          <p>{loadError}</p>
          <button type="button" className="cta" onClick={() => void load()}>
            {ui("Tải lại dữ liệu")}
          </button>
        </div>
      )}
      {loading && <p role="status">{ui("Đang cập nhật dữ liệu…")}</p>}
      {role === "seller" && hasShop && view === "all" && (
        <Overview
          ops={ops}
          drafts={drafts.filter(
            (d) => stage(d, submissions, sellerProducts) === "draft",
          )}
          open={(id) => {
            const draft = drafts.find((d) => d.id === id);
            if (draft) openServerDraft(draft);
            else setNotice("Tải lại danh sách nháp để mở sản phẩm này.");
          }}
        />
      )}
      {pendingApplication && (
        <PolicyGate
          policies={gatePolicies}
          onCancel={() => setPendingApplication(null)}
          onAccept={() => {
            const application = pendingApplication;
            setPendingApplication(null);
            void submitApplication(application);
          }}
        />
      )}

      {role === "seller" && (view === "all" || view === "onboarding") && (
        <SellerRegistration
          applications={applications}
          caps={caps}
          categories={categories}
          onSaved={load}
          onSubmit={submitApplication}
          initialApplicationId={applicationId}
          renderEvidence={(a) => (
            <ApplicationEvidence
              key={a.id + ":" + a.revision}
              application={a}
              role="seller"
            />
          )}
          renderHistory={(a) => (
            <ApplicationHistory id={a.id} revision={a.revision} />
          )}
        />
      )}
      {role === "reviewer" && view !== "products" && (
        <label className="review-reason">
          {onReviewed ? "Lý do xử lý ưu tiên hoặc quyền bán của gian hàng" : "Lý do khi yêu cầu bổ sung hoặc từ chối"}{" "}
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
      )}
      {role === "reviewer" && view !== "products" && caps.applicationReview && shopProfile && (
        <section className="surface review-card">
          <h2>{ui("Quyền bán của gian hàng đang chọn")}</h2>
          <p>{ui("Trạng thái:")} {statusLabel[shopStatus] || shopStatus}</p>
          <p>Dùng lý do ở trên khi thay đổi quyền bán.</p>
          <div className="review-actions">
            {(
              [
                ["active", "Cho phép bán"],
                ["suspended", "Tạm ngừng bán"],
                ["revoked", "Thu hồi quyền bán"],
              ] as const
            ).map(([status, label]) => (
              <button
                className="cta"
                key={status}
                disabled={!reason.trim() || shopStatus === status}
                onClick={() =>
                  action("/shops/status", {
                    status,
                    reason,
                    revision: shopProfile.revision,
                  })
                }
              >
                {ui(label)}
              </button>
            ))}
          </div>
        </section>
      )}
      {role === "seller" &&
        view === "all" &&
        shopProfile &&
        shopForm && (
          <form
            className="surface review-card"
            onSubmit={saveShop}
            id="review-shop"
            tabIndex={-1}
          >
            <h2>{ui("Hồ sơ gian hàng")}</h2>
            <p>{ui("Quyền bán ·")} {statusLabel[shopStatus] || shopStatus}</p>
            <p>
              Bản xem trước riêng tư. Nội dung mới chỉ công khai sau khi được
              duyệt và phải phù hợp chính sách nền tảng.
            </p>
            {shopProfile.decision_reason && (
              <p>{ui("Lý do từ người duyệt:")} {shopProfile.decision_reason}</p>
            )}
            <ShopFields
              data={shopForm}
              limits={ops?.limits}
              update={(patch) =>
                setShopForm((prev) => prev && { ...prev, ...patch })
              }
            />
            <div className="review-actions">
              <button className="cta" type="submit">
                {ui("Lưu hồ sơ gian hàng")}
              </button>
              <button
                className="cta"
                type="button"
                disabled={
                  Boolean(shopProfile.pending) ||
                  JSON.stringify(shopForm) !== JSON.stringify(shopProfile.draft)
                }
                onClick={() =>
                  action("/shops/profile/submit", {
                    revision: shopProfile.revision,
                  })
                }
              >
                {shopProfile.pending
                  ? ui("Đang chờ duyệt")
                  : ui("Gửi hồ sơ gian hàng để duyệt")}
              </button>
            </div>
          </form>
        )}
      {role === "reviewer" && view !== "products" &&
        caps.applicationReview &&
        shopProfile?.pending && (
          <section className="surface review-card">
            <h2>{ui("Hồ sơ gian hàng đang chờ duyệt")}</h2>
            <h3>{shopProfile.pending.name}</h3>
            <p>{shopProfile.pending.introduction}</p>
            {shopProfile.pending.publishStory!==false && <p>{shopProfile.pending.story}</p>}
            {shopProfile.pending.publishContact && <p>{ui("Liên hệ công khai:")} {shopProfile.pending.phone} · {shopProfile.pending.email}</p>}
            <p>{shopProfile.pending.policy}</p>
            <p>{ui("Liên hệ:")} {shopProfile.pending.contact}</p>
            <p>{ui("Vận chuyển:")} {shopProfile.pending.shippingPolicy}</p>
            <p>{ui("Đổi trả:")} {shopProfile.pending.returnPolicy}</p>
            {shopProfile.pending.banner && (
              <WorkspaceImage
                className="shop-profile-banner"
                src={shopProfile.pending.banner}
                alt=""
              />
            )}
            {shopProfile.pending.logo && (
              <WorkspaceImage
                className="shop-profile-logo"
                src={shopProfile.pending.logo}
                alt={`Logo ${shopProfile.pending.name}`}
              />
            )}
            <div className="review-actions">
              <button
                className="cta"
                onClick={() =>
                  action("/shops/profile/decision", {
                    revision: shopProfile.pending_revision,
                    action: "approved",
                  })
                }
              >
                {ui("Duyệt hồ sơ gian hàng")}
              </button>
              <button
                className="cta"
                disabled={!reason.trim()}
                onClick={() =>
                  action("/shops/profile/decision", {
                    revision: shopProfile.pending_revision,
                    action: "rejected",
                    reason,
                  })
                }
              >
                {ui("Từ chối hồ sơ gian hàng")}
              </button>
            </div>
          </section>
        )}
      {view === "all" && payoutForm}
      {role === "reviewer" && (view === "all" || view === "onboarding") && (
        <>
          <h2>{ui("Hồ sơ người bán")}</h2>
          {applications.length === 0 && <p>{ui("Chưa có hồ sơ.")}</p>}
          {applications
            .filter(
              (item) =>
                !applicationId || view === "all" || item.id === applicationId,
            )
            .map((item) => (
              <article
                id={"review-application-" + item.id}
                tabIndex={-1}
                className="surface review-card"
                key={item.id}
              >
                <h3>{item.details.name || ui("Hồ sơ") + " "}</h3>
                <SellerApplicationSummary application={item} />
                <p>
                  {item.seller_type === "organization"
                    ? ui("Tổ chức") + " " + (item.details.registration || "")
                    : item.seller_type === "individual"
                      ? ui("Cá nhân")
                      : ui("Người đại diện")}{" "}
                  {item.details.representative}{" "}
                  {item.details.scope === "sell" ? ui("· Được bán hàng") : " "}{" "}
                  {item.details.expires}
                </p>
                {item.priority_status && (
                  <div>
                    <p>
                      {ui("Xét ưu tiên riêng ·")} {statusLabel[item.priority_status]}{" "}
                      {item.priority_reason}
                    </p>
                    {role === "reviewer" &&
                      item.priority_status === "pending" &&
                      ["pending", "approved", "appealed"].includes(
                        item.status,
                      ) && (
                        <div className="review-actions">
                          {["approved", "rejected"].map((a) => (
                            <button
                              key={a}
                              className="cta"
                              disabled={!reason.trim()}
                              onClick={() =>
                                action(
                                  "/seller-applications/" +
                                    item.id +
                                    "/priority",
                                  {
                                    revision: item.revision,
                                    action: a,
                                    reason,
                                  },
                                )
                              }
                            >
                              {a === "approved"
                                ? ui("Chấp thuận ưu tiên")
                                : ui("Từ chối ưu tiên")}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                )}
                <ApplicationPrivateDetails application={item} />
                {item.details.description && <p>{item.details.description}</p>}
                {item.decision_reason && <p>{ui("Lý do:")} {item.decision_reason}</p>}
                <ApplicationHistory
                  current={role === "reviewer" ? item : undefined}
                  key={item.id + ":" + item.revision + ":" + item.priority_status}
                  id={item.id}
                  revision={item.revision}
                />
                <ApplicationEvidence
                  key={item.revision}
                  application={item}
                  role={role}
                />
                {role === "reviewer" &&
                  ["pending", "appealed"].includes(item.status) && (
                    onReviewed ? <ReviewDetails key={item.revision} title={item.details.name || item.id} revision={item.revision} submit={body=>action("/seller-applications/"+item.id+"/decision", body,true)} /> :
                    <div className="review-actions">
                      <button
                        className="cta"
                        onClick={() =>
                          action(`/seller-applications/${item.id}/decision`, {
                            revision: item.revision,
                            action: "approved",
                          })
                        }
                      >
                        {ui("Duyệt")}
                      </button>
                      <button
                        className="cta"
                        disabled={!reason.trim()}
                        onClick={() =>
                          action(`/seller-applications/${item.id}/decision`, {
                            revision: item.revision,
                            action: "needs_info",
                            reason,
                          })
                        }
                      >
                        {ui("Yêu cầu bổ sung")}
                      </button>
                      <button
                        className="cta"
                        disabled={!reason.trim()}
                        onClick={() =>
                          action(`/seller-applications/${item.id}/decision`, {
                            revision: item.revision,
                            action: "rejected",
                            reason,
                          })
                        }
                      >
                        {ui("Từ chối")}
                      </button>
                    </div>
                  )}
              </article>
            ))}
        </>
      )}
      {(view === "all" || view === "products") && (
        <>
          {(view==="all" || role==="reviewer") && <SubmissionHistory
            collapsed={false}
            count={submissions.length}
          >
            <h2>{ui("Sản phẩm đã gửi")}</h2>
            {submissions.length === 0 && <p>{ui("Chưa có sản phẩm gửi duyệt.")}</p>}
            {submissions.map((item) => (
              <article
                id={"review-submission-" + item.id}
                tabIndex={-1}
                className="surface review-card"
                key={item.id}
              >
                <h3>{item.snapshot.name || ui("Sản phẩm")}</h3>
                <p>{ui("Trạng thái:")} {statusLabel[item.status] || item.status}</p>
                <p>
                  {ui("Danh mục:")} {item.snapshot.category || ui("Chưa lưu")} · SKU:{" "}
                  {item.snapshot.sku || ui("Chưa lưu")} {ui("· Giá:")}{" "}
                  {item.snapshot.price == null
                    ? ui("Chưa lưu")
                    : item.snapshot.price.toLocaleString("vi-VN") + " ₫"}{" "}
                  {ui("· Tồn kho:")} {item.snapshot.stock ?? ui("Chưa lưu")}
                </p>
                <p>{item.snapshot.description}</p>
                <p>
                  {ui("Nhu cầu B2B ·")}{" "}
                  {businessNeedOptions
                    .filter((need) =>
                      item.snapshot.businessNeeds?.includes(need.key),
                    )
                    .map((need) => need.title)
                    .join(", ") || ui("Chưa phân nhóm")}
                </p>
                <ProductSummary data={item.snapshot}/>
                {item.snapshot.origin && (
                  <p>{ui("Nguồn gốc ·")} {item.snapshot.origin}</p>
                )}
                {item.snapshot.categoryRule && (
                  <p>
                    {ui("Quy tắc danh mục phiên bản")}{" "}
                    {item.snapshot.categoryRule.revision} ·{" "}
                    {item.snapshot.categoryRule.origin_evidence_required
                      ? ui("Cần tài liệu nguồn gốc")
                      : ui("Không bắt buộc tài liệu nguồn gốc")}
                  </p>
                )}
                {item.snapshot.attributes &&
                  Object.entries(item.snapshot.attributes)
                    .filter(([key]) =>
                      item.snapshot.categoryRule?.attributes?.some(
                        (field) => field.key === key,
                      ),
                    )
                    .map(([key, value]) => (
                      <p key={key}>
                        {item.snapshot.categoryRule?.attributes?.find(
                          (field) => field.key === key,
                        )?.label || key}
                        : {value}
                      </p>
                    ))}
                {role === "reviewer" &&
                  Boolean(item.snapshot.originEvidenceIds?.length) && (
                    <OriginReviewFiles submissionId={item.id} />
                  )}
                {role === "reviewer" &&
                  item.status === "pending" &&
                  item.snapshot.image && (
                    <ReviewImage
                      image={item.snapshot.image}
                      alt={item.snapshot.alt || ui("Ảnh sản phẩm chờ duyệt")}
                    />
                  )}
                {item.decision_reason && <p>{ui("Lý do:")} {item.decision_reason}</p>}
                {role === "reviewer" &&
                  caps.listingReview &&
                  item.status === "pending" && (
                    onReviewed ? <ReviewDetails key={item.draft_revision} title={item.snapshot.name || item.id} revision={item.draft_revision} submit={body=>action("/submissions/"+item.id+"/decision",body,true)}/> :
                    <div className="review-actions">
                      <button
                        className="cta"
                        onClick={() =>
                          action(`/submissions/${item.id}/decision`, {
                            revision: item.draft_revision,
                            action: "approved",
                            reason: "Đã đối chiếu hồ sơ",
                          })
                        }
                      >
                        {ui("Duyệt sản phẩm")}
                      </button>
                      <button
                        className="cta"
                        disabled={!reason.trim()}
                        onClick={() =>
                          action(`/submissions/${item.id}/decision`, {
                            revision: item.draft_revision,
                            action: "rejected",
                            reason,
                          })
                        }
                      >
                        {ui("Từ chối sản phẩm")}
                      </button>
                      <button
                        className="cta"
                        disabled={!reason.trim()}
                        onClick={() =>
                          action("/submissions/" + item.id + "/decision", {
                            action: "needs_info",
                            revision: item.draft_revision,
                            reason,
                          })
                        }
                      >
                        {ui("Yêu cầu sửa sản phẩm")}
                      </button>
                    </div>
                  )}
              </article>
            ))}
          </SubmissionHistory>}
          {role === "seller" && hasShop && (
            <>
              {view==="all" ? <>
              <h2 id="review-drafts" tabIndex={-1}>
                {ui("Bản nháp đã lưu trên máy chủ")}
              </h2>
              <div className="ws-toolbar">
                <label>
                  {ui("Tìm theo tên hoặc SKU")}
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <label>
                  {ui("Trạng thái sản phẩm")}
                  <select
                    aria-label={ui("Trạng thái sản phẩm")}
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <option value="">{ui("Tất cả")}</option>
                    {Object.entries(stages).map(([key, text]) => (
                      <option key={key} value={key}>
                        {text}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="cta"
                  onClick={() => void createServerDraft()}
                >
                  {ui("Tạo bản nháp sản phẩm trên máy chủ")}
                </button>
              </div>
              {drafts.length === 0 && <p>{ui("Chưa có bản nháp trên máy chủ.")}</p>}
              <div data-inventory="">
                {drafts.map((item) => {
                  const published = sellerProducts.find(
                    (p) => p.draft_id === item.id,
                  );
                  const state = stage(item, submissions, sellerProducts);
                  const matches = (data: Pick<ProductData, "name" | "sku">) =>
                    [data.name, data.sku].some((v) =>
                      String(v ?? "").toLowerCase().includes(query.trim().toLowerCase()),
                    );
                  const inEditor =
                    (!filter || filter === state) && matches(item.data);
                  const liveState = published?.active ? "live" : "off";
                  const inStore =
                    published &&
                    (!filter || filter === liveState) &&
                    matches(published.product);
                  if (!inEditor && !inStore) return null;
                  const row =
                    inStore && !inEditor ? published.product : item.data;
                  return (
                    <article
                      className="surface review-card ws-product-card"
                      key={item.id}
                    >
                      <h3>{row.name || ui("Bản nháp")}</h3>
                      <p>
                        {row.sku} · {stages[inEditor ? state : liveState]}
                      </p>
                      {published && inEditor && state !== liveState && (
                        <p>
                          {ui(stages[liveState])} · {published.product.name} ·{" "}
                          {published.product.sku} ·{" "}
                          {published.product.price == null
                            ? ui("Chưa lưu giá")
                            : published.product.price.toLocaleString("vi-VN") + " ₫"}
                        </p>
                      )}
                      <div className="review-actions">
                        <button
                          className="cta"
                          onClick={() => openServerDraft(item)}
                        >
                          {ui("Chỉnh sửa bản nháp")}
                        </button>
                        {published && (
                          <button
                            className="cta"
                            onClick={() =>
                              void setAvailability(item.id, !published.active)
                            }
                          >
                            {published.active ? ui("Ngừng bán") : ui("Mở bán lại")}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
              </> : <button type="button" className="cta outline" disabled={saving||uploading} onClick={()=>{
                if(editor&&(saveFailed||conflict||editData!==editor.saved||unsavedStep)&&!confirm("Bản nháp chưa đồng bộ. Trở về danh sách?"))return;
                activeDraft.current="";setEditor(null);setConflict(null);setNotice("");
              }}>{ui("← Danh sách sản phẩm")}</button>}
              {editor && (
                <section
                  id="edit-product"
                  tabIndex={-1}
                  className="surface review-card"
                >
                  <h3>{editor.data.name ? ui("Chỉnh sửa") + " " + editor.data.name : ui("Thêm sản phẩm")}</h3>
                  <label>
                    <input
                      type="checkbox"
                      checked={simple}
                      disabled={simpleSaving}
                      onChange={(e) =>
                        void setSimple(e.target.checked).catch((e) =>
                          setNotice(e.message),
                        )
                      }
                    />
                    Chế độ đơn giản · chỉ hiển thị bước đang làm
                  </label>
                  <nav className="review-actions" aria-label={ui("Các bước nháp")}>
                    {draftSteps.map((label, i) => (
                      <button
                        key={label}
                        type="button"
                        aria-current={
                          currentStep === i + 1 ? "step" : undefined
                        }
                        onClick={() => activateStep(i + 1)}
                      >
                        {i + 1}. {ui(label)}
                      </button>
                    ))}
                  </nav>
                  <a
                    href={
                      "/seller?" +
                      new URLSearchParams({
                        section: "helper",
                        ...(shopId ? { shopId } : {}),
                      }).toString()
                    }
                  >
                    {ui("Mời và quản lý người hỗ trợ")}
                  </a>
                  <p>
                    {ui("Bước")} {currentStep} · {draftSteps[currentStep - 1]}
                  </p>
                  <p role="status">
                    {saving
                      ? ui("Đang lưu…")
                      : saveFailed || conflict
                        ? ui("Chưa lưu")
                        : !unsavedStep && editData === editor.saved
                          ? ui("Đã lưu trên máy chủ")
                          : ui("Có thay đổi chưa lưu")}
                  </p>
                  {saveFailed && (
                    <button
                      type="button"
                      onClick={() => {
                        saveNow.current = true;
                        setSaveFailed(false);
                      }}
                    >
                      {ui("Thử lưu lại")}
                    </button>
                  )}
                  {conflict && (
                    <div role="alert">
                      <p>
                        Bản lưu trên máy chủ khác với thay đổi của bạn. Đối
                        chiếu hai bản trước khi chọn nội dung cần giữ.
                      </p>
                      <h4>{ui("Thay đổi của bạn")}</h4>
                      <pre>{JSON.stringify(editor.data, null, 2)}</pre>
                      <h4>{ui("Bản trên máy chủ")}</h4>
                      <pre>{JSON.stringify(conflict.data, null, 2)}</pre>
                      <div className="review-actions">
                        <button
                          type="button"
                          onClick={() => {
                            setEditor({
                              ...conflict,
                              saved: JSON.stringify(conflict.data),
                            });
                            setConflict(null);
                            setNotice("");
                          }}
                        >
                          {ui("Dùng bản trên máy chủ")}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditor({
                              ...editor,
                              revision: conflict.revision,
                              editor_step: conflict.editor_step,
                              saved: JSON.stringify(conflict.data),
                            });
                            setConflict(null);
                            setSaveFailed(
                              editData !== JSON.stringify(conflict.data) ||
                                currentStep !== conflict.editor_step,
                            );
                            setNotice("Bấm Lưu bản nháp để xác nhận thay đổi.");
                          }}
                        >
                          {ui("Giữ bản của tôi để lưu lại")}
                        </button>
                      </div>
                    </div>
                  )}

                  <fieldset
                    className="review-card"
                    id="draft-step-1"
                    hidden={simple && currentStep !== 1}
                    onFocus={() => activateStep(1)}
                    tabIndex={-1}
                    style={{ minWidth: 0 }}
                  >
                    <legend>{ui("1. Thông tin sản phẩm")}</legend>
                    <label>
                      {ui("Tên sản phẩm")}
                      <input
                        value={editor.data.name}
                        onChange={(event) =>
                          setEditor({
                            ...editor,
                            data: {
                              ...editor.data,
                              name: event.target.value,
                            },
                          })
                        }
                      />
                    </label>
                    <label>
                      {ui("Mô tả")}
                      <textarea
                        value={editor.data.description}
                        onChange={(event) =>
                          setEditor({
                            ...editor,
                            data: {
                              ...editor.data,
                              description: event.target.value,
                            },
                          })
                        }
                      />
                    </label>
                    <label>
                      {ui("Nguồn gốc sản phẩm")}
                      <input
                        value={editor.data.origin || ""}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            data: { ...editor.data, origin: e.target.value },
                          })
                        }
                      />
                    </label>
                    <label>
                      {ui("Danh mục")}
                      <select
                        aria-label={ui("Danh mục")}
                        value={editor.data.category}
                        onChange={(event) =>
                          setEditor({
                            ...editor,
                            data: {
                              ...editor.data,
                              category: event.target.value,
                              attributes: {},
                            },
                          })
                        }
                      >
                        <option value="">{ui("Chọn danh mục")} </option>
                        {categories.map((rule) => (
                          <option key={rule.name} value={rule.name}>
                            {ui(rule.name)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <fieldset className="ws-business-needs">
                      <legend>{ui("Nhu cầu mua hàng B2B")}</legend>
                      <p>
                        Chọn các nhu cầu phù hợp. Một sản phẩm có thể thuộc
                        nhiều nhóm; thông tin được công bố cùng phiên bản đã
                        duyệt.
                      </p>
                      {businessNeedOptions.map((need) => (
                        <label key={need.key}>
                          <input
                            type="checkbox"
                            checked={(editor.data.businessNeeds ?? []).includes(
                              need.key,
                            )}
                            onChange={(event) =>
                              setEditor({
                                ...editor,
                                data: {
                                  ...editor.data,
                                  businessNeeds: event.target.checked
                                    ? [
                                        ...(editor.data.businessNeeds ?? []),
                                        need.key,
                                      ]
                                    : (editor.data.businessNeeds ?? []).filter(
                                        (key) => key !== need.key,
                                      ),
                                },
                              })
                            }
                          />
                          {need.title}
                        </label>
                      ))}
                    </fieldset>
                    {categories
                      .find((rule) => rule.name === editor.data.category)
                      ?.attributes.map((field) => (
                        <label key={field.key}>
                          {ui(field.label)}
                          {field.required ? " *" : ""}
                          <input
                            value={editor.data.attributes?.[field.key] || ""}
                            onChange={(event) =>
                              setEditor({
                                ...editor,
                                data: {
                                  ...editor.data,
                                  attributes: {
                                    ...(editor.data.attributes || {}),
                                    [field.key]: event.target.value,
                                  },
                                },
                              })
                            }
                          />
                        </label>
                      ))}
                    {Object.entries(editor.data.attributes || {})
                      .filter(
                        ([key]) =>
                          !categories
                            .find((rule) => rule.name === editor.data.category)
                            ?.attributes.some((field) => field.key === key),
                      )
                      .map(([key, value]) => (
                        <p key={key}>
                          {ui("Thuộc tính cũ")} {key}: {value}{" "}
                          <button
                            type="button"
                            onClick={() => {
                              const attributes = {
                                ...(editor.data.attributes || {}),
                              };
                              delete attributes[key];
                              setEditor({
                                ...editor,
                                data: { ...editor.data, attributes },
                              });
                            }}
                          >
                            {ui("Xóa thuộc tính cũ")}
                          </button>
                        </p>
                      ))}
                    {categories.find(
                      (rule) => rule.name === editor.data.category,
                    )?.origin_evidence_required && (
                      <p>Cần tài liệu nguồn gốc theo quy tắc để gửi duyệt.</p>
                    )}
                    <label>
                      Tài liệu nguồn gốc (ảnh hoặc PDF, tối đa 2 MB)
                      <FilePicker
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        disabled={uploading}
                        onChange={(event) => {
                          void uploadOrigin(event.target.files?.[0]);
                          event.target.value = "";
                        }}
                      />
                    </label>
                    {originFiles.map((file) => (
                      <label key={file.id}>
                        <input
                          type="checkbox"
                          checked={(
                            editor.data.originEvidenceIds || []
                          ).includes(file.id)}
                          onChange={(event) =>
                            setEditor({
                              ...editor,
                              data: {
                                ...editor.data,
                                originEvidenceIds: event.target.checked
                                  ? [
                                      ...(editor.data.originEvidenceIds || []),
                                      file.id,
                                    ]
                                  : (
                                      editor.data.originEvidenceIds || []
                                    ).filter((id) => id !== file.id),
                              },
                            })
                          }
                        />{" "}
                        {ui("Đính kèm")} {file.filename}
                      </label>
                    ))}
                    <button
                      type="button"
                      className="cta outline"
                      onClick={() => goStep(2)}
                    >
                      {ui("Tiếp theo · Ảnh sản phẩm")}
                    </button>
                  </fieldset>
                  <fieldset
                    style={{ minWidth: 0 }}
                    className="review-card"
                    id="draft-step-2"
                    hidden={simple && currentStep !== 2}
                    onFocus={() => activateStep(2)}
                    tabIndex={-1}
                  >
                    <legend>{ui("2. Ảnh sản phẩm")}</legend>
                    <GalleryEditor data={editor.data} busy={uploading} upload={uploadDraftImage} update={patch=>setEditor(prev=>prev&&({...prev,data:{...prev.data,...patch}}))}/>
                    <p>Ảnh sản phẩm được lưu riêng tư trong bản nháp.</p>
                    <button
                      type="button"
                      className="cta outline"
                      onClick={() => goStep(3)}
                    >
                      {ui("Tiếp theo · Giá và tồn kho")}
                    </button>
                  </fieldset>
                  <fieldset
                    style={{ minWidth: 0 }}
                    className="review-card"
                    id="draft-step-3"
                    hidden={simple && currentStep !== 3}
                    onFocus={() => activateStep(3)}
                    tabIndex={-1}
                  >
                    <legend>{ui("3. Giá và tồn kho")}</legend>
                    <label>
                      SKU
                      <input
                        readOnly={!!editor.skus?.length}
                        value={editor.data.sku || ""}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            data: { ...editor.data, sku: e.target.value },
                          })
                        }
                      />
                    </label>
                    {(
                      [
                        ["price", "Giá bán"],
                        ["stock", "Tồn kho"],
                        ["madeToOrderCapacity", "Khả năng làm theo đơn"],
                      ] as const
                    ).map(([field, label]) => (
                      <label key={field}>
                        {ui(label)}
                        <input
                          type="number"
                          min={field === "price" ? 1000 : 0}
                          step={1}
                          value={editor.data[field]}
                          onChange={(event) =>
                            setEditor({
                              ...editor,
                              data: {
                                ...editor.data,
                                [field]: Number(event.target.value),
                              },
                            })
                          }
                        />
                      </label>
                    ))}
                    <VariantEditor data={editor.data} busy={saving||uploading} stock={stock} skus={editor.skus??[]} update={patch=>setEditor(prev=>prev&&({...prev,data:{...prev.data,...patch}}))}/>
                    <button
                      type="button"
                      className="cta outline"
                      onClick={() => goStep(4)}
                    >
                      {ui("Tiếp theo · Rà soát")}
                    </button>
                  </fieldset>
                  <fieldset
                    style={{ minWidth: 0 }}
                    className="review-card"
                    id="draft-step-4"
                    hidden={simple && currentStep !== 4}
                    onFocus={() => activateStep(4)}
                    tabIndex={-1}
                  >
                    <legend>{ui("4. Rà soát")}</legend>
                    {editor.assistance_pending && (
                      <div>
                        <p>
                          Nháp đã có thay đổi từ người hỗ trợ. Đọc toàn bộ nội
                          dung trước khi xác nhận.
                        </p>
                        <button
                          disabled={
                            saving ||
                            !!conflict ||
                            saveFailed ||
                            editData !== editor.saved ||
                            !!unsavedStep
                          }
                          onClick={() => {
                            if (mutating.current) return;
                            mutating.current = true;
                            const targetId = editor.id;
                            void sellerToolsRequest(
                              "/drafts/" + targetId + "/owner-review",
                              {
                                method: "POST",
                                body: JSON.stringify({
                                  revision: editor.revision,
                                }),
                              },
                            )
                              .then(async () => {
                                const rows =
                                  await workspaceRequest<ServerDraft[]>(
                                    "/drafts",
                                  );
                                setDrafts(rows);
                                if (activeDraft.current !== targetId) return;
                                const fresh = rows.find(
                                  (d) => d.id === targetId,
                                );
                                if (fresh)
                                  setEditor({
                                    ...fresh,
                                    step: 4,
                                    saved: JSON.stringify(fresh.data),
                                  });
                                setNotice("Đã rà soát đúng phiên bản hỗ trợ.");
                              })
                              .catch((e) => setNotice(e.message))
                              .finally(() => {
                                mutating.current = false;
                              });
                          }}
                        >
                          Tôi đã rà soát thay đổi của người hỗ trợ
                        </button>
                      </div>
                    )}
                    {Object.entries(editor.data.attributes || {}).map(
                      ([key, value]) => (
                        <p key={key}>
                          {categories
                            .find((c) => c.name === editor.data.category)
                            ?.attributes.find((a) => a.key === key)?.label ||
                            key}{" "}
                          · {value}
                        </p>
                      ),
                    )}
                    <p>
                      {ui("Nhu cầu B2B ·")}{" "}
                      {businessNeedOptions
                        .filter((need) =>
                          editor.data.businessNeeds?.includes(need.key),
                        )
                        .map((need) => need.title)
                        .join(", ") || ui("Chưa phân nhóm")}
                    </p>
                    <p>
                      {ui("Chứng từ riêng tư ·")}{" "}
                      {editor.data.originEvidenceIds?.length || 0}
                    </p>
                    <p>
                      {editor.data.name} · {ui(editor.data.category)} ·{" "}
                      {editor.data.description}
                    </p>
                    <p>
                      {editor.data.origin} · {editor.data.alt} · SKU{" "}
                      {editor.data.sku}
                    </p>
                    <p>
                      {editor.data.price?.toLocaleString("vi-VN") ?? "—"} {ui("đ · Có sẵn")}{" "}
                      {editor.data.stock} {ui("· Làm theo đơn")}{" "}
                      {editor.data.madeToOrderCapacity}
                    </p>
                  </fieldset>
                  <dialog
                    ref={preview}
                    aria-labelledby="preview-title"
                    className="draft-preview"
                  >
                    <h2 id="preview-title">{ui("Xem trước bản gửi duyệt")}</h2>
                    <h3>{editor.data.name}</h3>
                    <ProductSummary data={editor.data}/>
                    {editor.data.image && (
                      <ReviewImage
                        image={editor.data.image}
                        alt={editor.data.alt}
                        mode="draft"
                      />
                    )}
                    <p>{ui("Mô tả ảnh ·")} {editor.data.alt}</p>
                    <p>{editor.data.description}</p>
                    <p>
                      {ui(editor.data.category)} · SKU {editor.data.sku}
                    </p>
                    <p>
                      {editor.data.price?.toLocaleString("vi-VN") ?? "—"} {ui("₫ · Có sẵn")}{" "}
                      {editor.data.stock} {ui("· Làm theo đơn")}{" "}
                      {editor.data.madeToOrderCapacity}
                    </p>
                    {Object.entries(editor.data.attributes || {}).map(
                      ([key, value]) => (
                        <p key={key}>
                          {categories
                            .find((c) => c.name === editor.data.category)
                            ?.attributes.find((a) => a.key === key)?.label ||
                            key}{" "}
                          · {value}
                        </p>
                      ),
                    )}
                    <p>{ui("Nguồn gốc ·")} {editor.data.origin || "Chưa khai"}</p>
                    <p>
                      {ui("Nhu cầu B2B ·")}{" "}
                      {businessNeedOptions
                        .filter((need) =>
                          editor.data.businessNeeds?.includes(need.key),
                        )
                        .map((need) => need.title)
                        .join(", ") || ui("Chưa phân nhóm")}
                    </p>
                    <p>
                      {ui("Chứng từ riêng tư ·")}{" "}
                      {originFiles
                        .filter((f) =>
                          editor.data.originEvidenceIds?.includes(f.id),
                        )
                        .map((f) => f.filename)
                        .join(", ") || ui("Không có")}
                    </p>
                    <div className="review-actions">
                      <button
                        className="cta outline"
                        onClick={() => preview.current?.close()}
                      >
                        {ui("Quay lại chỉnh sửa")}
                      </button>
                      <button
                        className="cta"
                        disabled={
                          saving ||
                          !!unsavedStep ||
                          !!conflict ||
                          saveFailed ||
                          !!editor.assistance_pending ||
                          editData !== editor.saved
                        }
                        onClick={() => {
                          preview.current?.close();
                          void action("/drafts/" + editor.id + "/submit", {
                            revision: editor.revision,
                          });
                        }}
                      >
                        {ui("Xác nhận gửi duyệt")}
                      </button>
                    </div>
                  </dialog>
                  <a
                    href={`/support?draft=${encodeURIComponent(editor.id)}&step=${encodeURIComponent(draftSteps[currentStep - 1])}`}
                  >
                    {ui("Yêu cầu hỗ trợ bản nháp này")}
                  </a>
                  <div className="review-actions">
                    <button
                      className="cta"
                      type="button"
                      disabled={
                        saving ||
                        Boolean(conflict) ||
                        (!unsavedStep && editData === editor.saved)
                      }
                      onClick={() => {
                        setSaveFailed(false);
                        saveNow.current = true;
                        setSaveNonce((value) => value + 1);
                      }}
                    >
                      {ui("Lưu bản nháp")}
                    </button>
                    <button
                      className="cta"
                      disabled={
                        saving ||
                        uploading ||
                        Boolean(conflict) ||
                        Boolean(unsavedStep) ||
                        editData !== editor.saved
                      }
                      onClick={() => void submitEditor()}
                    >
                      {ui("Gửi phiên bản đã lưu để duyệt")}
                    </button>
                    {editor.skus?.length ? <button className="cta" onClick={()=>void stock(editor.data.sku,editor.data.stock)}>{ui("Cập nhật tồn kho SKU chính")}</button>:null}
                  </div>
                </section>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
