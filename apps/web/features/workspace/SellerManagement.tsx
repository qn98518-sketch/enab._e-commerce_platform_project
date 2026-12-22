"use client";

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
} from "@enab/shared/workspace";
import { currentAccount } from "@/lib/auth/session";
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

type RegistrationFields = {
  representative?: string;
  registration?: string;
  scope?: string;
  expires?: string;
  priority?: boolean;
};
function SubjectFields({
  type,
  value,
  set,
}: {
  type: string;
  value: RegistrationFields;
  set: (value: RegistrationFields) => void;
}) {
  return type === "individual" ? (
    <p>Cá nhân cần tài liệu danh tính và quyền bán.</p>
  ) : (
    <>
      {" "}
      {type === "organization" && (
        <>
          <label>
            Mã tổ chức
            <input
              value={value.registration || ""}
              onChange={(e) => set({ ...value, registration: e.target.value })}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={!!value.priority}
              onChange={(e) => set({ ...value, priority: e.target.checked })}
            />
            Đề nghị xét ưu tiên riêng
          </label>
        </>
      )}
      <label>
        Người đại diện
        <input
          value={value.representative || ""}
          onChange={(e) => set({ ...value, representative: e.target.value })}
        />
      </label>
      <label>
        Phạm vi đại diện
        <select
          value={value.scope || ""}
          onChange={(e) => set({ ...value, scope: e.target.value })}
        >
          <option value="">Chọn phạm vi</option>
          <option value="sell">Được bán hàng</option>
          <option value="view">Chỉ xem</option>
        </select>
      </label>
      <label>
        Ủy quyền đến ngày
        <input
          type="date"
          value={value.expires || ""}
          onChange={(e) => set({ ...value, expires: e.target.value })}
        />
      </label>
    </>
  );
}
function SubmissionHistory({
  collapsed,
  count,
  children,
}: {
  collapsed: boolean;
  count: number;
  children: ReactNode;
}) {
  return collapsed ? (
    <details className="submission-history">
      <summary>Lịch sử gửi duyệt ({count})</summary>
      {children}
    </details>
  ) : (
    <>{children}</>
  );
}

