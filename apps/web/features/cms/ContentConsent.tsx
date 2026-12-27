"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { PublicCms } from "@enab/shared/cms";
import { currentAccount, sessionChanged } from "@/lib/auth/session";
import { cmsRequest } from "./api";
import "./cms.css";
type Consent = {
  id: string;
  purpose: string;
  version: string;
  expires_at: string;
  consented_at: string;
  withdrawn_at: string | null;
  content_id?: string;
  title?: string;
};
type Preview = {
  entry: PublicCms & { dataRevision: number; status: string };
  canConsent: boolean;
  consentActive: boolean;
  consents: Consent[];
};
export default function ContentConsent({ id }: { id: string }) {
  const [actor, setActor] = useState<string | null | undefined>(),
    [preview, setData] = useState<Preview>(),
    [consents, setConsents] = useState<Consent[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [retry, setRetry] = useState(0),
    [busy, setBusy] = useState(false);
  const data = preview?.entry.id === id ? preview : undefined;
  const request = useRef({ input: "", key: "" });
  useEffect(() => {
    const refresh = () => {
      setActor(currentAccount()?.id ?? null);
      setData(undefined);
      setConsents([]);
      setError("");
    };
    refresh();
    window.addEventListener(sessionChanged, refresh);
    return () => window.removeEventListener(sessionChanged, refresh);
  }, []);
  useEffect(() => {
    if (!actor) return;
    const ac = new AbortController();
    setData(undefined);
    setConsents([]);
    setLoading(true);
    setError("");
    void (
      id
        ? cmsRequest<Preview>("/entries/" + encodeURIComponent(id), {
            signal: ac.signal,
          }).then((v) => {
            if (!ac.signal.aborted) setData(v);
          })
        : cmsRequest<Consent[]>("/consents", { signal: ac.signal }).then(
            (v) => {
              if (!ac.signal.aborted) setConsents(v);
            },
          )
    )
      .catch((e) => {
        if (!ac.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [actor, id, retry]);
  function nonce(input: unknown) {
    const s = JSON.stringify({ actor, id, input });
    if (request.current.input !== s)
      request.current = { input: s, key: crypto.randomUUID() };
    return request.current.key;
  }
  async function agree(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!data || data.entry.id !== id || busy) return;
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget),
      input = {
        accepted: true,
        purpose: "story",
        dataRevision: data.entry.dataRevision,
        expiresAt: new Date(String(f.get("expiresAt"))).toISOString(),
        version: "publication-v1",
      };
    try {
      await cmsRequest("/entries/" + id + "/consents", {
        method: "POST",
        body: JSON.stringify({ ...input, requestKey: nonce(input) }),
      });
      setRetry((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function withdraw(consent: Consent) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await cmsRequest("/consents/" + consent.id + "/withdraw", {
        method: "POST",
        body: JSON.stringify({ requestKey: nonce({ withdraw: consent.id }) }),
      });
      setRetry((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (actor === undefined)
    return (
      <p className="shell" role="status">
        Đang kiểm tra tài khoản…
      </p>
    );
  if (!actor)
    return (
      <section className="shell cms-consent">
        <h1>Đồng thuận công bố nội dung</h1>
        <p>
          Đăng nhập để đọc nội dung liên quan đến bạn và tự quyết định phạm vi
          công bố.
        </p>
        <a
          className="cta"
          href={
            "/account?view=signin&next=" +
            encodeURIComponent("/content/consent" + (id ? "?id=" + id : ""))
          }
        >
          Đăng nhập
        </a>
      </section>
    );
  return (
    <section className="shell cms-consent">
      <nav aria-label="Đường dẫn">
        <a href="/account">Tài khoản</a>
        <span aria-hidden="true"> / </span>
        <a href="/content/consent">Đồng thuận công bố</a>
      </nav>
      <h1>{data?.entry.title ?? "Đồng thuận công bố nội dung"}</h1>
      {error && (
        <div className="cms-error" role="alert">
          {error}
          <button onClick={() => setRetry((n) => n + 1)}>Thử lại</button>
        </div>
      )}
      {loading ? (
        <p role="status">Đang tải nội dung…</p>
      ) : data ? (
        <>
          <article className="cms-surface">
            <p>
              Phiên bản nội dung {data.entry.version} · Lần cập nhật{" "}
              {data.entry.dataRevision}
            </p>
            {data.entry.data.image && (
              <figure>
                <img
                  src={data.entry.data.image}
                  alt={data.entry.data.alt}
                  referrerPolicy="no-referrer"
                />
                <figcaption>{data.entry.data.imageCredit}</figcaption>
              </figure>
            )}
            <h2>{data.entry.title}</h2>
            <p>{data.entry.data.summary}</p>
            <div className="cms-text">{data.entry.body}</div>
            {data.entry.data.sourceLabel && (
              <p>Nguồn: {data.entry.data.sourceLabel}</p>
            )}
          </article>
          {data.canConsent ? (
            <form
              className="cms-surface cms-form"
              onSubmit={(e) => void agree(e)}
            >
              <h2>Quyết định của bạn</h2>
              <p>
                Việc đồng ý áp dụng cho đúng nội dung ở trên, mục đích công bố
                câu chuyện trên enab và thời hạn bạn chọn. Bạn có thể thu hồi;
                đồng ý công bố không tạo nhãn xác minh hoặc cấp quyền bán.
              </p>
              <label>
                Có hiệu lực đến
                <input
                  type="datetime-local"
                  required
                  name="expiresAt"
                  disabled={busy}
                />
              </label>
              <label className="cms-checkbox">
                <input required type="checkbox" disabled={busy} />
                Tôi đã đọc nội dung và đồng ý cho công bố theo mục đích và thời
                hạn trên.
              </label>
              <button className="cta" disabled={busy}>
                {busy ? "Đang lưu…" : "Ghi nhận đồng ý công bố"}
              </button>
            </form>
          ) : (
            <p className="cms-surface">
              Chỉ chủ thể được gắn với nội dung này mới được ghi nhận đồng
              thuận. Người xét duyệt có thể xem trước để kiểm tra.
            </p>
          )}
          <ConsentRows rows={data.consents} busy={busy} withdraw={withdraw} />
        </>
      ) : !error ? (
        <ConsentRows rows={consents} busy={busy} withdraw={withdraw} />
      ) : null}
    </section>
  );
}
function ConsentRows({
  rows,
  busy,
  withdraw,
}: {
  rows: Consent[];
  busy: boolean;
  withdraw: (c: Consent) => Promise<void>;
}) {
  return (
    <section className="cms-surface">
      <h2>Lịch sử đồng thuận của bạn</h2>
      {rows.length ? (
        rows.map((c) => (
          <article className="cms-consent-row" key={c.id}>
            <div>
              <h3>{c.title ?? "Đồng thuận công bố nội dung"}</h3>
              <p>
                Mục đích:{" "}
                {c.purpose === "story"
                  ? "Công bố câu chuyện"
                  : "Báo cáo tác động"}{" "}
                · Hiệu lực đến {new Date(c.expires_at).toLocaleString("vi-VN")}
              </p>
              <p>
                {c.withdrawn_at
                  ? "Đã thu hồi"
                  : Date.parse(c.expires_at) <= Date.now()
                    ? "Đã hết hạn"
                    : "Đang có hiệu lực"}
              </p>
              {c.content_id && (
                <a href={"/content/consent?id=" + c.content_id}>
                  Đọc nội dung đã đồng ý
                </a>
              )}
            </div>
            {!c.withdrawn_at && Date.parse(c.expires_at) > Date.now() && (
              <button disabled={busy} onClick={() => void withdraw(c)}>
                Thu hồi đồng thuận này
              </button>
            )}
          </article>
        ))
      ) : (
        <p>Chưa có đồng thuận công bố được ghi nhận.</p>
      )}
    </section>
  );
}
