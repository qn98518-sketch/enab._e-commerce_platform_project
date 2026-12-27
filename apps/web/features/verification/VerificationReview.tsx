"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useState, type FormEvent } from "react";
import { labelDefinitions, type ClaimKind } from "@enab/shared/verification";
import { currentAccount } from "@/lib/auth/session";
import {
  downloadEvidence,
  verificationRequest,
  VerificationRequestError,
} from "./api";
import "./verification.css";
import { useVerificationValidation } from "./useVerificationValidation";
type Queue = {
  actorId: string;
  canAssign: boolean;
  assignments: {
    id: string;
    type: "claim" | "report";
    kind: ClaimKind | null;
    status: string;
    assigneeId: string | null;
    createdAt: string;
  }[];
  officers: { id: string; name: string }[];
  claims: {
    id: string;
    shopName: string;
    kind: ClaimKind;
    skuCode: string | null;
    status: string;
    summary: string;
    evidenceId: string;
    consentAt: string | null;
    withdrawnAt: string | null;
    submittedBy: string;
    ownerId: string;
  }[];
  reports: {
    id: string;
    status: string;
    targetType: string;
    targetId: string;
    reason: string;
    evidenceId: string | null;
  }[];
};
export default function VerificationReview() {
  const ui = useTranslation();
  const validation = useVerificationValidation();
  const [data, setData] = useState<Queue>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0),
    [notice, setNotice] = useState("");
  useEffect(() => {
    let live = true;
    const refresh = () => {
      if (currentAccount())
        void verificationRequest<Queue>("/review")
          .then((x) => {
            if (live) {
              setData(x);
              setError("");
            }
          })
          .catch((e) => {
            if (live) {
              if (
                e instanceof VerificationRequestError &&
                [401, 403].includes(e.status ?? 0)
              )
                setData(undefined);
              setError(e.message);
            }
          });
    };
    refresh();
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 60000);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
      clearInterval(timer);
    };
  }, [revision]);
  async function run(
    work: () => Promise<void>,
    form?: HTMLFormElement,
    key = "",
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    validation.clear();
    try {
      await work();
    } catch (e) {
      validation.capture(e, form, key);
      setError(e instanceof Error ? e.message : "Không thể xử lý.");
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>, id: string, report = false) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    void run(
      async () => {
        const decision = String(f.get("decision")),
          date = String(f.get("validUntil") ?? "");
        await verificationRequest(
          "/" + (report ? "reports" : "claims") + "/" + id + "/review",
          "PATCH",
          report
            ? { status: decision, resolution: String(f.get("resolution")) }
            : {
                decision,
                reason: String(f.get("reason")),
                ...(decision === "approved"
                  ? {
                      validUntil: date
                        ? new Date(date).toISOString()
                        : undefined,
                      summary: String(f.get("summary")),
                    }
                  : {}),
              },
        );
        form.reset();
        setNotice("Đã lưu kết quả xử lý.");
        setData(await verificationRequest<Queue>("/review"));
      },
      form,
      id,
    );
  }
  return (
    <section className="verification-page">
      <h1>Xét duyệt xác minh</h1>
      <p>
        Người xét duyệt chỉ xem và xử lý hồ sơ được phân công. Người phân công
        xem thông tin nhiệm vụ tối thiểu, không được xem bằng chứng nếu chưa
        được giao xét duyệt.
      </p>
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
            {ui("Thử lại")}
          </button>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      {!currentAccount() ? (
        <a href="/account?view=signin">Đăng nhập để kiểm tra quyền xét duyệt</a>
      ) : !data ? (
        !error && <p role="status">Đang kiểm tra quyền xét duyệt…</p>
      ) : (
        <>
          {data.canAssign && (
            <>
              <h2>Phân công nhiệm vụ</h2>
              {!data.assignments.length && <p>Không có nhiệm vụ đang mở.</p>}
              <ul className="verification-list">
                {data.assignments.map((task) => (
                  <li className="verification-card" key={task.type + task.id}>
                    <h3>
                      {task.type === "claim"
                        ? labelDefinitions[task.kind!].name
                        : "Báo cáo xác minh"}
                    </h3>
                    <p>
                      {task.id} · {task.status} ·{" "}
                      {new Date(task.createdAt).toLocaleString("vi-VN")}
                    </p>
                    <p>
                      Người xử lý:{" "}
                      {task.assigneeId
                        ? (data.officers.find((o) => o.id === task.assigneeId)
                            ?.name ?? "Không còn quyền xét duyệt")
                        : "Chưa phân công"}
                    </p>
                    <form
                      className="verification-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.currentTarget,
                          f = new FormData(form);
                        void run(
                          async () => {
                            await verificationRequest(
                              `/tasks/${task.type}/${task.id}/assignment`,
                              "PATCH",
                              {
                                assigneeId: String(f.get("assigneeId")) || null,
                                expectedAssigneeId: task.assigneeId,
                                reason: String(f.get("reason")),
                              },
                            );
                            setNotice(
                              "Đã lưu phân công. Quyền truy cập của người xử lý cũ được thu hồi.",
                            );
                            setData(
                              await verificationRequest<Queue>("/review"),
                            );
                          },
                          form,
                          "assign-" + task.id,
                        );
                      }}
                    >
                      <label>
                        Người xét duyệt
                        <select
                          name="assigneeId"
                          defaultValue={task.assigneeId ?? ""}
                          key={task.assigneeId ?? "none"}
                          {...validation.field(
                            "assigneeId",
                            "assign-" + task.id,
                          )}
                        >
                          <option value="">
                            Chưa phân công / Gỡ phân công
                          </option>
                          {data.officers.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                        {validation.error("assigneeId", "assign-" + task.id)}
                      </label>
                      <label>
                        Lý do phân công
                        <textarea
                          name="reason"
                          required
                          maxLength={2000}
                          {...validation.field("reason", "assign-" + task.id)}
                        />
                        {validation.error("reason", "assign-" + task.id)}
                      </label>
                      <button className="verification-button" disabled={busy}>
                        Lưu phân công
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </>
          )}
          <h2>Hồ sơ nhãn</h2>
          {!data.claims.length && <p>Chưa có hồ sơ được phân công cho bạn.</p>}
          <ul className="verification-list">
            {data.claims.map((c) => (
              <li className="verification-card" key={c.id}>
                <h3>
                  {labelDefinitions[c.kind].name} · {c.shopName}
                </h3>
                <p>
                  {c.id} · {c.status}
                  {c.skuCode ? " · SKU " + c.skuCode : ""}
                </p>
                <p>{c.summary}</p>
                <p>
                  {c.withdrawnAt
                    ? "Đã rút đồng thuận"
                    : c.consentAt
                      ? "Đã đồng ý công khai"
                      : "Chưa đồng ý công khai"}
                </p>
                <button
                  className="verification-button secondary"
                  disabled={busy}
                  onClick={() => void run(() => downloadEvidence(c.evidenceId))}
                >
                  Tải bằng chứng riêng
                </button>
                {[c.ownerId, c.submittedBy].includes(data.actorId) ? (
                  <p>Hồ sơ của bạn cần người xét duyệt độc lập xử lý.</p>
                ) : (
                  <form
                    className="verification-form"
                    onSubmit={(e) => submit(e, c.id)}
                  >
                    <label>
                      {ui("Quyết định")}
                      <select
                        name="decision"
                        defaultValue={
                          c.status === "approved" ? "revoked" : "needs_info"
                        }
                      >
                        {(c.status === "approved"
                          ? ["revoked"]
                          : ["needs_info", "approved", "rejected"]
                        ).map((v) => (
                          <option key={v} value={v}>
                            {
                              {
                                needs_info: "Yêu cầu bổ sung",
                                approved: "Duyệt",
                                rejected: "Từ chối",
                                revoked: "Thu hồi",
                              }[v]
                            }
                          </option>
                        ))}
                      </select>
                    </label>
                    {c.status !== "approved" && (
                      <>
                        <label>
                          Nội dung hoạt động được duyệt để công khai
                          <textarea
                            name="summary"
                            {...validation.field("summary", c.id)}
                            defaultValue={c.summary}
                            maxLength={2000}
                          />
                          {validation.error("summary", c.id)}
                        </label>
                        <label>
                          Thời hạn xác minh (khi duyệt)
                          <input
                            name="validUntil"
                            type="datetime-local"
                            {...validation.field("validUntil", c.id)}
                          />
                          {validation.error("validUntil", c.id)}
                        </label>
                      </>
                    )}
                    <label>
                      Lý do và kết quả kiểm tra
                      <textarea
                        name="reason"
                        required
                        maxLength={2000}
                        {...validation.field("reason", c.id)}
                      />
                      {validation.error("reason", c.id)}
                    </label>
                    <button className="verification-button" disabled={busy}>
                      {busy ? ui("Đang lưu…") : "Lưu quyết định"}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          <h2>Báo cáo cần kiểm tra</h2>
          {!data.reports.length && (
            <p>Chưa có báo cáo được phân công cho bạn.</p>
          )}
          <ul className="verification-list">
            {data.reports.map((r) => (
              <li className="verification-card" key={r.id}>
                <h3>{r.id}</h3>
                <p>
                  {r.targetType} · {r.targetId}
                </p>
                <p>{r.reason}</p>
                {r.evidenceId && (
                  <button
                    className="verification-button secondary"
                    disabled={busy}
                    onClick={() =>
                      void run(() => downloadEvidence(r.evidenceId!))
                    }
                  >
                    Tải bằng chứng riêng
                  </button>
                )}
                <form
                  className="verification-form"
                  onSubmit={(e) => submit(e, r.id, true)}
                >
                  <label>
                    {ui("Trạng thái")}
                    <select name="decision">
                      <option value="processing">{ui("Đang xử lý")}</option>
                      <option value="needs_info">{ui("Cần bổ sung")}</option>
                      <option value="closed">{ui("Đã đóng")}</option>
                    </select>
                  </label>
                  <label>
                    Phản hồi cho người báo cáo
                    <textarea
                      name="resolution"
                      required
                      maxLength={2000}
                      {...validation.field("resolution", r.id)}
                    />
                    {validation.error("resolution", r.id)}
                  </label>
                  <button className="verification-button" disabled={busy}>
                    {ui("Lưu phản hồi")}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