type Application = {
  seller_id: string;
  id: string;
  seller_type: string;
  status: string;
  revision: number;
  priority_status?: string;
  priority_reason?: string;
  details: RegistrationFields & { name?: string; description?: string };
  decision_reason?: string;
};
type Submission = {
  draft_id: string;
  draft_revision: number;
  id: string;
  status: string;
  snapshot: {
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
type ProductData = {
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
type ServerDraft = {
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
      <h4>Tài liệu nguồn gốc riêng tư</h4>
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
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
type ShopData = {
  name: string;
  introduction: string;
  contact: string;
  shippingPolicy: string;
  returnPolicy: string;
  logo: string;
  banner: string;
};
type ShopProfile = {
  pending_revision: number | null;
  revision: number;
  draft: ShopData;
  published: ShopData;
  pending: ShopData | null;
  decision_reason: string | null;
};
type Payout = { masked_label: string; updated_at: string };
type SellerProduct = {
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

function ApplicationEditor({
  application,
  onSaved,
}: {
  application: Application;
  onSaved: () => Promise<void>;
}) {
  const [fields, setFields] = useState<RegistrationFields>(application.details);
  const [name, setName] = useState(application.details.name || "");
  const [description, setDescription] = useState(
    application.details.description || "",
  );
  const [sellerType, setSellerType] = useState(application.seller_type);
  const [error, setError] = useState("");
  useEffect(() => {
    setName(application.details.name || "");
    setDescription(application.details.description || "");
    setSellerType(application.seller_type);
  }, [application.id, application.revision]);
  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      await workspaceRequest(`/seller-applications/${application.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...fields,
          sellerType,
          name,
          description,
          revision: application.revision,
        }),
      });
      setError("");
      await onSaved();
    } catch {
      setError(
        "Chưa lưu được hồ sơ. Tải lại nếu hồ sơ đã thay đổi ở nơi khác.",
      );
    }
  }
  return (
    <form onSubmit={save} className="review-card">
      <h4>Chỉnh sửa hồ sơ</h4>
      <label>
        Tên người bán
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          maxLength={200}
        />
      </label>
      <label>
        Loại người bán
        <select
          value={sellerType}
          onChange={(event) => setSellerType(event.target.value)}
        >
          <option value="individual">Cá nhân</option>
          <option value="representative">Người đại diện</option>
          <option value="organization">Tổ chức</option>
        </select>
      </label>
      <SubjectFields type={sellerType} value={fields} set={setFields} />
      <label>
        Thông tin bổ sung
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={2000}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="cta">Lưu thay đổi hồ sơ</button>
    </form>
  );
}

function ApplicationHistory({
  id,
  revision,
}: {
  id: string;
  revision: number;
}) {
  const [events, setEvents] = useState<
    {
      id: string;
      kind: string;
      created_at: string;
      details: {
        reason?: string;
        revision?: number;
        previousRevision?: number;
        details?: { name?: string };
      };
    }[]
  >([]);
  useEffect(() => {
    void workspaceRequest<typeof events>(`/seller-applications/${id}/events`)
      .then(setEvents)
      .catch(() => {});
  }, [id, revision]);
  return (
    <details>
      <summary>Lịch sử hồ sơ</summary>
      <ol>
        {events.map((event) => (
          <li key={event.id}>
            {statusLabel[event.kind] ||
              (event.kind === "submitted"
                ? "Đã gửi"
                : event.kind === "appealed"
                  ? "Đã khiếu nại"
                  : event.kind)}{" "}
            ·{" "}
            <time dateTime={event.created_at}>
              {new Date(event.created_at).toLocaleString("vi-VN")}
            </time>
            {event.details.previousRevision && (
              <>
                {" "}
                · Từ bản {event.details.previousRevision}{" "}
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
      <h4>Tài liệu hồ sơ</h4>
      <p>Chỉ tải tài liệu cần thiết cho hồ sơ.</p>
      {role === "seller" &&
        ["draft", "needs_info", "rejected"].includes(application.status) && (
          <>
            <p>Lưu thay đổi trước khi tải. Tệp gắn với thông tin đã lưu.</p>
            <label>
              Loại bằng chứng
              <select
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
              >
                <option value="identity">Danh tính và quyền bán</option>
                <option value="authority">Giấy ủy quyền</option>
                <option value="priority">Tài liệu ưu tiên</option>
              </select>
            </label>
            <label>
              Thêm tệp ảnh hoặc PDF (tối đa 2 MB)
              <input
                type="file"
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
              ? "Ưu tiên"
              : file.purpose === "authority"
                ? "Ủy quyền"
                : "Danh tính và quyền bán"}
            {file.current ? "" : " (thông tin cũ)"}{" "}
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
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export default function SellerManagement({
  role,
  focus,
  caps,
  view = "all",
  applicationId,
  shopId,
}: {
  role: WorkspaceRole;
  focus?: string | null;
  view?: "all" | "products" | "shop" | "onboarding";
  applicationId?: string;
  shopId?: string;
  caps: WorkspaceCapabilities & { payoutConfigured: boolean };
}) {
  const {
    simple,
    setSimple,
    busy: simpleSaving,
  } = useSellerSimple(role === "seller");
  const workspaceRoot = useRef<HTMLElement>(null);
  const applicationKey = useRef(crypto.randomUUID());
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
  const [name, setName] = useState("");
  const [fields, setFields] = useState<RegistrationFields>({});
  const [sellerType, setSellerType] = useState("individual");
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
      }>("/bootstrap?mode=" + (role === "reviewer" ? "review" : "seller"));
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
  useEffect(() => {
    if (editor)
      void workspaceRequest<Evidence[]>(`/drafts/${editor.id}/origin-evidence`)
        .then(setOriginFiles)
        .catch(() => setOriginFiles([]));
    else setOriginFiles([]);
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
            items.map((item) => (item.id === current.id ? next : item)),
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
          items.map((d) => (d.id === updated.id ? updated : d)),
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
  async function action(path: string, body: unknown) {
    try {
      await workspaceRequest(path, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setNotice("");
      setReason("");
      await load();
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Không thể thực hiện. Vui lòng thử lại.",
      );
    }
  }
  async function create(event: FormEvent) {
    event.preventDefault();
    try {
      await workspaceRequest("/seller-applications", {
        method: "POST",
        body: JSON.stringify({
          requestKey: applicationKey.current,
          ...fields,
          name,
          sellerType,
          description: "",
        }),
      });
      applicationKey.current = crypto.randomUUID();
      setName("");
      setFields({});
      await load();
    } catch {
      setNotice("Không thể tạo hồ sơ. Vui lòng thử lại.");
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
    if (!shopProfile || !shopForm) return;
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
    }
  }
  async function savePayout(event: FormEvent) {
    event.preventDefault();
    try {
      const saved = await workspaceRequest<Payout>("/payout-settings", {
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
    }
  }
  function openServerDraft(item: ServerDraft) {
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
      setDrafts((previous) => [created, ...previous]);
      openServerDraft(created);
      setNotice("Đã tạo bản nháp trên máy chủ.");
    } catch {
      setNotice("Chưa tạo được bản nháp. Kiểm tra API và thử lại.");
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
          ? { ...prev, data: { ...prev.data, image: uploaded.image } }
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
  async function submitEditor() {
    if (!goStep(4)) return;
    if (!editor) return;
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
        <h1>Khu vực </h1>
        <p>Đăng nhập bằng vai trò người bán hoặc người duyệt để tiếp tục.</p>
      </section>
    );
  if (!initialized)
    return (
      <section className="lam-workspace">
        <h1>
          {view === "products"
            ? "Quản lý sản phẩm"
            : view === "shop"
              ? "Quản lý gian hàng"
              : view === "onboarding"
                ? "Hồ sơ bán hàng"
                : "Hồ sơ và sản phẩm"}
        </h1>
        {loading ? (
          <p role="status">Đang tải dữ liệu gian hàng…</p>
        ) : (
          <div role="alert">
            <p>{loadError || "Chưa tải được dữ liệu."}</p>
            <button type="button" className="cta" onClick={() => void load()}>
              Thử lại
            </button>
          </div>
        )}
      </section>
    );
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
      <h1>
        {view === "products"
          ? "Quản lý sản phẩm"
          : view === "shop"
            ? "Quản lý gian hàng"
            : view === "onboarding"
              ? "Hồ sơ bán hàng"
              : role === "reviewer"
                ? "Duyệt hồ sơ và sản phẩm"
                : "Hồ sơ và sản phẩm đã gửi"}
      </h1>
      <p>
        Hồ sơ, bản nháp và kết quả được lưu theo tài khoản và quyền của bạn.
      </p>
      {notice && <p role="alert">{notice}</p>}
      {loadError && (
        <div role="alert">
          <p>{loadError}</p>
          <button type="button" className="cta" onClick={() => void load()}>
            Tải lại dữ liệu
          </button>
        </div>
      )}
      {loading && <p role="status">Đang cập nhật dữ liệu…</p>}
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
        <>
          <section className="surface review-card">
            <h2>Trước khi đăng ký bán</h2>
            <p>
              Đăng nhập, xem điều kiện và cung cấp hồ sơ theo đúng chủ thể. Sau
              khi được duyệt và kích hoạt, bạn có thể quản lý gian hàng, đăng
              sản phẩm và nhận tin nhắn.
            </p>
            <ul>
              <li>Cá nhân cung cấp danh tính và quyền bán.</li>
              <li>
                Người đại diện bổ sung giấy ủy quyền bán còn hạn, ghi đúng người
                và chủ thể.
              </li>
              <li>
                Tổ chức khai thêm mã tổ chức. Nếu đề nghị ưu tiên, nộp tài liệu
                riêng để xét độc lập.
              </li>
            </ul>
            <a href="/support">Hỗ trợ đăng ký bán</a>
          </section>
          <form className="surface review-card" onSubmit={create}>
            <h2>Tạo hồ sơ người bán</h2>
            <p>
              Tài liệu được giữ riêng tư, chỉ người nộp và người xét duyệt có
              thẩm quyền được xem.
            </p>
            <label>
              Tên người bán{" "}
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={200}
              />
            </label>
            <label>
              Loại người bán{" "}
              <select
                value={sellerType}
                onChange={(event) => setSellerType(event.target.value)}
              >
                <option value="individual">Cá nhân</option>
                <option value="representative">Người đại diện</option>
                <option value="organization">Tổ chức</option>
              </select>
            </label>
            <SubjectFields type={sellerType} value={fields} set={setFields} />
            <button className="cta" type="submit">
              Tạo bản nháp hồ sơ
            </button>
          </form>
        </>
      )}
      {role === "reviewer" && (
        <label className="review-reason">
          Lý do khi yêu cầu bổ sung hoặc từ chối{" "}
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
      )}
      {role === "reviewer" && caps.applicationReview && shopProfile && (
        <section className="surface review-card">
          <h2>Quyền bán của gian hàng đang chọn</h2>
          <p>Trạng thái: {statusLabel[shopStatus] || shopStatus}</p>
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
                {label}
              </button>
            ))}
          </div>
        </section>
      )}
      {role === "seller" &&
        (view === "all" || view === "shop") &&
        shopProfile &&
        shopForm && (
          <form
            className="surface review-card"
            onSubmit={saveShop}
            id="review-shop"
            tabIndex={-1}
          >
            <h2>Hồ sơ gian hàng</h2>
            <p>Quyền bán · {statusLabel[shopStatus] || shopStatus}</p>
            <p>
              Bản xem trước riêng tư. Nội dung mới chỉ công khai sau khi được
              duyệt và phải phù hợp chính sách nền tảng.
            </p>
            {shopProfile.decision_reason && (
              <p>Lý do từ người duyệt: {shopProfile.decision_reason}</p>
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
                Lưu hồ sơ gian hàng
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
                  ? "Đang chờ duyệt"
                  : "Gửi hồ sơ gian hàng để duyệt"}
              </button>
            </div>
          </form>
        )}
      {role === "reviewer" &&
        caps.applicationReview &&
        shopProfile?.pending && (
          <section className="surface review-card">
            <h2>Hồ sơ gian hàng đang chờ duyệt</h2>
            <h3>{shopProfile.pending.name}</h3>
            <p>{shopProfile.pending.introduction}</p>
            <p>Liên hệ: {shopProfile.pending.contact}</p>
            <p>Vận chuyển: {shopProfile.pending.shippingPolicy}</p>
            <p>Đổi trả: {shopProfile.pending.returnPolicy}</p>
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
                Duyệt hồ sơ gian hàng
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
                Từ chối hồ sơ gian hàng
              </button>
            </div>
          </section>
        )}
      {role === "seller" &&
        (view === "all" || view === "shop") &&
        hasShop &&
        caps.payoutConfigured && (
          <form
            className="surface review-card"
            id="review-payout"
            tabIndex={-1}
            onSubmit={savePayout}
          >
            <h2>Thông tin nhận tiền</h2>
            <p>
              Cần xác thực lại bằng mật khẩu hiện tại. Thông tin được mã hóa và
              chưa được xác minh với ngân hàng.
            </p>
            {payout && <p>Đã lưu: {payout.masked_label}</p>}
            <label>
              Tên ngân hàng
              <input
                value={bank}
                onChange={(event) => setBank(event.target.value)}
                required
                maxLength={100}
              />
            </label>
            <label>
              Số tài khoản
              <input
                value={accountNumber}
                onChange={(event) => setAccountNumber(event.target.value)}
                required
                inputMode="numeric"
                pattern="[0-9]{6,30}"
              />
            </label>
            <label>
              Mật khẩu hiện tại
              <input
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <button className="cta" type="submit">
              Lưu thông tin nhận tiền
            </button>
          </form>
        )}
      {(view === "all" || view === "onboarding") && (
        <>
          <h2>Hồ sơ người bán</h2>
          {applications.length === 0 && <p>Chưa có hồ sơ.</p>}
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
                <h3>{item.details.name || "Hồ sơ "}</h3>
                <p>Trạng thái: {statusLabel[item.status] || item.status}</p>
                <p>
                  Mã hồ sơ {item.id} · Bản {item.revision} · Người nộp{" "}
                  {item.seller_id}
                </p>
                <p>
                  {item.seller_type === "organization"
                    ? "Tổ chức " + (item.details.registration || "")
                    : item.seller_type === "individual"
                      ? "Cá nhân"
                      : "Người đại diện"}{" "}
                  {item.details.representative}{" "}
                  {item.details.scope === "sell" ? "· Được bán hàng" : " "}{" "}
                  {item.details.expires}
                </p>
                {item.priority_status && (
                  <div>
                    <p>
                      Xét ưu tiên riêng · {statusLabel[item.priority_status]}{" "}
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
                                ? "Chấp thuận ưu tiên"
                                : "Từ chối ưu tiên"}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                )}
                {item.details.description && <p>{item.details.description}</p>}
                {item.decision_reason && <p>Lý do: {item.decision_reason}</p>}
                <ApplicationHistory
                  key={item.priority_status}
                  id={item.id}
                  revision={item.revision}
                />
                <ApplicationEvidence
                  key={item.revision}
                  application={item}
                  role={role}
                />
                {role === "seller" &&
                  ["draft", "needs_info", "rejected"].includes(item.status) && (
                    <ApplicationEditor application={item} onSaved={load} />
                  )}
                {role === "seller" &&
                  ["draft", "needs_info", "rejected"].includes(item.status) && (
                    <button
                      className="cta"
                      onClick={() => void submitApplication(item)}
                    >
                      Gửi hồ sơ để duyệt
                    </button>
                  )}
                {role === "seller" && item.status === "rejected" && (
                  <>
                    <label>
                      Lý do khiếu nại{" "}
                      <textarea
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                      />
                    </label>
                    <button
                      className="cta"
                      disabled={!reason.trim()}
                      onClick={() =>
                        action(`/seller-applications/${item.id}/appeal`, {
                          revision: item.revision,
                          reason,
                        })
                      }
                    >
                      Gửi khiếu nại
                    </button>
                  </>
                )}
                {role === "reviewer" &&
                  ["pending", "appealed"].includes(item.status) && (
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
                        Duyệt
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
                        Yêu cầu bổ sung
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
                        Từ chối
                      </button>
                    </div>
                  )}
              </article>
            ))}
        </>
      )}
      {(view === "all" || view === "products") && (
        <>
          <SubmissionHistory
            collapsed={role === "seller" && view === "products"}
            count={submissions.length}
          >
            <h2>Sản phẩm đã gửi</h2>
            {submissions.length === 0 && <p>Chưa có sản phẩm gửi duyệt.</p>}
            {submissions.map((item) => (
              <article
                id={"review-submission-" + item.id}
                tabIndex={-1}
                className="surface review-card"
                key={item.id}
              >
                <h3>{item.snapshot.name || "Sản phẩm"}</h3>
                <p>Trạng thái: {statusLabel[item.status] || item.status}</p>
                <p>
                  Danh mục: {item.snapshot.category || "Chưa lưu"} · SKU:{" "}
                  {item.snapshot.sku || "Chưa lưu"} · Giá:{" "}
                  {item.snapshot.price === undefined
                    ? "Chưa lưu"
                    : item.snapshot.price.toLocaleString("vi-VN") + " ₫"}{" "}
                  · Tồn kho: {item.snapshot.stock ?? "Chưa lưu"}
                </p>
                <p>{item.snapshot.description}</p>
                <p>
                  Nhu cầu B2B ·{" "}
                  {businessNeedOptions
                    .filter((need) =>
                      item.snapshot.businessNeeds?.includes(need.key),
                    )
                    .map((need) => need.title)
                    .join(", ") || "Chưa phân nhóm"}
                </p>
                {item.snapshot.origin && (
                  <p>Nguồn gốc · {item.snapshot.origin}</p>
                )}
                {item.snapshot.categoryRule && (
                  <p>
                    Quy tắc danh mục phiên bản{" "}
                    {item.snapshot.categoryRule.revision} ·{" "}
                    {item.snapshot.categoryRule.origin_evidence_required
                      ? "Cần tài liệu nguồn gốc"
                      : "Không bắt buộc tài liệu nguồn gốc"}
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
                      alt={item.snapshot.alt || "Ảnh sản phẩm chờ duyệt"}
                    />
                  )}
                {item.decision_reason && <p>Lý do: {item.decision_reason}</p>}
                {role === "reviewer" &&
                  caps.listingReview &&
                  item.status === "pending" && (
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
                        Duyệt sản phẩm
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
                        Từ chối sản phẩm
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
                        Yêu cầu sửa sản phẩm
                      </button>
                    </div>
                  )}
              </article>
            ))}
          </SubmissionHistory>
          {role === "seller" && hasShop && (
            <>
              <h2 id="review-drafts" tabIndex={-1}>
                Bản nháp đã lưu trên máy chủ
              </h2>
              <button className="cta" onClick={() => void createServerDraft()}>
                Tạo bản nháp sản phẩm trên máy chủ
              </button>
              {drafts.length === 0 && <p>Chưa có bản nháp trên máy chủ.</p>}
              <label>
                Tìm theo tên hoặc SKU
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <label>
                Trạng thái sản phẩm
                <select
                  aria-label="Trạng thái sản phẩm"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="">Tất cả</option>
                  {Object.entries(stages).map(([key, text]) => (
                    <option key={key} value={key}>
                      {text}
                    </option>
                  ))}
                </select>
              </label>
              <div data-inventory="">
                {drafts.map((item) => {
                  const published = sellerProducts.find(
                    (p) => p.draft_id === item.id,
                  );
                  const state = stage(item, submissions, sellerProducts);
                  const matches = (data: Pick<ProductData, "name" | "sku">) =>
                    [data.name, data.sku].some((v) =>
                      v.toLowerCase().includes(query.trim().toLowerCase()),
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
                    <article className="surface review-card" key={item.id}>
                      <h3>{row.name || "Bản nháp"}</h3>
                      <p>
                        {row.sku} · {stages[inEditor ? state : liveState]}
                      </p>
                      {published && inEditor && state !== liveState && (
                        <p>
                          {stages[liveState]} · {published.product.name} ·{" "}
                          {published.product.sku} ·{" "}
                          {published.product.price.toLocaleString("vi-VN")} ₫
                        </p>
                      )}
                      <div className="review-actions">
                        <button
                          className="cta"
                          onClick={() => openServerDraft(item)}
                        >
                          Chỉnh sửa bản nháp
                        </button>
                        {published && (
                          <button
                            className="cta"
                            onClick={() =>
                              void setAvailability(item.id, !published.active)
                            }
                          >
                            {published.active ? "Ngừng bán" : "Mở bán lại"}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
              {editor && (
                <section
                  id="edit-product"
                  tabIndex={-1}
                  className="surface review-card"
                >
                  <h3>Chỉnh sửa {editor.data.name}</h3>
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
                  <nav className="review-actions" aria-label="Các bước nháp">
                    {draftSteps.map((label, i) => (
                      <button
                        key={label}
                        type="button"
                        aria-current={
                          currentStep === i + 1 ? "step" : undefined
                        }
                        onClick={() => activateStep(i + 1)}
                      >
                        {i + 1}. {label}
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
                    Mời và quản lý người hỗ trợ
                  </a>
                  <p>
                    Bước {currentStep} · {draftSteps[currentStep - 1]}
                  </p>
                  <p role="status">
                    {saving
                      ? "Đang lưu…"
                      : saveFailed || conflict
                        ? "Chưa lưu"
                        : !unsavedStep && editData === editor.saved
                          ? "Đã lưu trên máy chủ"
                          : "Có thay đổi chưa lưu"}
                  </p>
                  {saveFailed && (
                    <button
                      type="button"
                      onClick={() => {
                        saveNow.current = true;
                        setSaveFailed(false);
                      }}
                    >
                      Thử lưu lại
                    </button>
                  )}
                  {conflict && (
                    <div role="alert">
                      <p>
                        Bản lưu trên máy chủ khác với thay đổi của bạn. Đối
                        chiếu hai bản trước khi chọn nội dung cần giữ.
                      </p>
                      <h4>Thay đổi của bạn</h4>
                      <pre>{JSON.stringify(editor.data, null, 2)}</pre>
                      <h4>Bản trên máy chủ</h4>
                      <pre>{JSON.stringify(conflict.data, null, 2)}</pre>
                      <button
                        onClick={() => {
                          setEditor({
                            ...conflict,
                            saved: JSON.stringify(conflict.data),
                          });
                          setConflict(null);
                          setNotice("");
                        }}
                      >
                        Dùng bản trên máy chủ
                      </button>
                      <button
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
                        Giữ bản của tôi để lưu lại
                      </button>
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
                    <legend>1. Thông tin sản phẩm</legend>
                    {(
                      [
                        ["name", "Tên sản phẩm"],
                        ["description", "Mô tả"],
                      ] as const
                    ).map(([field, label]) => (
                      <label key={field}>
                        {label}
                        <input
                          value={editor.data[field]}
                          onChange={(event) =>
                            setEditor({
                              ...editor,
                              data: {
                                ...editor.data,
                                [field]: event.target.value,
                              },
                            })
                          }
                        />
                      </label>
                    ))}
                    <label>
                      Nguồn gốc sản phẩm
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
                      Danh mục
                      <select
                        aria-label="Danh mục"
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
                        <option value="">Chọn danh mục </option>
                        {categories.map((rule) => (
                          <option key={rule.name} value={rule.name}>
                            {rule.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <fieldset className="ws-business-needs">
                      <legend>Nhu cầu mua hàng B2B</legend>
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
                          {field.label}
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
                          Thuộc tính cũ {key}: {value}{" "}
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
                            Xóa thuộc tính cũ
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
                      <input
                        type="file"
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
                        Đính kèm {file.filename}
                      </label>
                    ))}
                    <button
                      type="button"
                      className="cta outline"
                      onClick={() => goStep(2)}
                    >
                      Tiếp theo · Ảnh sản phẩm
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
                    <legend>2. Ảnh sản phẩm</legend>
                    <label>
                      Ảnh chính (JPG, PNG hoặc WebP, tối đa 2 MB)
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploading}
                        onChange={(event) => {
                          void uploadDraftImage(event.target.files?.[0]);
                          event.target.value = "";
                        }}
                      />
                    </label>
                    <label>
                      Mô tả ảnh
                      <input
                        value={editor.data.alt || ""}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            data: { ...editor.data, alt: e.target.value },
                          })
                        }
                      />
                    </label>
                    {editor.data.image && (
                      <ReviewImage
                        image={editor.data.image}
                        alt={editor.data.alt || "Ảnh bản nháp"}
                        mode="draft"
                      />
                    )}
                    <p>Ảnh sản phẩm được lưu riêng tư trong bản nháp.</p>
                    <button
                      type="button"
                      className="cta outline"
                      onClick={() => goStep(3)}
                    >
                      Tiếp theo · Giá và tồn kho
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
                    <legend>3. Giá và tồn kho</legend>
                    <label>
                      SKU
                      <input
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
                        {label}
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
                    <button
                      type="button"
                      className="cta outline"
                      onClick={() => goStep(4)}
                    >
                      Tiếp theo · Rà soát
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
                    <legend>4. Rà soát</legend>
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
                          onClick={() =>
                            void sellerToolsRequest(
                              "/drafts/" + editor.id + "/owner-review",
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
                                const fresh = rows.find(
                                  (d) => d.id === editor.id,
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
                          }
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
                      Nhu cầu B2B ·{" "}
                      {businessNeedOptions
                        .filter((need) =>
                          editor.data.businessNeeds?.includes(need.key),
                        )
                        .map((need) => need.title)
                        .join(", ") || "Chưa phân nhóm"}
                    </p>
                    <p>
                      Chứng từ riêng tư ·{" "}
                      {editor.data.originEvidenceIds?.length || 0}
                    </p>
                    <p>
                      {editor.data.name} · {editor.data.category} ·{" "}
                      {editor.data.description}
                    </p>
                    <p>
                      {editor.data.origin} · {editor.data.alt} · SKU{" "}
                      {editor.data.sku}
                    </p>
                    <p>
                      {editor.data.price.toLocaleString("vi-VN")} đ · Có sẵn{" "}
                      {editor.data.stock} · Làm theo đơn{" "}
                      {editor.data.madeToOrderCapacity}
                    </p>
                  </fieldset>
                  <dialog
                    ref={preview}
                    aria-labelledby="preview-title"
                    className="draft-preview"
                  >
                    <h2 id="preview-title">Xem trước bản gửi duyệt</h2>
                    <h3>{editor.data.name}</h3>
                    {editor.data.image && (
                      <ReviewImage
                        image={editor.data.image}
                        alt={editor.data.alt}
                        mode="draft"
                      />
                    )}
                    <p>Mô tả ảnh · {editor.data.alt}</p>
                    <p>{editor.data.description}</p>
                    <p>
                      {editor.data.category} · SKU {editor.data.sku}
                    </p>
                    <p>
                      {editor.data.price.toLocaleString("vi-VN")} ₫ · Có sẵn{" "}
                      {editor.data.stock} · Làm theo đơn{" "}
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
                    <p>Nguồn gốc · {editor.data.origin || "Chưa khai"}</p>
                    <p>
                      Nhu cầu B2B ·{" "}
                      {businessNeedOptions
                        .filter((need) =>
                          editor.data.businessNeeds?.includes(need.key),
                        )
                        .map((need) => need.title)
                        .join(", ") || "Chưa phân nhóm"}
                    </p>
                    <p>
                      Chứng từ riêng tư ·{" "}
                      {originFiles
                        .filter((f) =>
                          editor.data.originEvidenceIds?.includes(f.id),
                        )
                        .map((f) => f.filename)
                        .join(", ") || "Không có"}
                    </p>
                    <div className="review-actions">
                      <button
                        className="cta outline"
                        onClick={() => preview.current?.close()}
                      >
                        Quay lại chỉnh sửa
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
                        Xác nhận gửi duyệt
                      </button>
                    </div>
                  </dialog>
                  <a
                    href={`/support?draft=${encodeURIComponent(editor.id)}&step=${encodeURIComponent(draftSteps[currentStep - 1])}`}
                  >
                    Yêu cầu hỗ trợ bản nháp này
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
                      Lưu bản nháp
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
                      Gửi phiên bản đã lưu để duyệt
                    </button>
                    <button
                      className="cta"
                      onClick={() =>
                        void workspaceRequest(`/products/${editor.id}/stock`, {
                          method: "PATCH",
                          body: JSON.stringify({ stock: editor.data.stock }),
                        })
                          .then(() =>
                            setNotice("Đã cập nhật tồn kho đang bán."),
                          )
                          .catch(() =>
                            setNotice(
                              "Chưa có sản phẩm đang bán để cập nhật tồn kho.",
                            ),
                          )
                      }
                    >
                      Cập nhật tồn kho đang bán
                    </button>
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
