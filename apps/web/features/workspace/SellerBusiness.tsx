"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useRef, useState } from "react";
import { sellerToolsRequest as api } from "./api";
import SellerFinance from "./SellerFinance";
import "./workspace.css";
type Expense = {
  id: string;
  incurredOn: string;
  amount: string;
  note: string;
  revision: number;
};
type Promotion = {
  id: string;
  code: string;
  title: string;
  enabled: boolean;
  publishedAt: string | null;
  revision: number;
  percent: number;
  minimum: string;
  cap: string;
  budget: string;
  maxUses: number;
  perUser: number;
  startsAt: string;
  endsAt: string;
  skus: string[];
};
type Review = {
  id: string;
  stars: number;
  body: string;
  reply: string | null;
  revision: number;
  name: string;
  orderNumber: string;
};
type Template = { id: string; title: string; body: string; revision: number };
type Stats = {
  currency: string;
  orders: number;
  units: string;
  revenue: string;
  refunds: number;
  refunded: string;
  returnedUnits: string;
  expense: string;
  estimatedProfit: string;
  serverNow: string;
  method: string;
  hasData: boolean;
};
const money = (v: string | number) => BigInt(v).toLocaleString("vi-VN") + " ₫";
const localTime = (s: string) => {
  const d = new Date(s);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
export default function SellerBusiness({
  shopId,
  group, initialTab,
}: {
 initialTab?:string;
  shopId: string;
  group?: "finance" | "customers" | "growth";
}) {
  const ui = useTranslation();
  const [tab, setTab] = useState(
      initialTab ? initialTab : group === "customers"
        ? "reviews"
        : group === "growth"
          ? "analytics"
          : "finance",
    ),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [offset, setOffset] = useState(0),
    [hasMore, setHasMore] = useState(false),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [expenses, setExpenses] = useState<Expense[]>([]),
    [promos, setPromos] = useState<Promotion[]>([]),
    [reviews, setReviews] = useState<Review[]>([]),
    [templates, setTemplates] = useState<Template[]>([]),
    [stats, setStats] = useState<Stats>(),
    [skus, setSkus] = useState<{ id: string; title: string; code: string }[]>(
      [],
    ),
    [productId, setProductId] = useState(""),
    [products, setProducts] = useState<
      { id: string; data: { name: string } }[]
    >([]),
    [editExpense, setEditExpense] = useState<Expense>(),
    [editPromo, setEditPromo] = useState<Promotion>(),
    [editTemplate, setEditTemplate] = useState<Template>();
  const key = useRef(crypto.randomUUID()),
    lastPayload = useRef(""),
    loadSeq = useRef(0);
  const qs = "?shopId=" + shopId,
    period =
      qs +
      "&offset=" +
      offset +
      (from ? "&from=" + from : "") +
      (to ? "&to=" + to : "");
  async function load() {
    const seq = ++loadSeq.current;
    setError("");
    if (tab === "finance") return;
    try {
      if (tab === "analytics") {
        const nextStats = await api<Stats>(
          "/analytics" + period + (productId ? "&productId=" + productId : ""),
        );
        if (seq !== loadSeq.current) return;
        setStats(nextStats);
        const ds = await import("./api");
        const nextProducts = await ds.workspaceRequest<
          { id: string; data: { name: string } }[]
        >("/drafts" + qs);
        if (seq !== loadSeq.current) return;
        setProducts(nextProducts);
        setHasMore(false);
      } else if (tab === "templates") {
        const res = await api<{ items: Template[] }>("/templates" + qs);
        if (seq !== loadSeq.current) return;
        setTemplates(res.items);
        setHasMore(false);
      } else {
        const v = await api<{ items: unknown[]; hasMore: boolean }>(
          "/" + tab + period,
        );
        if (seq !== loadSeq.current) return;
        setHasMore(v.hasMore);
        if (tab === "expenses") setExpenses(v.items as Expense[]);
        if (tab === "promotions") {
          setPromos(v.items as Promotion[]);
          const nextSkus = await api<
            { id: string; title: string; code: string }[]
          >("/skus" + qs);
          if (seq !== loadSeq.current) return;
          setSkus(nextSkus);
        }
        if (tab === "reviews") setReviews(v.items as Review[]);
      }
      if (seq === loadSeq.current) setLoaded(true);
    } catch (e) {
      if (seq === loadSeq.current) setError((e as Error).message);
    }
  }
  useEffect(() => {
    setLoaded(false);
    setEditExpense(undefined);
    setEditPromo(undefined);
    setEditTemplate(undefined);
    void load();
  }, [tab, shopId, offset, from, to, productId]);
  async function run(work: () => Promise<unknown>, message: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
      setNotice(message);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function requestKey(raw: unknown) {
    const current = JSON.stringify(raw);
    if (lastPayload.current && lastPayload.current !== current)
      key.current = crypto.randomUUID();
    lastPayload.current = current;
    return key.current;
  }
  const tabs = [
    ["finance", "Doanh thu / đối soát"],
    ["expenses", "Chi phí riêng"],
    ["analytics", "Thống kê"],
    ["promotions", "Mã ưu đãi shop"],
    ["reviews", "Phản hồi đánh giá"],
    ["templates", "Mẫu trả lời"],
  ].filter(
    ([id]) =>
      !group ||
      {
        finance: ["finance", "expenses"],
        customers: ["reviews", "templates"],
        growth: ["analytics", "promotions"],
      }[group].includes(id),
  );
  return (
    <section className="lam-workspace cuong-tools">
      {!initialTab && <nav aria-label={ui("Tài chính và phát triển")} className="review-actions">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            aria-pressed={tab === id}
            onClick={() => {
              setTab(id);
              setOffset(0);
              key.current = crypto.randomUUID();
              lastPayload.current = "";
            }}
          >
            {ui(String(label))}
          </button>
        ))}
      </nav>}
      {tab === "finance" ? (
        <SellerFinance shopId={shopId} />
      ) : (
        <>
          <h1>{tabs.find((t) => t[0] === tab)?.[1]}</h1>
          {error && (
            <div role="alert">
              <p>{ui(error)}</p>
              <button onClick={() => void load()}>{ui("Thử tải lại")}</button>
            </div>
          )}
          {notice && <p role="status">{ui(notice)}</p>}
          {!["templates"].includes(tab) && (
            <div className="review-actions ws-date-filters">
              <label>
                {ui("Từ ngày")}
                <input
                  type="date"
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
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setOffset(0);
                  }}
                />
              </label>
            </div>
          )}
          {!loaded && !error ? (
            <p role="status">{ui("Đang tải dữ liệu…")}</p>
          ) : (
            <>
              {tab === "expenses" && (
                <>
                  <p>
                    Chi phí này chỉ phục vụ ước tính cá nhân, không thay sổ đối
                    soát chính thức.
                  </p>
                  <form
                    key={editExpense?.id ?? "new"}
                    className="review-card"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget),
                        raw = {
                          incurredOn: String(f.get("date")),
                          amount: Number(f.get("amount")),
                          note: String(f.get("note")),
                        };
                      void run(async () => {
                        await api(
                          "/expenses" +
                            (editExpense ? "/" + editExpense.id : "") +
                            qs,
                          {
                            method: editExpense ? "PATCH" : "POST",
                            body: JSON.stringify({
                              ...raw,
                              ...(editExpense
                                ? { revision: editExpense.revision }
                                : { requestKey: requestKey(raw) }),
                            }),
                          },
                        );
                        setEditExpense(undefined);
                        key.current = crypto.randomUUID();
                        lastPayload.current = "";
                      }, "Đã lưu chi phí riêng.");
                    }}
                  >
                    <h2>{editExpense ? ui("Sửa chi phí") : ui("Thêm chi phí")}</h2>
                    <label>
                      {ui("Ngày phát sinh")}
                      <input
                        type="date"
                        name="date"
                        defaultValue={editExpense?.incurredOn}
                        required
                      />
                    </label>
                    <label>
                      {ui("Số tiền VND")}
                      <input
                        name="amount"
                        type="number"
                        step="1"
                        min="1"
                        max="1000000000000"
                        defaultValue={editExpense?.amount}
                        required
                      />
                    </label>
                    <label>
                      {ui("Ghi chú")}
                      <textarea
                        name="note"
                        maxLength={2000}
                        defaultValue={editExpense?.note}
                        required
                      />
                    </label>
                    <button disabled={busy}>{ui("Lưu chi phí")}</button>
                    {editExpense && (
                      <button
                        type="button"
                        onClick={() => setEditExpense(undefined)}
                      >
                        {ui("Thêm khoản mới")}
                      </button>
                    )}
                  </form>
                  {!expenses.length ? (
                    <p>{ui("Chưa có chi phí trong kỳ.")}</p>
                  ) : (
                    expenses.map((x) => (
                      <article key={x.id} className="review-card">
                        <p>
                          {x.incurredOn} · {money(x.amount)} · {x.note}
                        </p>
                        <button onClick={() => setEditExpense(x)}>
                          {ui("Sửa khoản này")}
                        </button>
                      </article>
                    ))
                  )}
                </>
              )}
              {tab === "analytics" && stats && (
                <>
                  <label>
                    {ui("Sản phẩm")}
                    <select
                      value={productId}
                      onChange={(e) => setProductId(e.target.value)}
                    >
                      <option value="">{ui("Tất cả sản phẩm")}</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.data.name || p.id}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p>{stats.method}</p>
                  <p>
                    {ui("Cập nhật")} {new Date(stats.serverNow).toLocaleString("vi-VN")}{" "}
                    · {stats.currency}
                  </p>
                  {!stats.hasData ? (
                    <div className="review-card">
                      <h2>{ui("Chưa có giao dịch phù hợp")}</h2>
                      <p>
                        Đổi khoảng ngày hoặc sản phẩm để xem dữ liệu thực tế.
                      </p>
                    </div>
                  ) : (
                    <div className="cuong-metrics">
                      {(
                        [
                          ["Đơn hoàn tất", String(stats.orders), "count"],
                          ["Số lượng bán", stats.units, "count"],
                          ["Doanh thu hàng hóa", money(stats.revenue), "gross"],
                          ["Số lượng hoàn", stats.returnedUnits, "count"],
                          ["Tiền hoàn thực tế", money(stats.refunded), "count"],
                          ["Chi phí riêng", money(stats.expense), "count"],
                          [
                            "Ước tính sau hoàn và chi phí riêng",
                            money(stats.estimatedProfit),
                            "net",
                          ],
                        ] as const
                      ).map(([k, v, metric]) => (
                        <article
                          className="review-card"
                          data-metric={metric}
                          key={k}
                        >
                          <h2>{k}</h2>
                          <strong>{v}</strong>
                        </article>
                      ))}
                    </div>
                  )}
                  <p>
                    Ước tính không phải khoản được chi; chưa bao gồm phí/điều
                    chỉnh chưa đối soát. Khi lọc một sản phẩm, chi phí riêng vẫn
                    thuộc toàn shop trong kỳ.
                  </p>
                </>
              )}
              {tab === "promotions" && (
                <>
                  <form
                    className="review-card"
                    key={editPromo?.id ?? "new"}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      void run(async () => {
                        const startDate = new Date(String(f.get("start"))),
                          endDate = new Date(String(f.get("end")));
                        if (
                          Number.isNaN(startDate.getTime()) ||
                          Number.isNaN(endDate.getTime())
                        )
                          throw Error(
                            "Chọn thời gian bắt đầu và kết thúc hợp lệ.",
                          );
                        const raw = {
                          code: String(f.get("code")).trim().toUpperCase(),
                          title: String(f.get("title")),
                          startsAt: startDate.toISOString(),
                          endsAt: endDate.toISOString(),
                          percent: Number(f.get("percent")),
                          minimum: Number(f.get("minimum")),
                          cap: Number(f.get("cap")),
                          budget: Number(f.get("budget")),
                          maxUses: Number(f.get("maxUses")),
                          perUser: Number(f.get("perUser")),
                          skus: f.getAll("sku"),
                          funding: "seller",
                        };
                        await api(
                          "/promotions" +
                            (editPromo ? "/" + editPromo.id : "") +
                            qs,
                          {
                            method: editPromo ? "PATCH" : "POST",
                            body: JSON.stringify({
                              ...raw,
                              requestKey: requestKey(raw),
                              ...(editPromo
                                ? { revision: editPromo.revision }
                                : {}),
                            }),
                          },
                        );
                        setEditPromo(undefined);
                        key.current = crypto.randomUUID();
                        lastPayload.current = "";
                      }, "Đã lưu nháp ưu đãi. Chưa bật công khai.");
                    }}
                  >
                    <h2>
                      {editPromo ? ui("Sửa nháp ưu đãi") : ui("Tạo mã ưu đãi shop")}
                    </h2>
                    <p>
                      Shop tài trợ. Điều kiện đã công bố được giữ nguyên; muốn
                      đổi điều kiện hãy tạo mã mới.
                    </p>
                    <label>
                      {ui("Mã")}
                      <input
                        name="code"
                        pattern="[A-Za-z0-9_-]+"
                        maxLength={40}
                        defaultValue={editPromo?.code}
                        required
                      />
                    </label>
                    <label>
                      {ui("Tên ưu đãi")}
                      <input
                        name="title"
                        maxLength={200}
                        defaultValue={editPromo?.title}
                        required
                      />
                    </label>
                    <label>
                      {ui("Bắt đầu")}
                      <input
                        name="start"
                        type="datetime-local"
                        defaultValue={
                          editPromo ? localTime(editPromo.startsAt) : ""
                        }
                        required
                      />
                    </label>
                    <label>
                      {ui("Kết thúc")}
                      <input
                        name="end"
                        type="datetime-local"
                        defaultValue={
                          editPromo ? localTime(editPromo.endsAt) : ""
                        }
                        required
                      />
                    </label>
                    {[
                      ["percent", "Phần trăm giảm", editPromo?.percent, 1, 100],
                      [
                        "minimum",
                        "Tiền hàng tối thiểu",
                        editPromo?.minimum ?? 0,
                        0,
                        1e12,
                      ],
                      ["cap", "Giảm tối đa VND/lượt", editPromo?.cap, 1, 1e12],
                      ["budget", "Ngân sách VND", editPromo?.budget, 1, 1e12],
                      [
                        "maxUses",
                        "Tổng lượt sử dụng",
                        editPromo?.maxUses,
                        1,
                        100000,
                      ],
                      [
                        "perUser",
                        "Lượt/tài khoản",
                        editPromo?.perUser ?? 1,
                        1,
                        1000,
                      ],
                    ].map(([name, label, value, min, max]) => (
                      <label key={String(name)}>
                        {ui(String(label))}
                        <input
                          name={String(name)}
                          type="number"
                          step="1"
                          min={Number(min)}
                          max={Number(max)}
                          defaultValue={value as string | number | undefined}
                          required
                        />
                      </label>
                    ))}
                    <fieldset>
                      <legend>{ui("SKU được áp dụng")}</legend>
                      {!skus.length ? (
                        <p>{ui("Chưa có SKU được phép bán.")}</p>
                      ) : (
                        skus.map((s) => (
                          <label key={s.id}>
                            <input
                              type="checkbox"
                              name="sku"
                              value={s.id}
                              defaultChecked={editPromo?.skus.includes(s.id)}
                            />
                            {s.title} · {s.code}
                          </label>
                        ))
                      )}
                    </fieldset>
                    <button disabled={busy || !skus.length}>{ui("Lưu nháp mã")}</button>
                    {editPromo && (
                      <button
                        type="button"
                        onClick={() => setEditPromo(undefined)}
                      >
                        {ui("Tạo mã mới")}
                      </button>
                    )}
                  </form>
                  {!promos.length ? (
                    <p>{ui("Chưa có ưu đãi của shop trong kỳ.")}</p>
                  ) : (
                    promos.map((v) => (
                      <article key={v.id} className="review-card">
                        <h2>
                          {v.code} · {v.title}
                        </h2>
                        <p>
                          {v.percent}{ui("% · Giảm tối đa")} {money(v.cap)} {ui("· Ngân sách")}{" "}
                          {money(v.budget)}
                        </p>
                        <p>
                          {v.enabled ? ui("Đang bật") : ui("Đang tắt")} ·{" "}
                          {v.publishedAt
                            ? ui("Đã công bố điều kiện")
                            : ui("Chưa công bố")}
                        </p>
                        <p>
                          {new Date(v.startsAt).toLocaleString("vi-VN")} →{" "}
                          {new Date(v.endsAt).toLocaleString("vi-VN")}
                        </p>
                        <div className="review-actions">
                          {!v.publishedAt && !v.enabled && (
                            <button onClick={() => setEditPromo(v)}>
                              {ui("Sửa nháp")}
                            </button>
                          )}
                          <button
                            disabled={busy}
                            onClick={() =>
                              void run(
                                () =>
                                  api("/promotions/" + v.id + "/status" + qs, {
                                    method: "POST",
                                    body: JSON.stringify({
                                      revision: v.revision,
                                      enabled: !v.enabled,
                                    }),
                                  }),
                                v.enabled
                                  ? "Đã tạm dừng mã."
                                  : "Đã bật mã theo điều kiện đã lưu.",
                              )
                            }
                          >
                            {v.enabled ? ui("Tạm dừng") : ui("Bật mã")}
                          </button>
                        </div>
                      </article>
                    ))
                  )}
                </>
              )}
              {tab === "reviews" &&
                (!reviews.length ? (
                  <p>{ui("Chưa có đánh giá công khai phù hợp.")}</p>
                ) : (
                  reviews.map((r) => (
                    <form
                      key={r.id + ":" + r.revision}
                      className="review-card"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const body = String(
                          new FormData(e.currentTarget).get("reply"),
                        );
                        void run(
                          () =>
                            api("/reviews/" + r.id + "/reply" + qs, {
                              method: "POST",
                              body: JSON.stringify({
                                revision: r.revision,
                                body,
                              }),
                            }),
                          "Đã lưu phản hồi; giữ nguyên đánh giá của người mua.",
                        );
                      }}
                    >
                      <h2>
                        {r.name} · EN-{r.orderNumber}
                      </h2>
                      <p>
                        {r.stars}/5 · {r.body}
                      </p>
                      <label>
                        {ui("Phản hồi của shop")}
                        <textarea
                          name="reply"
                          defaultValue={r.reply ?? ""}
                          maxLength={3000}
                          required
                        />
                      </label>
                      <button disabled={busy}>{ui("Lưu phản hồi")}</button>
                    </form>
                  ))
                ))}
              {tab === "templates" && (
                <>
                  <p>
                    Mẫu chỉ điền vào ô soạn tin. Bạn kiểm tra người nhận và sửa
                    nội dung trước khi bấm Gửi.
                  </p>
                  <form
                    className="review-card"
                    key={editTemplate?.id ?? "new"}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget),
                        raw = {
                          title: String(f.get("title")),
                          body: String(f.get("body")),
                        };
                      void run(async () => {
                        await api("/templates" + qs, {
                          method: "POST",
                          body: JSON.stringify({
                            ...raw,
                            requestKey: editTemplate?.id ?? requestKey(raw),
                            ...(editTemplate
                              ? { revision: editTemplate.revision }
                              : {}),
                          }),
                        });
                        setEditTemplate(undefined);
                        key.current = crypto.randomUUID();
                        lastPayload.current = "";
                      }, "Đã lưu mẫu trả lời.");
                    }}
                  >
                    <label>
                      {ui("Tên mẫu")}
                      <input
                        name="title"
                        maxLength={100}
                        defaultValue={editTemplate?.title}
                        required
                      />
                    </label>
                    <label>
                      {ui("Nội dung")}
                      <textarea
                        name="body"
                        maxLength={1200}
                        defaultValue={editTemplate?.body}
                        required
                      />
                    </label>
                    <button disabled={busy}>{ui("Lưu mẫu")}</button>
                    {editTemplate && (
                      <button
                        type="button"
                        onClick={() => setEditTemplate(undefined)}
                      >
                        {ui("Tạo mẫu khác")}
                      </button>
                    )}
                  </form>
                  {templates.map((t) => (
                    <article className="review-card" key={t.id}>
                      <h2>{t.title}</h2>
                      <p>{t.body}</p>
                      <button onClick={() => setEditTemplate(t)}>
                        {ui("Sửa mẫu")}
                      </button>
                    </article>
                  ))}
                  <a href="/messages">{ui("Mở hộp thư")}</a>
                </>
              )}
              {!["analytics", "templates"].includes(tab) && (
                <div className="review-actions">
                  <button
                    disabled={!offset}
                    onClick={() => setOffset(Math.max(0, offset - 25))}
                  >
                    {ui("Trang trước")}
                  </button>
                  <button
                    disabled={!hasMore}
                    onClick={() => setOffset(offset + 25)}
                  >
                    {ui("Trang sau")}
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
