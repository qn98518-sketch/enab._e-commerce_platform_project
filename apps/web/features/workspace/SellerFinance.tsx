"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import FilePicker from "@/features/seller/FilePicker";
import { useEffect, useRef, useState } from "react";
import { currentAccount, sessionChanged } from "@/lib/auth/session";
import {
  financeProofInput,
  financeDecision,
  sellerPeriod,
} from "@enab/shared/seller-tools";
import { sellerToolsRequest as api } from "./api";
import "./workspace.css";
type Settlement = {
  id: string;
  starts_on: string;
  ends_on: string;
  status: string;
  net_vnd: string;
};
type Payout = {
  id: string;
  settlement_id: string;
  destination_id: string;
  amount: string;
  status: string;
  masked_label: string;
  paid_at: string | null;
  external_ref: string | null;
  provider: string;
};
type Proof = {
  id: string;
  kind: string;
  status: string;
  amount: string;
  reference: string;
  note: string;
  submitted_by: string;
  settlement_id: string | null;
  payout_id: string | null;
  destination_id: string | null;
  decision_reason: string | null;
  file_name: string;
};
type Entry = {
  id: string;
  order_id: string;
  order_no: string;
  kind: string;
  amount: string;
  reason: string;
};
type Order = {
  id: string;
  order_no: string;
  status: string;
  merchandise: string;
  items: { sku: string; name: string; quantity: number; price: string }[];
};
type Data = {
  expected: string;
  gross: string;
  merchandise: string;
  shipping: string;
  collected: string;
  paid: string;
  currency: string;
  serverNow: string;
  method: string;
  orders: number;
  settlements: Settlement[];
  payouts: Payout[];
  proofs: Proof[];
  destinations: {
    id: string;
    masked_label: string;
    verified_at: string | null;
  }[];
  hasMore: boolean;
};
const money = (n: string | number) => BigInt(n).toLocaleString("vi-VN") + " ₫";
const names: Record<string, string> = {
  open: "Đang lập",
  disputed: "Đang tra soát",
  approved: "Đã duyệt",
  paid: "Đã ghi nhận chi",
  pending: "Chờ đối soát",
  succeeded: "Đã ghi nhận chi",
  failed: "Thất bại",
  submitted: "Chờ duyệt",
  rejected: "Từ chối",
  destination: "Xác minh nơi nhận",
  entry: "Dòng sổ",
  settlement: "Chốt kỳ",
  payout: "Chứng từ chi",
};
function FinanceEntryFields({
  shop,
  entryKind,
}: {
  shop: string;
  entryKind: string;
}) {
  const ui = useTranslation();
  const [q, setQ] = useState(""),
    [offset, setOffset] = useState(0),
    [order, setOrder] = useState(""),
    [data, setData] = useState<{
      orders: {
        id: string;
        order_no: string;
        merchandise: string;
        status: string;
      }[];
      entries: {
        id: string;
        order_id: string;
        order_no: string;
        kind: string;
        amount: string;
      }[];
      refunds: {
        id: string;
        order_id: string;
        amount: string;
        external_ref: string | null;
      }[];
      hasMore: boolean;
    }>(),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      void api<typeof data>(
        "/finance/options?shopId=" +
          shop +
          "&offset=" +
          offset +
          "&q=" +
          encodeURIComponent(q),
      )
        .then((v) => {
          if (live) {
            setData(v);
            setError("");
          }
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [shop, q, offset]);
  return (
    <>
      <label>
        {ui("Tìm theo mã đơn")}
        <input
          value={q}
          onChange={(e) => {
            if (/^(EN-)?[0-9]*$/i.test(e.target.value)) {
              setQ(e.target.value);
              setOffset(0);
            }
          }}
          placeholder="EN-123"
          maxLength={40}
        />
      </label>
      {error && <p role="alert">{ui(error)}</p>}
      <label>
        {ui("Đơn liên quan")}
        <select
          name="orderId"
          required
          value={order}
          onChange={(e) => setOrder(e.target.value)}
        >
          <option value="">{ui("Chọn đơn của gian hàng")}</option>
          {data?.orders.map((o) => (
            <option value={o.id} key={o.id}>
              EN-{o.order_no} {ui("· Tiền hàng")} {money(o.merchandise)}
            </option>
          ))}
        </select>
      </label>
      {entryKind === "adjustment" && (
        <label>
          {ui("Dòng sổ gốc cần tra soát")}
          <select name="sourceEntryId" required key={order}>
            <option value="">{ui("Chọn dòng sổ gốc của đơn")}</option>
            {data?.entries
              .filter((l) => l.order_id === order)
              .map((l) => (
                <option value={l.id} key={l.id}>
                  EN-{l.order_no} · {l.kind} · {money(l.amount)}
                </option>
              ))}
          </select>
        </label>
      )}
      {entryKind === "refund" && (
        <label>
          {ui("Khoản hoàn tiền thực tế")}
          <select name="refundId" required key={order}>
            <option value="">{ui("Chọn khoản hoàn đã được xác nhận")}</option>
            {data?.refunds
              .filter((r) => r.order_id === order)
              .map((r) => (
                <option value={r.id} key={r.id}>
                  {r.external_ref ?? ui("Khoản hoàn đã đối soát")} ·{" "}
                  {money(r.amount)}
                </option>
              ))}
          </select>
        </label>
      )}
      <div className="review-actions">
        <button
          type="button"
          disabled={!offset}
          onClick={() => setOffset(Math.max(0, offset - 50))}
        >
          {ui("Đơn trước")}
        </button>
        <button
          type="button"
          disabled={!data?.hasMore}
          onClick={() => setOffset(offset + 50)}
        >
          {ui("Đơn sau")}
        </button>
      </div>
    </>
  );
}
export default function SellerFinance({
  shopId,
  review = false, panel,
}: {
  shopId?: string;
  review?: boolean; panel?: string;
}) {
  const ui = useTranslation();
  const [actor, setActor] = useState<string | null | undefined>(),
    [shops, setShops] = useState<{ id: string; name: string; own: boolean }[]>(
      [],
    ),
    [shop, setShop] = useState(shopId ?? ""),
    [allowed, setAllowed] = useState(!review),
    [snapshot, setSnapshot] = useState<{ scope: string; value: Data }>(),
    [loading, setLoading] = useState(false),
    [shopsLoading, setShopsLoading] = useState(true),
    [loadError, setLoadError] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [offset, setOffset] = useState(0),
    [filter, setFilter] = useState(()=>panel==="reconcile"||new URLSearchParams(location.search).get("filter")==="disputed"?"disputed":""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [period, setPeriod] = useState(""),
    [detail, setDetail] = useState<{
      period: Settlement;
      entries: Entry[];
      orders: Order[];
      hasMore: boolean;
    }>(),
    [lineOffset, setLineOffset] = useState(0),
    [kind, setKind] = useState("entry"),
    [entryKind, setEntryKind] = useState("sale"),
    [proof, setProof] = useState<Proof>();
  const openKey = useRef(crypto.randomUUID()),
    payoutKey = useRef(crypto.randomUUID()),
    proofKey = useRef(crypto.randomUUID()),
    lastProof = useRef(""),
    loadVersion = useRef(0),
    activeQuery = useRef("");
  useEffect(() => {
    let prior: string | null | undefined;
    const refresh = () => {
      const next = currentAccount()?.id ?? null;
      if (prior !== next) {
        setSnapshot(undefined);
        setLoadError("");
        setBusy(false);
        setProof(undefined);
        setDetail(undefined);
        setShops([]);
        setError("");
        setNotice("");
        prior = next;
      }
      setActor(next);
    };
    refresh();
    window.addEventListener(sessionChanged, refresh);
    return () => window.removeEventListener(sessionChanged, refresh);
  }, []);
  useEffect(() => {
    if (!actor) return;
    let live = true;
    setShopsLoading(true);
    void api<{ review: boolean; shops: typeof shops }>("/finance-shops")
      .then((v) => {
        if (!live) return;
        setAllowed(!review || v.review);
        const list = v.shops.filter((s) =>
          review ? !s.own : s.own && (!shopId || s.id === shopId),
        );
        setShops(list);
        setShop((old) =>
          list.some((s) => s.id === old) ? old : (list[0]?.id ?? ""),
        );
      })
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setShopsLoading(false);
      });
    return () => {
      live = false;
    };
  }, [actor, review, shopId]);
  const qs =
    "?shopId=" + encodeURIComponent(shop) + (review ? "&review=1" : "");
  const scopeKey = JSON.stringify([actor, shop, review]);
  const queryKey = JSON.stringify([
    scopeKey,
    offset,
    from,
    to,
    filter,
    allowed,
  ]);
  const data = snapshot?.scope === scopeKey ? snapshot.value : undefined;
  async function load() {
    if (
      !actor ||
      !shop ||
      !allowed ||
      shopsLoading ||
      activeQuery.current !== queryKey
    )
      return;
    const version = ++loadVersion.current;
    const current = () =>
      version === loadVersion.current &&
      activeQuery.current === queryKey &&
      currentAccount()?.id === actor;
    setLoading(true);
    setLoadError("");
    const dates = sellerPeriod.safeParse({
      from: from || undefined,
      to: to || undefined,
    });
    if (!dates.success) {
      setLoadError(dates.error.issues[0].message);
      setLoading(false);
      return;
    }
    try {
      const value = await api<Data>(
        "/finance" +
          qs +
          "&offset=" +
          offset +
          (from ? "&from=" + from : "") +
          (to ? "&to=" + to : "") +
          "&status=" +
          filter,
      );
      if (current()) setSnapshot({ scope: scopeKey, value });
    } catch (e) {
      if (current()) setLoadError((e as Error).message);
    } finally {
      if (current()) setLoading(false);
    }
  }
  useEffect(() => {
    setSnapshot(undefined);
    setLoading(false);
    setLoadError("");
    setPeriod("");
    setDetail(undefined);
    setProof(undefined);
    setLineOffset(0);
    setError("");
    setNotice("");
  }, [scopeKey]);
  useEffect(() => {
    activeQuery.current = queryKey;
    setPeriod("");
    setDetail(undefined);
    setProof(undefined);
    void load();
    return () => {
      activeQuery.current = "";
      loadVersion.current++;
    };
  }, [queryKey, shopsLoading]);
  useEffect(() => {
    if (!period) return;
    let live = true;
    void api<typeof detail>(
      `/finance/settlements/${period}` + qs + "&offset=" + lineOffset,
    )
      .then((v) => {
        if (live) setDetail(v);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [period, lineOffset, data]);
  async function run(work: () => Promise<unknown>, success: string) {
    if (busy) return;
    const submittedForm =
      document.activeElement instanceof HTMLElement
        ? document.activeElement.closest("form")
        : null;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      setNotice(success);
      await load();
    } catch (e) {
      setError((e as Error).message);
      if (submittedForm?.isConnected) {
        const field =
          submittedForm.querySelector<HTMLElement>(":invalid") ??
          submittedForm.querySelector<HTMLElement>("input, select, textarea");
        field?.focus();
      }
    } finally {
      setBusy(false);
    }
  }
  if (actor === undefined) return <p role="status">{ui("Đang kiểm tra tài khoản…")}</p>;
  if (!actor)
    return (
      <section className="lam-workspace">
        <h1>{ui("Tài chính gian hàng")}</h1>
        <a
          href={
            "/account?view=signin&next=" +
            encodeURIComponent(location.pathname + location.search)
          }
        >
          {ui("Đăng nhập để tiếp tục")}
        </a>
      </section>
    );
  if (!shopsLoading && !allowed)
    return <p role="alert">Bạn không có quyền đối soát tài chính.</p>;
  return (
    <section className="lam-workspace cuong-tools">
      <h1>{review ? ui("Đối soát tài chính độc lập") : ui("Doanh thu và đối soát")}</h1>
      <p>
        Đối soát và ghi nhận thủ công có chứng từ. Chức năng này không thực hiện
        chuyển tiền ngân hàng.
      </p>
      {!panel && <nav className="review-actions">
        <a
          href={
            "/seller?" +
            new URLSearchParams({
              section: "shop",
              ...(shop ? { shopId: shop } : {}),
            }).toString()
          }
        >
          {ui("Thông tin và nơi nhận tiền")}
        </a>
        <a href="/admin?section=finance">{ui("Khu vực đối soát độc lập")}</a>
        <a
          href={
            "/seller?" +
            new URLSearchParams({
              section: "finance",
              ...(shop ? { shopId: shop } : {}),
            }).toString()
          }
        >
          {ui("Tài chính gian hàng")}
        </a>
      </nav>}
      <label>
        {ui("Gian hàng")}
        <select
          value={shop}
          disabled={busy || shopsLoading || Boolean(shopId && !review)}
          onChange={(e) => {
            setShop(e.target.value);
            setOffset(0);
          }}
        >
          {shops.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      {(error || loadError) && (
        <div role="alert">
          <p>{loadError || error}</p>
          <button type="button" onClick={() => void load()} disabled={loading}>
            {ui("Tải lại dữ liệu")}
          </button>
          <p>
            {loadError
              ? "Sửa bộ lọc để tải lại. Kết quả lần tải trước có thể chưa khớp bộ lọc hiện tại; các thao tác ghi tạm khóa."
              : ui("Nội dung đang nhập được giữ nguyên.")}
          </p>
        </div>
      )}
      {notice && <p role="status">{ui(notice)}</p>}
      {!!shops.length && (
        <div className="review-actions finance-filters">
          <label>
            {ui("Từ ngày")}
            <input
              type="date"
              disabled={busy}
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setOffset(0);
              }}
            />
          </label>
          <label>
            {ui("Đến trước ngày")}
            <input
              type="date"
              disabled={busy}
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setOffset(0);
              }}
            />
          </label>
          <label>
            {ui("Trạng thái hiển thị")}
            <select
              value={filter}
              disabled={busy}
              onChange={(e) => {
                setFilter(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">{ui("Tất cả")}</option>
              {["open", "disputed", "approved", "paid"].map((v) => (
                <option key={v} value={v}>
                  {names[v]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setFrom("");
              setTo("");
              setFilter("");
              setOffset(0);
            }}
          >
            {ui("Xóa bộ lọc")}
          </button>
        </div>
      )}
      {loading && <p role="status">{ui("Đang tải dữ liệu tài chính…")}</p>}
      {shopsLoading ? (
        <p role="status">Đang kiểm tra gian hàng và quyền truy cập…</p>
      ) : !shops.length ? (
        <p>Chưa có gian hàng được phép truy cập.</p>
      ) : !data ? (
        !loading && (
          <p>
            Chưa tải được dữ liệu tài chính. Bạn có thể sửa hoặc xóa bộ lọc để
            thử lại.
          </p>
        )
      ) : (
        <>
          <p>{data.method}</p>
          <p>
            {ui("Cập nhật:")} {new Date(data.serverNow).toLocaleString("vi-VN")} ·{" "}
            {data.currency}
          </p>
          {(!panel||panel==="overview")&&<><div className="cuong-metrics ws-finance-metrics">
            {(
              [
                ["Doanh thu hàng hóa trước mã", data.gross, "gross"],
                ["Tiền hàng sau mã", data.merchandise, "net"],
                ["Phí vận chuyển đã thu", data.shipping, "shipping"],
                ["Dự kiến chi: kỳ đã duyệt", data.expected, "payout"],
                ["Đã ghi nhận chi trong kỳ", data.paid, "payout"],
              ] as const
            ).map(([label, value, metric]) => (
              <article className="review-card" data-metric={metric} key={label}>
                <h2>{ui(label)}</h2>
                <strong>{money(value)}</strong>
              </article>
            ))}
          </div>
          {data.orders === 0 && (
            <p>Chưa có đơn hoàn tất đã thu đủ tiền trong kỳ đã chọn.</p>
          )}
          </>} {(!panel||panel==="bank")&&<section className="review-card">
            <h2>{ui("Nơi nhận tiền")}</h2>
            {!data.destinations.length ? (
              <p>{ui("Chưa lưu thông tin nhận tiền.")}</p>
            ) : (
              data.destinations.map((d) => (
                <p key={d.id}>
                  {d.masked_label} ·{" "}
                  {d.verified_at ? ui("Đã đối chiếu độc lập") : ui("Chưa đối chiếu")} {ui("· mã")} {d.id}
                </p>
              ))
            )}
          </section>}
          {(!panel||panel==="settlement"||panel==="reconcile")&&<>
          {!review && panel!=="reconcile" && (
            <form
              className="review-card ws-finance-form"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void run(async () => {
                  const v = await api<{ id: string }>(
                    "/finance/settlements" + qs,
                    {
                      method: "POST",
                      body: JSON.stringify({
                        requestKey: openKey.current,
                        from: String(f.get("from")),
                        to: String(f.get("to")),
                      }),
                    },
                  );
                  openKey.current = crypto.randomUUID();
                  setPeriod(v.id);
                }, "Đã mở kỳ để lập sổ. Chưa phải xác nhận chi.");
              }}
            >
              <h2>{ui("Lập kỳ đối soát")}</h2>
              <p>
                Kỳ không chồng lấn; ngày kết thúc không bao gồm trong kỳ và
                không vượt ngày hiện tại.
              </p>
              <label>
                {ui("Ngày bắt đầu")}
                <input name="from" type="date" required />
              </label>
              <label>
                {ui("Đến trước ngày")}
                <input name="to" type="date" required />
              </label>
              <button disabled={busy || loading || !!loadError}>{ui("Mở kỳ")}</button>
            </form>
          )}
          <section className="review-card">
            <h2>{ui("Lịch sử đối soát và chi trả")}</h2>
            {data.settlements
              .filter((s) => !filter || s.status === filter)
              .map((s) => (
                <article key={s.id}>
                  <h3>
                    {String(s.starts_on).slice(0, 10)} {ui("→ trước")}{" "}
                    {String(s.ends_on).slice(0, 10)}
                  </h3>
                  <p>
                    {names[s.status]} {ui("· Sổ dự kiến")} {money(s.net_vnd)}
                  </p>
                  <button
                    onClick={() => {
                      setPeriod(s.id);
                      setLineOffset(0);
                    }}
                  >
                    {ui("Chi tiết kỳ và dòng hàng")}
                  </button>
                  {data.payouts
                    .filter((p) => p.settlement_id === s.id)
                    .map((p) => (
                      <div key={p.id}>
                        <p>
                          {ui("Khoản")} {p.id} · {money(p.amount)} · {names[p.status]}
                        </p>
                        <p>
                          {p.masked_label} {ui("· Ngày chi:")}{" "}
                          {p.paid_at
                            ? new Date(p.paid_at).toLocaleString("vi-VN")
                            : ui("Chưa xác nhận")}{" "}
                          {ui("· Tham chiếu:")} {p.external_ref ?? ui("Chưa có")}
                        </p>
                        {p.status === "pending" && (
                          <p>
                            Chưa rõ kết quả: đối chiếu khoản hiện có, không tạo
                            lệnh mới.
                          </p>
                        )}
                      </div>
                    ))}
                </article>
              ))}
            {!data.settlements.length && (
              <p>Chưa có kỳ đối soát trong phạm vi ngày đã chọn.</p>
            )}
            <div className="review-actions">
              <button
                disabled={!offset}
                onClick={() => setOffset(Math.max(0, offset - 25))}
              >
                {ui("Trang trước")}
              </button>
              <button
                disabled={!data.hasMore}
                onClick={() => setOffset(offset + 25)}
              >
                {ui("Trang sau")}
              </button>
            </div>
          </section>
          {detail && (
            <section className="review-card">
              <h2>{ui("Chi tiết kỳ")}</h2>
              <p>
                {ui("Mã")} {detail.period.id} · {names[detail.period.status]} {ui("· Tổng sổ")}{" "}
                {money(detail.period.net_vnd)}
              </p>
              <h3>{ui("Dòng sổ chính thức")}</h3>
              {!detail.entries.length ? (
                <p>{ui("Chưa có dòng sổ được duyệt.")}</p>
              ) : (
                detail.entries.map((l) => (
                  <article key={l.id}>
                    <p>
                      EN-{l.order_no} · {l.kind} · {money(l.amount)}
                    </p>
                    <p>{l.reason}</p>
                    <p>
                      {ui("Dòng")} {l.id} {ui("· Đơn")} {l.order_id}
                    </p>
                  </article>
                ))
              )}
              <h3>{ui("Đơn hoàn tất trong kỳ")}</h3>
              {detail.orders.map((o) => (
                <article key={o.id}>
                  <p>
                    EN-{o.order_no} {ui("· Tiền hàng")} {money(o.merchandise)} {ui("· mã")}{" "}
                    {o.id}
                  </p>
                  {o.items.map((i, n) => (
                    <p key={n}>
                      {i.sku} · {i.name} × {i.quantity} · {money(i.price)}
                    </p>
                  ))}
                </article>
              ))}
              <div className="review-actions">
                <button
                  disabled={!lineOffset}
                  onClick={() => setLineOffset(Math.max(0, lineOffset - 50))}
                >
                  {ui("Dòng trước")}
                </button>
                <button
                  disabled={!detail.hasMore}
                  onClick={() => setLineOffset(lineOffset + 50)}
                >
                  {ui("Dòng sau")}
                </button>
              </div>
              {!review && detail.period.status === "approved" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    void run(async () => {
                      await api("/finance/payouts" + qs, {
                        method: "POST",
                        body: JSON.stringify({
                          requestKey: payoutKey.current,
                          settlementId: detail.period.id,
                          destinationId: String(f.get("destination")),
                        }),
                      });
                      payoutKey.current = crypto.randomUUID();
                    }, "Đã ghi yêu cầu chờ đối soát. Không có giao dịch chuyển tiền tự động.");
                  }}
                >
                  <label>
                    {ui("Nơi nhận đã đối chiếu")}
                    <select name="destination" required>
                      <option value="">{ui("Chọn nơi nhận")}</option>
                      {data.destinations
                        .filter((d) => d.verified_at)
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.masked_label}
                          </option>
                        ))}
                    </select>
                  </label>
                  <button disabled={busy || loading || !!loadError}>
                    {ui("Ghi yêu cầu chi thủ công")}
                  </button>
                </form>
              )}
            </section>
          )}
          {!review && (
            <form
              className="review-card ws-finance-form"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  file = f.get("file") as File;
                if (!file?.size || file.size > 2097152) {
                  setError("Chọn ảnh hoặc PDF tối đa 2 MB.");
                  return;
                }
                void run(async () => {
                  const content = await new Promise<string>((ok, bad) => {
                    const r = new FileReader();
                    r.onload = () => ok(String(r.result));
                    r.onerror = bad;
                    r.readAsDataURL(file);
                  });
                  const raw: Record<string, unknown> = {
                    requestKey: proofKey.current,
                    kind,
                    amount: Number(f.get("amount")),
                    reference: String(f.get("reference")),
                    note: String(f.get("note")),
                    occurredAt: new Date(
                      String(f.get("occurredAt")),
                    ).toISOString(),
                    attachment: { filename: file.name, content },
                  };
                  for (const k of [
                    "settlementId",
                    "orderId",
                    "sourceEntryId",
                    "refundId",
                    "destinationId",
                    "payoutId",
                    "entryKind",
                  ])
                    if (f.has(k)) raw[k] = String(f.get(k));
                  const fingerprint = JSON.stringify({
                    ...raw,
                    requestKey: undefined,
                  });
                  if (lastProof.current && lastProof.current !== fingerprint)
                    proofKey.current = crypto.randomUUID();
                  lastProof.current = fingerprint;
                  raw.requestKey = proofKey.current;
                  const parsed = financeProofInput.safeParse(raw);
                  if (!parsed.success)
                    throw Error(parsed.error.issues[0].message);
                  await api("/finance/proofs" + qs, {
                    method: "POST",
                    body: JSON.stringify(parsed.data),
                  });
                  proofKey.current = crypto.randomUUID();
                  lastProof.current = "";
                }, "Đã gửi chứng từ. Chờ người đối soát độc lập kiểm tra.");
              }}
            >
              <h2>{ui("Gửi chứng từ / yêu cầu tra soát")}</h2>
              <label>
                {ui("Loại chứng từ")}
                <select value={kind} onChange={(e) => setKind(e.target.value)}>
                  {["destination", "entry", "settlement", "payout"].map((k) => (
                    <option key={k} value={k}>
                      {names[k]}
                    </option>
                  ))}
                </select>
              </label>
              {kind === "destination" ? (
                <label>
                  {ui("Nơi nhận")}
                  <select name="destinationId" required>
                    {data.destinations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.masked_label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label>
                  {ui("Kỳ đối soát")}
                  <select
                    name="settlementId"
                    required
                    value={period}
                    onChange={(e) => {
                      setPeriod(e.target.value);
                      setLineOffset(0);
                    }}
                  >
                    <option value="">{ui("Chọn kỳ")}</option>
                    {data.settlements.map((s) => (
                      <option key={s.id} value={s.id}>
                        {String(s.starts_on).slice(0, 10)} · {names[s.status]} ·{" "}
                        {money(s.net_vnd)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {kind === "entry" && (
                <>
                  <label>
                    {ui("Loại dòng sổ")}
                    <select
                      name="entryKind"
                      value={entryKind}
                      onChange={(e) => setEntryKind(e.target.value)}
                    >
                      <option value="sale">{ui("Tiền hàng đã thu")}</option>
                      <option value="fee">{ui("Phí thực tế (số âm)")}</option>
                      <option value="refund">{ui("Phần hoàn thực tế (số âm)")}</option>
                      <option value="adjustment">{ui("Tra soát / bút toán bù")}</option>
                    </select>
                  </label>
                  <FinanceEntryFields shop={shop} entryKind={entryKind} />
                  <p>
                    Không áp phí mẫu. Điều chỉnh tạo dòng bù có liên kết, giữ
                    nguyên dòng gốc.
                  </p>
                </>
              )}
              {kind === "payout" && (
                <label>
                  {ui("Khoản đang chờ đối soát")}
                  <select name="payoutId" required>
                    {data.payouts
                      .filter(
                        (p) =>
                          p.status === "pending" && p.settlement_id === period,
                      )
                      .map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.id} · {money(p.amount)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <label>
                {ui("Số tiền VND")}{" "}
                {kind === "destination" ? ui("(0 cho xác minh nơi nhận)") : ""}
                <input
                  name="amount"
                  type="number"
                  step="1"
                  required
                  key={kind}
                  defaultValue={kind === "destination" ? 0 : undefined}
                  readOnly={kind === "destination"}
                />
              </label>
              <label>
                {ui("Tham chiếu chứng từ / sự kiện")}
                <input name="reference" maxLength={150} required />
              </label>
              <label>
                {ui("Thời điểm trên chứng từ")}
                <input type="datetime-local" name="occurredAt" required />
              </label>
              <label>
                Nội dung, căn cứ và phần chênh lệch cần tra soát
                <textarea name="note" minLength={3} maxLength={2000} required />
              </label>
              <label>
                {ui("Tệp chứng từ riêng tư")}
                <FilePicker
                  name="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  required
                />
              </label>
              <button disabled={busy || loading || !!loadError}>
                {ui("Gửi để đối soát độc lập")}
              </button>
            </form>
          )}
          <section className="review-card">
            <h2>{ui("Chứng từ và kết quả xử lý")}</h2>
            {!data.proofs.length ? (
              <p>{ui("Chưa có chứng từ.")}</p>
            ) : (
              data.proofs.map((f) => (
                <article key={f.id}>
                  <h3>
                    {names[f.kind]} · {names[f.status]}
                  </h3>
                  <p>
                    {money(f.amount)} · {f.reference} · {f.note}
                  </p>
                  {f.decision_reason && <p>{ui("Phản hồi:")} {f.decision_reason}</p>}
                  <div className="review-actions">
                    <button
                      onClick={() =>
                        void api<Blob>(`/finance/proofs/${f.id}/file`)
                          .then((blob) => {
                            const u = URL.createObjectURL(blob),
                              a = document.createElement("a");
                            a.href = u;
                            a.download = f.file_name;
                            a.click();
                            setTimeout(() => URL.revokeObjectURL(u), 3000);
                          })
                          .catch((e) => setError(e.message))
                      }
                    >
                      {ui("Tải chứng từ riêng tư")}
                    </button>
                    {review &&
                      f.status === "submitted" &&
                      f.submitted_by !== actor && (
                        <button onClick={() => setProof(f)}>
                          {ui("Đối chiếu và quyết định")}
                        </button>
                      )}
                  </div>
                </article>
              ))
            )}
          </section>
          </>} {proof && review && (
            <form
              className="review-card ws-finance-form"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  raw = {
                    decision: String(f.get("decision")),
                    reason: String(f.get("reason")),
                    ...(f.get("observedAccount")
                      ? { observedAccount: String(f.get("observedAccount")) }
                      : {}),
                  },
                  parsed = financeDecision.safeParse(raw);
                if (!parsed.success) {
                  const issue = parsed.error.issues[0];
                  setNotice("");
                  setError(issue.message);
                  const field = e.currentTarget.elements.namedItem(
                    String(issue.path[0]),
                  );
                  if (field instanceof HTMLElement) field.focus();
                  return;
                }
                void run(async () => {
                  await api(`/finance/proofs/${proof.id}/decision`, {
                    method: "POST",
                    body: JSON.stringify(parsed.data),
                  });
                  setProof(undefined);
                }, "Đã ghi quyết định. Các thay đổi sổ/chi trả được ghi một lần.");
              }}
            >
              <h2>{ui("Đối chiếu chứng từ")} {proof.reference}</h2>
              <p>
                {proof.note} · {money(proof.amount)}
              </p>
              <label>
                {ui("Quyết định")}
                <select name="decision">
                  <option value="rejected">{ui("Từ chối / yêu cầu nộp lại")}</option>
                  <option value="approved">{ui("Đã kiểm tra, đồng ý")}</option>
                </select>
              </label>
              {proof.kind === "destination" && (
                <label>
                  Số tài khoản đọc từ chứng từ (chỉ đối chiếu, không lưu vào
                  nhật ký)
                  <input
                    name="observedAccount"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={30}
                  />
                </label>
              )}
              <label>
                {ui("Căn cứ quyết định")}
                <textarea
                  required
                  minLength={3}
                  maxLength={2000}
                  name="reason"
                />
              </label>
              <button disabled={busy || loading || !!loadError}>
                {ui("Ghi quyết định")}
              </button>
              <button type="button" onClick={() => setProof(undefined)}>
                {ui("Đóng")}
              </button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
