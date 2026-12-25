"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  applicationFields,
  applicationSubjectKey,
  applicationReady,
  applicationCta,
  applicationStateLabels,
  normalizeApplication,
  salesChannelOptions,
  type ApplicationFields,
  type SellerApplication,
  type WorkspaceCapabilities,
} from "@enab/shared/workspace";
import { currentAccount } from "@/lib/auth/session";
import { accountRequest } from "@/features/account/account-api";
import type { AccountSnapshot } from "@/features/account/AccountSettings";
import { workspaceRequest, WorkspaceError } from "./api";
import SellerRegistrationInfo, {
  sellerSubjectLabels,
} from "./SellerRegistrationInfo";
import SellerApplicationSummary from "./SellerApplicationSummary";
const steps = [
  "Chủ thể và liên hệ",
  "Sản phẩm và kinh nghiệm",
  "Tài liệu xác minh",
  "Rà soát và gửi",
];
const editable = (s: string) => ["draft", "needs_info", "rejected"].includes(s);
const empty = (
  type: ApplicationFields["sellerType"] = "individual",
): ApplicationFields => ({
  sellerType: type,
  name: (currentAccount()?.displayName ?? "").trim().slice(0, 200),
  description: "",
  representative: "",
  registration: "",
  scope: "",
  expires: "",
  priority: false,
  representedType: type === "organization" ? "organization" : "individual",
  representedEmail: "",
  contact: {
    fullName: "",
    birthDate: "",
    phone: "",
    email: "",
    address: "",
  },
  business: {
    productTypes: "",
    categories: [],
    hasSoldBefore: null,
    channels: [],
    otherChannel: "",
  },
  editorStep: 1,
});
const parseApplicationFields = (
  app: SellerApplication,
  fallback: ApplicationFields,
): ApplicationFields => {
  const parsed = applicationFields.safeParse({
    ...app.details,
    sellerType: app.seller_type,
    name: app.details.name ?? "",
  });
  return parsed.success ? parsed.data : fallback;
};
export function ApplicationPrivateDetails({
  application,
}: {
  application: SellerApplication;
}) {
  const d = application.details;
  return (
    <div className="seller-private-summary">
      <h4>Thông tin hồ sơ riêng tư</h4>
      <dl>
        <dt>Chủ thể</dt>
        <dd>
          {sellerSubjectLabels[
            application.seller_type as keyof typeof sellerSubjectLabels
          ] ?? application.seller_type}
        </dd>
        <dt>Họ tên liên hệ</dt>
        <dd>{d.contact?.fullName || "Chưa bổ sung"}</dd>
        {application.seller_type === "individual" && (
          <>
            <dt>Ngày sinh</dt>
            <dd>{d.contact?.birthDate || "Chưa bổ sung"}</dd>
          </>
        )}
        <dt>Điện thoại</dt>
        <dd>{d.contact?.phone || "Chưa bổ sung"}</dd>
        <dt>Email</dt>
        <dd>{d.contact?.email || "Chưa bổ sung"}</dd>
        <dt>Địa chỉ liên hệ</dt>
        <dd>{d.contact?.address || "Chưa bổ sung"}</dd>
        {application.seller_type === "representative" && (
          <>
            <dt>Chủ thể được đại diện</dt>
            <dd>
              {d.representedType === "organization"
                ? "Tổ chức: " + (d.registration || "Chưa bổ sung")
                : "Cá nhân: " + (d.representedEmail || "Chưa bổ sung")}
            </dd>
          </>
        )}
        <dt>Sản phẩm dự định</dt>
        <dd>{d.business?.productTypes || "Chưa bổ sung"}</dd>
        <dt>Ngành hàng</dt>
        <dd>{d.business?.categories?.join(", ") || "Chưa bổ sung"}</dd>
        <dt>Kinh nghiệm bán</dt>
        <dd>
          {d.business?.hasSoldBefore === true
            ? "Đã từng bán"
            : d.business?.hasSoldBefore === false
              ? "Chưa từng bán"
              : "Chưa chọn"}
        </dd>
        {d.business?.hasSoldBefore === true && (
          <>
            <dt>Kênh đã bán</dt>
            <dd>
              {salesChannelOptions
                .filter((c) => d.business?.channels?.includes(c.key))
                .map((c) => c.label)
                .join(", ")}
              {d.business?.otherChannel ? " · " + d.business.otherChannel : ""}
            </dd>
          </>
        )}
      </dl>
      <p>
        Chỉ người nộp và người xét duyệt được phép xem; ngày sinh và liên hệ
        trong hồ sơ này không được đưa lên gian hàng.
      </p>
    </div>
  );
}
export default function SellerRegistration({
  applications,
  caps,
  categories,
  onSaved,
  onSubmit,
  renderEvidence,
  renderHistory,
  initialApplicationId,
}: {
  applications: SellerApplication[];
  caps: WorkspaceCapabilities;
  categories: { name: string }[];
  onSaved: () => Promise<void>;
  onSubmit: (a: SellerApplication) => Promise<void>;
  renderEvidence: (a: SellerApplication) => ReactNode;
  renderHistory: (a: SellerApplication) => ReactNode;
  initialApplicationId?: string;
}) {
  const touchedContact = useRef(new Set<string>());
  const owner = currentAccount()?.id;
  const own = applications.filter((a) => a.seller_id === owner);
  const [selectedId, setSelectedId] = useState(
    () =>
      new URLSearchParams(location.search).get("application") ??
      initialApplicationId ??
      "",
  );
  const [form, setForm] = useState<ApplicationFields>(() => empty());
  const [open, setOpen] = useState(false),
    [step, setStep] = useState(1),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [fields, setFields] = useState<Record<string, string>>({});
  const [otherId, setOtherId] = useState("");
  const [appealReason, setAppealReason] = useState("");
  const [conflict, setConflict] = useState(false),
    [reloadEpoch, setReloadEpoch] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (open) heading.current?.focus();
  }, [step, open, selectedId]);
  const key = useRef(crypto.randomUUID()),
    working = useRef(false),
    loaded = useRef(""),
    prefill = useRef<Partial<ApplicationFields["contact"]>>({});
  const active = own.find((a) => a.id === selectedId);
  const subjectKey = applicationSubjectKey(form, currentAccount()?.email ?? "");
  const pendingSubject = subjectKey.split(":")[1]
    ? own.find((a) => {
        if (
          a.id === active?.id ||
          !["pending", "submitted", "appealed"].includes(a.status)
        )
          return false;
        const value = applicationFields.safeParse({
          ...a.details,
          sellerType: a.seller_type,
          name: a.details.name || "Hồ sơ",
        });
        return (
          value.success &&
          applicationSubjectKey(value.data, currentAccount()?.email ?? "") ===
            subjectKey
        );
      })
    : undefined;
  useEffect(() => {
    let live = true;
    void accountRequest<AccountSnapshot>()
      .then((data) => {
        if (!live) return;
        const a = data.addresses.find((a) => a.isDefault);
        const value = {
          fullName: data.profile.displayName,
          phone: data.profile.phone ?? "",
          email: data.profile.email,
          address: a
            ? [a.detail, a.ward, a.city].filter(Boolean).join(", ")
            : "",
        };
        prefill.current = value;
        setForm((old) => ({
          ...old,
          contact: {
            ...old.contact,
            ...Object.fromEntries(
              Object.entries(value).filter(
                ([k]) =>
                  !old.contact[k as keyof typeof old.contact] &&
                  !touchedContact.current.has(k),
              ),
            ),
          },
        }));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!active || loaded.current === active.id + ":" + active.revision) return;
    loaded.current = active.id + ":" + active.revision;
    const parsed = applicationFields.safeParse({
      ...active.details,
      sellerType: active.seller_type,
      name: active.details.name ?? "",
    });
    if (parsed.success) {
      setForm(parsed.data);
      setStep(parsed.data.editorStep);
    }
    setOpen(true);
  }, [active?.id, active?.revision, reloadEpoch]);
  const remember = (id: string, nextStep: number) => {
    const q = new URLSearchParams(location.search);
    q.set("application", id);
    q.set("step", String(nextStep));
    history.replaceState(history.state, "", location.pathname + "?" + q);
  };
  function choose(a: SellerApplication) {
    setSelectedId(a.id);
    loaded.current = "";
    setOpen(true);
    setError("");
    setFields({});
    setNotice("");
    remember(a.id, a.details.editorStep ?? 1);
  }
  function start() {
    const q = new URLSearchParams(location.search);
    q.delete("application");
    q.delete("step");
    history.replaceState(
      history.state,
      "",
      location.pathname + (q.size ? "?" + q : ""),
    );
    setSelectedId("");
    loaded.current = "";
    setOpen(true);
    setStep(1);
    setForm((old) => ({
      ...empty(
        own.some((a) => a.seller_type === "individual")
          ? "representative"
          : old.sellerType,
      ),
      contact: { ...empty().contact, ...prefill.current },
    }));
    setError("");
    setFields({});
    setNotice("");
    key.current = crypto.randomUUID();
  }
  function patch(p: Partial<ApplicationFields>) {
    setForm((f) => ({ ...f, ...p }));
    setFields({});
    setError("");
    setNotice("");
  }
  const contact = (k: keyof ApplicationFields["contact"], v: string) => {
    touchedContact.current.add(k);
    patch({ contact: { ...form.contact, [k]: v } });
  };
  const business = (p: Partial<ApplicationFields["business"]>) =>
    patch({ business: { ...form.business, ...p } });
  const showError = (e: unknown) => {
    setError(e instanceof Error ? e.message : "Chưa thể lưu hồ sơ.");
    if (e instanceof WorkspaceError) {
      setFields(Object.fromEntries(e.fields.map((f) => [f.field, f.message])));
      setOtherId(e.applicationId ?? "");
      setConflict(e.status === 409 && !e.applicationId);
    }
  };
  async function save(nextStep = step) {
    if (pendingSubject) {
      setError(
        "Chủ thể này đang có hồ sơ chờ xét duyệt. Mở hồ sơ hiện có để theo dõi.",
      );
      setOtherId(pendingSubject.id);
      return undefined;
    }
    if (working.current) return undefined;
    working.current = true;
    setBusy(true);
    setError("");
    setFields({});
    setNotice("");
    setConflict(false);
    setOtherId("");
    try {
      const parsed = applicationFields.safeParse({
        ...form,
        editorStep: nextStep,
      });
      if (!parsed.success) {
        setFields(
          Object.fromEntries(
            parsed.error.issues.map((i) => [i.path.join("."), i.message]),
          ),
        );
        setError("Kiểm tra các trường được đánh dấu.");
        return undefined;
      }
      const payload = normalizeApplication(parsed.data);
      const saved = await workspaceRequest<SellerApplication>(
        "/seller-applications" + (active ? "/" + active.id : ""),
        {
          method: active ? "PATCH" : "POST",
          body: JSON.stringify({
            ...payload,
            ...(active
              ? { revision: active.revision }
              : { requestKey: key.current }),
          }),
        },
      );
      setSelectedId(saved.id);
      loaded.current = saved.id + ":" + saved.revision;
      setForm(parseApplicationFields(saved, payload));
      setStep(saved.resumed ? (saved.details.editorStep ?? 1) : nextStep);
      remember(
        saved.id,
        saved.resumed ? (saved.details.editorStep ?? 1) : nextStep,
      );
      key.current = crypto.randomUUID();
      setNotice(
        saved.resumed
          ? "Đã mở lại hồ sơ của cùng chủ thể; không tạo bản trùng."
          : "Đã lưu bản nháp. Bạn có thể quay lại bằng mã hồ sơ này.",
      );
      await onSaved();
      return saved;
    } catch (e) {
      showError(e);
      return undefined;
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  async function next() {
    const parsed = applicationReady.safeParse(
      normalizeApplication({ ...form, editorStep: step }),
    );
    const needed =
      step === 1
        ? [
            "name",
            "contact.",
            "representative",
            "registration",
            "scope",
            "expires",
            "represented",
          ]
        : step === 2
          ? ["business."]
          : [];
    if (!parsed.success) {
      const errors = parsed.error.issues.filter((i) =>
        needed.some((p) => i.path.join(".").startsWith(p)),
      );
      if (errors.length) {
        setFields(
          Object.fromEntries(errors.map((i) => [i.path.join("."), i.message])),
        );
        setError("Hoàn thiện các trường được đánh dấu để tiếp tục.");
        return;
      }
    }
    await save(Math.min(step + 1, 4));
  }
  async function sendApplication() {
    const saved = await save(4);
    if (!saved || saved.resumed) return;
    working.current = true;
    setBusy(true);
    try {
      await onSubmit(saved);
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  async function appeal() {
    if (!active || working.current) return;
    working.current = true;
    setBusy(true);
    setError("");
    try {
      await workspaceRequest(`/seller-applications/${active.id}/appeal`, {
        method: "POST",
        body: JSON.stringify({
          revision: active.revision,
          reason: appealReason,
        }),
      });
      await onSaved();
      setAppealReason("");
      setNotice("Đã gửi khiếu nại quyết định gốc.");
    } catch (e) {
      showError(e);
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  const input = (
    path: string,
    label: string,
    value: string,
    change: (v: string) => void,
    type = "text",
    max = 200,
  ) => (
    <label key={path}>
      {label}
      <input
        type={type}
        value={value}
        onChange={(e) => change(e.target.value)}
        maxLength={max}
        disabled={busy}
        aria-invalid={!!fields[path]}
        aria-describedby={fields[path] ? "seller-field-" + path : undefined}
      />
      {fields[path] && (
        <small className="seller-field-error" id={"seller-field-" + path}>
          {fields[path]}
        </small>
      )}
    </label>
  );
  const complete = applicationReady.safeParse(normalizeApplication(form));
  const parsedActive = active
    ? applicationFields.safeParse({
        ...active.details,
        sellerType: active.seller_type,
        name: active.details.name ?? "",
      })
    : null;
  const dirty = active
    ? !parsedActive?.success ||
      JSON.stringify(normalizeApplication({ ...form, editorStep: step })) !==
        JSON.stringify(normalizeApplication(parsedActive.data))
    : true;
  return (
    <div
      className="seller-registration"
      data-seller-unsaved={
        (open && (!active || editable(active.status)) && (dirty || busy)) ||
        undefined
      }
    >
      {open || own.length ? (
        <details className="surface review-card seller-admission-collapsed">
          <summary>Điều kiện, quyền lợi và hồ sơ cần chuẩn bị</summary>
          <SellerRegistrationInfo />
        </details>
      ) : (
        <SellerRegistrationInfo />
      )}
      <section className="surface review-card">
        <h2>Hồ sơ đăng ký của bạn</h2>
        {!own.length ? (
          <p>
            Bạn chưa có hồ sơ bán hàng. Đọc điều kiện, chọn đúng chủ thể và bắt
            đầu bên dưới.
          </p>
        ) : (
          own.map((a) => (
            <article className="seller-registration-status" key={a.id}>
              <div>
                <h3>{a.details.name || "Hồ sơ người bán"}</h3>
                <SellerApplicationSummary application={a} />
                {a.decision_reason && <p>Phản hồi: {a.decision_reason}</p>}
              </div>
              {a.status === "approved" ? (
                (a.shop_id ??
                caps.shops.find((s) => s.applicationId === a.id)?.id) ? (
                  <a
                    className="cta"
                    href={
                      "/seller?section=overview&shopId=" +
                      encodeURIComponent(
                        a.shop_id ??
                          caps.shops.find((s) => s.applicationId === a.id)!.id,
                      )
                    }
                  >
                    {applicationCta(a.status)}
                  </a>
                ) : (
                  <a href="/support">Liên hệ hỗ trợ mở đúng gian hàng</a>
                )
              ) : (
                <button
                  className="cta"
                  type="button"
                  disabled={busy}
                  onClick={() => choose(a)}
                >
                  {applicationCta(a.status)}
                </button>
              )}
            </article>
          ))
        )}
        {(!open || active) && (
          <button
            className="cta outline"
            type="button"
            disabled={busy}
            onClick={start}
          >
            {own.length ? "Đăng ký chủ thể khác" : "Bắt đầu đăng ký bán hàng"}
          </button>
        )}
      </section>
      {open && (!active || editable(active.status)) && (
        <section
          className="surface review-card"
          aria-labelledby="seller-registration-title"
        >
          <h2 id="seller-registration-title">
            {active
              ? "Tiếp tục hồ sơ bán hàng"
              : "Chọn chủ thể và khai báo hồ sơ"}
          </h2>
          {active && <SellerApplicationSummary application={active} />}
          <nav aria-label="Các bước đăng ký">
            <ol className="seller-registration-steps">
              {steps.map((s, i) => (
                <li key={s} aria-current={step === i + 1 ? "step" : undefined}>
                  {i + 1}. {s}
                </li>
              ))}
            </ol>
          </nav>
          {error && (
            <div role="alert">
              <p>{error}</p>
              {conflict && (
                <>
                  <p>
                    Dữ liệu đang nhập được giữ nguyên. Chỉ tải bản mới nếu bạn
                    muốn thay form bằng dữ liệu đã lưu trên máy chủ.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      await onSaved();
                      loaded.current = "";
                      setReloadEpoch((n) => n + 1);
                      setError("");
                      setConflict(false);
                    }}
                  >
                    Tải bản hồ sơ mới nhất
                  </button>
                </>
              )}
              {otherId && (
                <button
                  type="button"
                  onClick={async () => {
                    await onSaved();
                    setSelectedId(otherId);
                    loaded.current = "";
                    setError("");
                  }}
                >
                  Mở hồ sơ hiện có
                </button>
              )}
            </div>
          )}
          {notice && <p role="status">{notice}</p>}
          {pendingSubject && (
            <div className="seller-application-duplicate" role="alert">
              <p>
                Chủ thể này đang có hồ sơ {pendingSubject.code || "đã gửi"} chờ
                xét duyệt. Theo dõi hồ sơ hiện có; chỉ đăng ký mới cho chủ thể
                khác.
              </p>
              <button
                type="button"
                className="cta outline"
                disabled={busy}
                onClick={() => choose(pendingSubject)}
              >
                Theo dõi hồ sơ đang chờ
              </button>
            </div>
          )}
          <h3 ref={heading} tabIndex={-1}>
            {steps[step - 1]}
          </h3>
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <fieldset disabled={busy} className="seller-registration-fields">
              {step === 1 && (
                <>
                  <fieldset>
                    <legend>Chọn đúng chủ thể</legend>
                    {Object.entries(sellerSubjectLabels).map(([k, label]) => (
                      <label className="seller-registration-choice" key={k}>
                        <input
                          type="radio"
                          name="seller-subject"
                          checked={form.sellerType === k}
                          onChange={() =>
                            patch(
                              normalizeApplication({
                                ...form,
                                sellerType:
                                  k as ApplicationFields["sellerType"],
                              }),
                            )
                          }
                        />
                        {label}
                      </label>
                    ))}
                  </fieldset>
                  {input(
                    "name",
                    "Tên người bán/gian hàng (có thể công khai sau duyệt)",
                    form.name,
                    (v) => patch({ name: v }),
                  )}
                  <p>
                    Thông tin liên hệ bên dưới chỉ dùng xử lý hồ sơ; email liên
                    hệ không thay đổi email đăng nhập.
                  </p>
                  {form.sellerType === "organization" &&
                    input(
                      "registration",
                      "Mã đăng ký/mã số thuế tổ chức",
                      form.registration,
                      (v) => patch({ registration: v }),
                    )}
                  {form.sellerType === "representative" && (
                    <>
                      <label>
                        Chủ thể được đại diện
                        <select
                          value={form.representedType}
                          onChange={(e) =>
                            patch(
                              normalizeApplication({
                                ...form,
                                representedType: e.target.value as
                                  "individual" | "organization",
                              }),
                            )
                          }
                        >
                          <option value="individual">Cá nhân</option>
                          <option value="organization">
                            Tổ chức/doanh nghiệp
                          </option>
                        </select>
                      </label>
                      {form.representedType === "organization"
                        ? input(
                            "registration",
                            "Mã đăng ký/mã số thuế của bên được đại diện",
                            form.registration,
                            (v) => patch({ registration: v }),
                          )
                        : input(
                            "representedEmail",
                            "Email cá nhân được đại diện",
                            form.representedEmail,
                            (v) => patch({ representedEmail: v }),
                            "email",
                            254,
                          )}
                    </>
                  )}
                  {form.sellerType !== "individual" && (
                    <>
                      {input(
                        "representative",
                        "Họ tên người đại diện theo ủy quyền",
                        form.representative,
                        (v) => patch({ representative: v }),
                        "text",
                        150,
                      )}
                      <label>
                        Phạm vi đại diện
                        <select
                          value={form.scope}
                          onChange={(e) =>
                            patch({
                              scope: e.target
                                .value as ApplicationFields["scope"],
                            })
                          }
                          aria-invalid={!!fields.scope}
                        >
                          <option value="">Chọn phạm vi</option>
                          <option value="sell">Được bán hàng</option>
                          <option value="view">
                            Chỉ xem — chưa đủ điều kiện bán
                          </option>
                        </select>
                        {fields.scope && (
                          <small className="seller-field-error">
                            {fields.scope}
                          </small>
                        )}
                      </label>
                      {input(
                        "expires",
                        "Ủy quyền có hiệu lực đến ngày",
                        form.expires,
                        (v) => patch({ expires: v }),
                        "date",
                      )}
                    </>
                  )}
                  {input(
                    "contact.fullName",
                    form.sellerType === "individual"
                      ? "Họ và tên"
                      : "Họ tên người liên hệ",
                    form.contact.fullName,
                    (v) => contact("fullName", v),
                    "text",
                    150,
                  )}
                  {form.sellerType === "individual" &&
                    input(
                      "contact.birthDate",
                      "Ngày sinh",
                      form.contact.birthDate,
                      (v) => contact("birthDate", v),
                      "date",
                    )}
                  {input(
                    "contact.phone",
                    "Số điện thoại liên hệ",
                    form.contact.phone,
                    (v) => contact("phone", v),
                    "tel",
                    30,
                  )}
                  {input(
                    "contact.email",
                    "Email liên hệ",
                    form.contact.email,
                    (v) => contact("email", v),
                    "email",
                    254,
                  )}
                  {input(
                    "contact.address",
                    "Địa chỉ liên hệ",
                    form.contact.address,
                    (v) => contact("address", v),
                    "text",
                    500,
                  )}
                  {form.sellerType === "organization" && (
                    <label className="seller-registration-choice">
                      <input
                        type="checkbox"
                        checked={form.priority}
                        onChange={(e) => patch({ priority: e.target.checked })}
                      />
                      Đề nghị xét ưu tiên riêng (cần tài liệu phù hợp)
                    </label>
                  )}
                </>
              )}
              {step === 2 && (
                <>
                  <label>
                    Loại sản phẩm dự định bán
                    <textarea
                      maxLength={1000}
                      value={form.business.productTypes}
                      onChange={(e) =>
                        business({ productTypes: e.target.value })
                      }
                      aria-invalid={!!fields["business.productTypes"]}
                    />
                    {fields["business.productTypes"] && (
                      <small className="seller-field-error">
                        {fields["business.productTypes"]}
                      </small>
                    )}
                  </label>
                  <fieldset>
                    <legend>Ngành hàng dự định kinh doanh</legend>
                    {categories.map((c) => (
                      <label
                        className="seller-registration-choice"
                        key={c.name}
                      >
                        <input
                          type="checkbox"
                          checked={form.business.categories.includes(c.name)}
                          onChange={(e) =>
                            business({
                              categories: e.target.checked
                                ? [...form.business.categories, c.name]
                                : form.business.categories.filter(
                                    (s) => s !== c.name,
                                  ),
                            })
                          }
                        />
                        {c.name}
                      </label>
                    ))}
                    {!categories.length && (
                      <p>
                        Chưa có ngành hàng khả dụng; bạn có thể lưu nháp và quay
                        lại sau.
                      </p>
                    )}
                    {fields["business.categories"] && (
                      <small className="seller-field-error">
                        {fields["business.categories"]}
                      </small>
                    )}
                  </fieldset>
                  <label>
                    Bạn đã từng bán hàng chưa?
                    <select
                      value={
                        form.business.hasSoldBefore === null
                          ? ""
                          : String(form.business.hasSoldBefore)
                      }
                      onChange={(e) =>
                        business({
                          hasSoldBefore:
                            e.target.value === ""
                              ? null
                              : e.target.value === "true",
                          ...(e.target.value === "false"
                            ? { channels: [], otherChannel: "" }
                            : {}),
                        })
                      }
                      aria-invalid={!!fields["business.hasSoldBefore"]}
                    >
                      <option value="">Chọn kinh nghiệm bán hàng</option>
                      <option value="false">Chưa từng bán</option>
                      <option value="true">Đã từng bán</option>
                    </select>
                    {fields["business.hasSoldBefore"] && (
                      <small className="seller-field-error">
                        {fields["business.hasSoldBefore"]}
                      </small>
                    )}
                  </label>
                  {form.business.hasSoldBefore === true && (
                    <fieldset>
                      <legend>Kênh bạn đã bán hàng</legend>
                      {salesChannelOptions.map((c) => (
                        <label
                          className="seller-registration-choice"
                          key={c.key}
                        >
                          <input
                            type="checkbox"
                            checked={form.business.channels.includes(c.key)}
                            onChange={(e) =>
                              business({
                                channels: e.target.checked
                                  ? [...form.business.channels, c.key]
                                  : form.business.channels.filter(
                                      (k) => k !== c.key,
                                    ),
                              })
                            }
                          />
                          {c.label}
                        </label>
                      ))}
                      {fields["business.channels"] && (
                        <small className="seller-field-error">
                          {fields["business.channels"]}
                        </small>
                      )}
                      {form.business.channels.includes("other") &&
                        input(
                          "business.otherChannel",
                          "Mô tả kênh bán khác",
                          form.business.otherChannel,
                          (v) => business({ otherChannel: v }),
                        )}
                    </fieldset>
                  )}
                  <label>
                    Giới thiệu gian hàng (có thể công khai sau duyệt)
                    <textarea
                      maxLength={2000}
                      value={form.description}
                      onChange={(e) => patch({ description: e.target.value })}
                    />
                  </label>
                </>
              )}
              {step === 3 && (
                <>
                  <h3>Tài liệu xác minh</h3>
                  <p>
                    Tệp được lưu riêng tư và gắn với thông tin định danh đã lưu.
                    Khi đổi chủ thể/họ tên/ngày sinh/ủy quyền, hãy tải tài liệu
                    khớp lại. Thay đổi sản phẩm hoặc kênh bán không làm đổi tài
                    liệu danh tính.
                  </p>
                  {active ? (
                    dirty ? (
                      <p role="status">
                        Lưu các thay đổi trước khi tải bằng chứng.
                      </p>
                    ) : (
                      renderEvidence(active)
                    )
                  ) : (
                    <p>Lưu bản nháp để có mã hồ sơ trước khi thêm tài liệu.</p>
                  )}
                </>
              )}
              {step === 4 && (
                <>
                  <ApplicationPrivateDetails
                    application={{
                      ...(active ?? {
                        id: "",
                        seller_id: owner ?? "",
                        status: "draft",
                        revision: 1,
                      }),
                      seller_type: form.sellerType,
                      details: form,
                    }}
                  />
                  {!complete.success && (
                    <div role="alert">
                      <p>Hồ sơ chưa đủ thông tin để gửi:</p>
                      <ul>
                        {complete.error.issues.map((i, n) => (
                          <li key={n}>{i.message}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p>
                    Tài liệu còn được máy chủ kiểm tra trước khi tiếp nhận. Chỉ
                    hồ sơ được duyệt mới mở quyền bán.
                  </p>
                </>
              )}
              <div className="review-actions">
                <button
                  className="cta outline"
                  type="button"
                  disabled={busy || step === 1}
                  onClick={() =>
                    pendingSubject ? setStep(step - 1) : void save(step - 1)
                  }
                >
                  Quay lại bước trước
                </button>
                <button
                  className="cta outline"
                  type="submit"
                  disabled={busy || !!pendingSubject}
                >
                  {busy ? "Đang lưu…" : "Lưu bản nháp"}
                </button>
                {step < 4 ? (
                  <button
                    className="cta"
                    type="button"
                    disabled={busy || !!pendingSubject}
                    onClick={() => void next()}
                  >
                    Lưu và tiếp tục
                  </button>
                ) : (
                  <button
                    className="cta"
                    type="button"
                    disabled={busy || !!pendingSubject || !complete.success}
                    onClick={() => void sendApplication()}
                  >
                    Gửi hồ sơ để duyệt
                  </button>
                )}
              </div>
            </fieldset>
          </form>
        </section>
      )}
      {open && active && !editable(active.status) && (
        <section className="surface review-card">
          <h2>{applicationCta(active.status)}</h2>
          <SellerApplicationSummary application={active} />
          {active.decision_reason && <p>{active.decision_reason}</p>}
          <ApplicationPrivateDetails application={active} />
          {renderEvidence(active)}
        </section>
      )}
      {open && active?.status === "rejected" && (
        <details className="surface review-card">
          <summary>Khiếu nại quyết định từ chối</summary>
          <p>
            Khiếu nại áp dụng cho quyết định gốc; những thay đổi chưa lưu trong
            biểu mẫu không được gửi kèm.
          </p>
          <label>
            Lý do khiếu nại
            <textarea
              value={appealReason}
              maxLength={2000}
              onChange={(e) => setAppealReason(e.target.value)}
            />
          </label>
          <button
            className="cta"
            type="button"
            disabled={busy || appealReason.trim().length < 3}
            onClick={() => void appeal()}
          >
            Gửi khiếu nại quyết định gốc
          </button>
        </details>
      )}
      {open && active && (
        <details className="surface review-card">
          <summary>Theo dõi lịch sử hồ sơ</summary>
          {renderHistory(active)}
        </details>
      )}
    </div>
  );
}
