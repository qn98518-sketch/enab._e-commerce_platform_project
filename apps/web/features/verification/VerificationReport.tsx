"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, Flag, Lock, Send, ShieldCheck } from "lucide-react";
import FilePicker from "@/features/seller/FilePicker";
import { currentAccount } from "@/lib/auth/session";
import { gateway, type Product } from "@/features/catalog/model";
import { labelDefinitions } from "@enab/shared/verification";
import {
  uploadEvidence,
  verificationRequest,
  VerificationRequestError,
} from "./api";
import type { PublicVerificationData } from "./PublicVerification";
import { useVerificationValidation } from "./useVerificationValidation";
type Receipt = {
  id: string;
  status: string;
  reason: string;
  resolution: string | null;
  createdAt: string;
};
export function VerificationReport({
  params,
  publicData,
  embedded = false,
}: {
  params: URLSearchParams;
  publicData?: PublicVerificationData;
  embedded?: boolean;
}) {
  const ui = useTranslation();
  const validation = useVerificationValidation();
  const [loadedPublic, setLoadedPublic] = useState<PublicVerificationData>();
  const catalog = publicData ?? loadedPublic;
  const [products, setProducts] = useState<Product[]>([]),
    [reports, setReports] = useState<Receipt[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [sent, setSent] = useState(""),
    [revision, setRevision] = useState(0);
  const initial =
    params.get("targetType") ?? (params.get("claimId") ? "claim" : "shop");
  const [type, setType] = useState(
      ["shop", "sku", "claim"].includes(initial) ? initial : "shop",
    ),
    [target, setTarget] = useState(
      params.get("targetId") ?? params.get("claimId") ?? "",
    );
  const requestId = useRef(""),
    uploaded = useRef<{ file: File; id: string } | undefined>(undefined);
  const hasPublicData = embedded || Boolean(publicData);
  useEffect(() => {
    let live = true;
    setError("");
    if (!hasPublicData)
      void verificationRequest<PublicVerificationData>(
        "/public",
        "GET",
        undefined,
        false,
      )
        .then((data) => {
          if (live) setLoadedPublic(data);
        })
        .catch((e) => {
          if (live) {
            setLoadedPublic(undefined);
            setError(e.message);
          }
        });
    return () => { live = false; };
  }, [hasPublicData, revision]);
  useEffect(() => {
    let live = true;
    void gateway
      .list()
      .then((p) => {
        if (live) setProducts(p);
      })
      .catch(() => {
        if (live)
          setError("Không thể tải danh sách sản phẩm. Vui lòng thử lại.");
      });
    if (currentAccount())
      void verificationRequest<Receipt[]>("/reports")
        .then((x) => {
          if (live) setReports(x);
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    return () => {
      live = false;
    };
  }, [revision]);
  const shops = [
    ...new Map(
      [
        ...(catalog?.shops ?? []),
        ...products.flatMap((p) =>
          p.shopId ? [{ id: p.shopId, name: p.shop }] : [],
        ),
      ].map((s) => [s.id, s]),
    ).values(),
  ];
  const options =
    type === "shop"
      ? shops.map((s) => ({ id: s.id, name: s.name }))
      : type === "sku"
        ? products.map((p) => ({
            id: p.skuId ?? p.id,
            name: p.name + " · " + (p.variant ?? p.id),
          }))
        : (catalog?.claims ?? []).map((c) => ({
            id: c.id,
            name:
              labelDefinitions[c.kind].name +
              " · " +
              (shops.find((s) => s.id === c.shopId)?.name ?? c.shopId) +
              (c.skuId ? " · " + c.skuId : ""),
          }));
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget,
      f = new FormData(form);
    setError("");
    validation.clear();
    setBusy(true);
    try {
      requestId.current ||= crypto.randomUUID();
      const file = f.get("evidence");
      let evidenceId: string | null = null;
      if (file instanceof File && file.size) {
        if (uploaded.current?.file !== file)
          uploaded.current = {
            file,
            id: (await uploadEvidence(file, "report")).id,
          };
        evidenceId = uploaded.current.id;
      }
      const result = await verificationRequest<{ id: string }>(
        "/reports",
        "POST",
        {
          requestId: requestId.current,
          targetType: type,
          targetId: target,
          reason: String(f.get("reason") ?? "").trim(),
          evidenceId,
        },
      );
      setSent(result.id);
      form.reset();
      requestId.current = "";
      uploaded.current = undefined;
      setReports(await verificationRequest<Receipt[]>("/reports"));
    } catch (e) {
      if (e instanceof VerificationRequestError && e.status === 409)
        requestId.current = "";
      validation.capture(e, form);
      setError(e instanceof Error ? e.message : "Không thể gửi báo cáo.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="verification-card trust-report-card" id="report">
      <div className="trust-report-head">
        <span className="trust-report-icon" aria-hidden="true">
          <Flag size={20} />
        </span>
        <div>
          <h2>{ui("Báo cáo thông tin xác minh")}</h2>
          <p>
            {ui("Nêu đúng gian hàng, SKU hoặc hồ sơ nhãn cần kiểm tra. Bằng chứng là tùy chọn. Danh tính người gửi và tệp đính kèm được giữ kín với công chúng.")}
          </p>
        </div>
      </div>
      {error && (
        <div role="alert" className="verification-error">
          <p>{ui(error)}</p>
          <button
            type="button"
            className="verification-button secondary"
            onClick={() => setRevision((x) => x + 1)}
          >
            {ui("Thử tải lại dữ liệu")}
          </button>
        </div>
      )}
      {sent && (
        <p role="status">
          Đã tiếp nhận báo cáo. Mã tiếp nhận: <strong>{sent}</strong>.
        </p>
      )}
      {!currentAccount() ? (
        <div className="trust-report-guest">
          <a className="verification-button" href="/account?view=signin">
            {ui("Đăng nhập để gửi báo cáo")}
          </a>
        </div>
      ) : (
        <div className="trust-report-grid">
          <form
            className="verification-form"
            onSubmit={submit}
            onChange={() => {
              requestId.current = "";
            }}
            aria-busy={busy}
          >
            <div className="trust-form-row">
              <label>
                Đối tượng báo cáo
                <select
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value);
                    setTarget("");
                    requestId.current = "";
                  }}
                >
                  <option value="shop">{ui("Gian hàng")}</option>
                  <option value="sku">SKU sản phẩm</option>
                  <option value="claim">{ui("Hồ sơ nhãn công khai")}</option>
                </select>
              </label>
              <label>
                Chọn đối tượng
                <select
                  required
                  name="targetId"
                  {...validation.field("targetId")}
                  value={target}
                  onChange={(e) => {
                    setTarget(e.target.value);
                    requestId.current = "";
                  }}
                >
                  <option value="">Chọn đối tượng cần kiểm tra</option>
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
                {validation.error("targetId")}
              </label>
            </div>
            {!options.length && (
              <p role="status" className="trust-report-empty-note">
                Chưa có đối tượng công khai thuộc loại này.
              </p>
            )}
            <label>
              Lý do báo cáo
              <textarea
                name="reason"
                required
                maxLength={2000}
                placeholder="Mô tả cụ thể thông tin chưa chính xác hoặc cần đội ngũ enab. kiểm tra lại…"
                {...validation.field("reason")}
              />
              {validation.error("reason")}
            </label>
            <label>
              Bằng chứng đính kèm (không bắt buộc)
              <FilePicker
                name="evidence"
                {...validation.field("evidence")}
                accept="image/jpeg,image/png,application/pdf"
              />
              {validation.error("evidence")}
            </label>
            <p className="verification-private trust-private-note">
              <Lock size={14} aria-hidden="true" />
              <span>
                PDF, PNG hoặc JPEG, tối đa 2 MB. Chỉ gửi tài liệu liên quan đến
                nội dung cần kiểm tra.
              </span>
            </p>
            <div className="trust-form-footer">
              <button
                className="verification-button"
                disabled={busy || !target}
              >
                <Send size={15} aria-hidden="true" />
                {busy ? ui("Đang gửi…") : "Gửi báo cáo"}
              </button>
              {!target && (
                <span className="trust-form-hint">
                  Chọn đối tượng cần kiểm tra ở trên để kích hoạt nút gửi.
                </span>
              )}
            </div>
          </form>
          <aside className="trust-report-aside" aria-label={ui("Cam kết xử lý báo cáo")}>
            <h3>{ui("Cách enab. xử lý báo cáo")}</h3>
            <ul>
              <li>
                <Lock size={16} aria-hidden="true" />
                <div>
                  <strong>{ui("Giữ kín danh tính")}</strong>
                  <p>
                    {ui("Thông tin người gửi và tệp bằng chứng chỉ dùng cho xét duyệt nội bộ, không hiển thị công khai.")}
                  </p>
                </div>
              </li>
              <li>
                <ShieldCheck size={16} aria-hidden="true" />
                <div>
                  <strong>{ui("Đối chiếu độc lập")}</strong>
                  <p>
                    {ui("Đội ngũ xác minh kiểm tra lại hồ sơ gốc, chứng từ và phạm vi nhãn đang công bố.")}
                  </p>
                </div>
              </li>
              <li>
                <CheckCircle2 size={16} aria-hidden="true" />
                <div>
                  <strong>{ui("Cấp mã theo dõi")}</strong>
                  <p>
                    {ui("Mỗi báo cáo đều có mã tiếp nhận riêng và cập nhật trạng thái ngay tại mục này.")}
                  </p>
                </div>
              </li>
            </ul>
          </aside>
        </div>
      )}
      {reports.length > 0 && (
        <>
          <h3>Báo cáo của bạn</h3>
          <ul className="verification-list">
            {reports.map((r) => (
              <li key={r.id}>
                <strong>{r.id}</strong>
                <p>
                  {(
                    {
                      open: "Đã tiếp nhận",
                      processing: "Đang xử lý",
                      needs_info: "Cần bổ sung",
                      closed: "Đã đóng",
                    } as Record<string, string>
                  )[r.status] ?? r.status}
                </p>
                <p>{r.reason}</p>
                {r.resolution && <p>{ui("Phản hồi:")} {r.resolution}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
