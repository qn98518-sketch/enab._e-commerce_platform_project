"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import FilePicker from "@/features/seller/FilePicker";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { labelDefinitions, type ClaimKind } from "@enab/shared/verification";
import {
  verificationRequest,
  uploadEvidence,
  downloadEvidence,
  VerificationRequestError,
} from "./api";
import "./verification.css";
import { useVerificationValidation } from "./useVerificationValidation";
type Claim = {
  id: string;
  kind: ClaimKind;
  skuId: string | null;
  status: string;
  evidenceId: string;
  summary: string;
  consentAt: string | null;
  withdrawnAt: string | null;
  validUntil: string | null;
  reason: string | null;
};
type SellerData = {
  shop: { id: string; inclusiveEligible: boolean };
  skus: { id: string; code: string; variant: string | null; title: string }[];
  claims: Claim[];
  policy: { id: string; body: string; version: number } | null;
};
export default function SellerVerification({ shopId,panel }: { shopId: string;panel?:string }) {
  const ui = useTranslation();
  const validation = useVerificationValidation();
  const [data, setData] = useState<SellerData>(),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [kind, setKind] = useState<ClaimKind>("owned"),
    [revision, setRevision] = useState(0);
  const requestId = useRef(""),
    uploaded = useRef<{ file: File; id: string } | undefined>(undefined);
  async function reload() {
    setData(await verificationRequest<SellerData>("/seller/" + shopId));
  }
  useEffect(() => {
    let live = true;
    void verificationRequest<SellerData>("/seller/" + shopId)
      .then((x) => {
        if (live) {
          setData(x);
          setError("");
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [shopId, revision]);
  async function run(work: () => Promise<void>, form?: HTMLFormElement) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    validation.clear();
    try {
      await work();
    } catch (e) {
      if (e instanceof VerificationRequestError && e.status === 409)
        requestId.current = "";
      validation.capture(e, form);
      setError(e instanceof Error ? e.message : "Không thể lưu yêu cầu.");
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    void run(async () => {
      if (!data?.policy) throw Error("Chưa tải được nội dung đồng thuận.");
      const file = f.get("evidence");
      if (!(file instanceof File) || !file.size)
        throw Error("Chọn bằng chứng cho hồ sơ này.");
      requestId.current ||= crypto.randomUUID();
      if (uploaded.current?.file !== file)
        uploaded.current = {
          file,
          id: (await uploadEvidence(file, "claim")).id,
        };
      const result = await verificationRequest<{ id: string }>(
        "/claims",
        "POST",
        {
          requestId: requestId.current,
          shopId,
          kind,
          skuId: kind === "made" ? String(f.get("skuId")) : null,
          evidenceId: uploaded.current.id,
          summary: String(f.get("summary") ?? "").trim(),
          publishConsent: f.has("publishConsent"),
          contentId: data.policy.id,
        },
      );
      setNotice(
        "Đã tiếp nhận hồ sơ " + result.id + ". Nhãn đang chờ xét duyệt.",
      );
      form.reset();
      requestId.current = "";
      uploaded.current = undefined;
      await reload();
    }, form);
  }
  const statuses: Record<string, string> = {
    submitted: "Chờ xét duyệt",
    needs_info: "Cần bổ sung",
    approved: "Đã duyệt",
    rejected: "Bị từ chối",
    revoked: "Đã thu hồi",
    appealed: "Đang kháng nghị",
  };
  return (
    <section className="verification-page">
      <h1>Xác minh và công khai nhãn</h1>
      <p>
        Mỗi yêu cầu có phạm vi, bằng chứng và kết quả riêng. Nhãn chỉ xuất hiện
        sau xét duyệt và khi được phép công khai.
      </p>
      <a href="/trust">Tiêu chí, quy trình và giới hạn xác minh</a>
      {error && (
        <div role="alert" className="verification-error">
          <p>{error}</p>
          <button
            className="verification-button secondary"
            onClick={() => {
              setError("");
              setRevision((x) => x + 1);
            }}
          >
            Tải lại hồ sơ
          </button>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      {!data ? (
        !error && <p role="status">Đang tải hồ sơ gian hàng…</p>
      ) : (
        <>
          {panel==="consent"&&data.policy&&<p>{data.policy.body} {ui("· Phiên bản")} {data.policy.version}</p>}
          {(!panel||panel==="evidence"||panel==="renew")&&<form
            className="verification-card verification-form"
            onSubmit={submit}
            onChange={() => {
              requestId.current = "";
            }}
            aria-busy={busy}
          >
            <h2>Gửi yêu cầu xác minh</h2>
            <label>
              Loại nhãn
              <select
                name="kind"
                {...validation.field("kind")}
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as ClaimKind);
                  requestId.current = "";
                }}
              >
                {(Object.keys(labelDefinitions) as ClaimKind[]).map((k) => (
                  <option
                    key={k}
                    value={k}
                    disabled={k === "inclusive" && !data.shop.inclusiveEligible}
                  >
                    {labelDefinitions[k].name}
                  </option>
                ))}
              </select>
              {validation.error("kind")}
            </label>
            <p>{labelDefinitions[kind].criteria}</p>
            {!data.shop.inclusiveEligible && (
              <p>
                Nhãn Doanh nghiệp hòa nhập dành cho hồ sơ doanh nghiệp hoặc đại
                diện có thông tin đăng ký hợp lệ.
              </p>
            )}
            {kind === "made" && (
              <label>
                Chọn đúng SKU
                <select
                  name="skuId"
                  required
                  defaultValue=""
                  {...validation.field("skuId")}
                >
                  <option value="">Chọn SKU của gian hàng</option>
                  {data.skus.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.code} · {k.title}
                      {k.variant ? " · " + k.variant : ""}
                    </option>
                  ))}
                </select>
                {validation.error("skuId")}
              </label>
            )}
            <label>
              Mô tả phạm vi và hoạt động đề nghị công khai
              <textarea
                name="summary"
                required
                maxLength={2000}
                {...validation.field("summary")}
              />
              {validation.error("summary")}
            </label>
            <p>
              {labelDefinitions[kind].limits} Phần mô tả này có thể được công
              khai sau khi được duyệt; hãy giữ giấy tờ và thông tin riêng trong
              bằng chứng đính kèm.
            </p>
            <label>
              Bằng chứng cho hồ sơ
              <FilePicker
                name="evidence"
                {...validation.field("evidence")}
                accept="image/jpeg,image/png,application/pdf"
                required
              />
              {validation.error("evidence")}
            </label>
            <p>
              PDF, PNG hoặc JPEG, tối đa 2 MB. Chỉ chủ hồ sơ và người có quyền
              xét duyệt được phân công hồ sơ mới được tải tệp.
            </p>
            {data.policy && (
              <>
                <p>
                  {data.policy.body} {ui("Phiên bản")} {data.policy.version}.
                </p>
                <label className="verification-check">
                  <input name="publishConsent" type="checkbox" />
                  Tôi đồng ý công khai nhãn và phạm vi sau khi được duyệt.
                </label>
              </>
            )}
            <button
              className="verification-button"
              disabled={
                busy || !data.policy || (kind === "made" && !data.skus.length)
              }
            >
              {busy ? ui("Đang gửi…") : "Gửi yêu cầu xét duyệt"}
            </button>
          </form>}
          <h2>Hồ sơ đã gửi · {data.claims.length}</h2>
          {!data.claims.length && <p>Chưa có yêu cầu xác minh.</p>}
          <ul className="verification-list">
            {data.claims.filter(c=>panel!=="renew"||!["pending","submitted"].includes(c.status)).map((c) => (
              <li className="verification-card" key={c.id}>
                <h3>{labelDefinitions[c.kind].name}</h3>
                <p>Mã hồ sơ · {c.id}</p>
                <p>
                  {statuses[c.status] ?? c.status}
                  {c.withdrawnAt
                    ? " · Đã rút đồng thuận"
                    : !c.consentAt
                      ? " · Chưa đồng ý công khai"
                      : ""}
                  {c.validUntil && Date.parse(c.validUntil) <= Date.now()
                    ? " · Hết hiệu lực"
                    : ""}
                </p>
                {c.skuId && (
                  <p>
                    SKU ·{" "}
                    {data.skus.find((k) => k.id === c.skuId)?.code ?? c.skuId}
                  </p>
                )}
                <p>{c.summary}</p>
                {c.reason && <p>Kết quả xét duyệt: {c.reason}</p>}
                {c.validUntil && (
                  <p>
                    {ui("Hiệu lực đến")}{" "}
                    {new Date(c.validUntil).toLocaleString("vi-VN")}.
                  </p>
                )}
                <div className="verification-actions">
                  <button
                    className="verification-button secondary"
                    disabled={busy}
                    onClick={() =>
                      void run(() => downloadEvidence(c.evidenceId))
                    }
                  >
                    Tải bằng chứng của hồ sơ
                  </button>
                  {c.consentAt && !c.withdrawnAt && (
                    <button
                      className="verification-button secondary"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await verificationRequest(
                            "/claims/" + c.id + "/withdraw",
                            "PATCH",
                          );
                          setNotice("Đã rút đồng thuận công khai nhãn.");
                          await reload();
                        })
                      }
                    >
                      Rút đồng thuận công khai
                    </button>
                  )}
                  {c.status === "approved" &&
                    !c.consentAt &&
                    !c.withdrawnAt &&
                    data.policy && (
                      <button
                        className="verification-button secondary"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            await verificationRequest(
                              "/claims/" + c.id + "/consent",
                              "POST",
                              { contentId: data.policy!.id, accepted: true },
                            );
                            setNotice("Đã lưu đồng thuận công khai.");
                            await reload();
                          })
                        }
                      >
                        Đồng ý công khai theo nội dung ở trên
                      </button>
                    )}
                </div>
                {["rejected", "needs_info", "revoked"].includes(c.status) && (
                  <p>
                    {c.status === "needs_info"
                      ? "Bổ sung tài liệu trong mục Hồ sơ minh chứng rồi gửi hồ sơ thay thế."
                      : "Bạn có thể gửi hồ sơ mới với bằng chứng đã bổ sung."}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
