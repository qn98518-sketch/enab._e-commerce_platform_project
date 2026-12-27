"use client";

import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  FileText,
  Info,
  MessageCircle,
  Package,
  Send,
  Store,
  XCircle,
} from "lucide-react";
import { readLocal, tryWrite } from "@/lib/storage/demoStore";
import { money, type Product } from "@/features/catalog/model";
import QuoteFollowup, { type Followup } from "./QuoteFollowup";
import "./quotes.css";

const storageKey = "enab-rfqs-v1";
const notesLimit = 800;
const statuses = {
  pending: { label: "Chờ phản hồi", tone: "pt-warning" },
  capacity: { label: "Đã xác nhận khả năng cung ứng", tone: "pt-info" },
  quoted: { label: "Đã báo giá", tone: "pt-success" },
  declined: { label: "Đã từ chối", tone: "rq-declined" },
} as const;

type Status = keyof typeof statuses;
type Go = (url: string) => void;
type Draft = {
  product: string;
  quantity: string;
  province: string;
  date: string;
  notes: string;
};
type Quote = {
  unitPrice: number;
  terms: string;
  delivery: string;
  tier?: { quantity: number; price: number };
};
type Request = {
  id: string;
  item: Pick<Product, "id" | "name" | "shop" | "image" | "variant">;
  quantity: number;
  province: string;
  date: string;
  notes: string;
  created: string;
  status: Status;
  quote?: Quote;
  followup?: Followup;
};

function rfqUrl(view: string, options: Record<string, string> = {}) {
  return "/business?" + new URLSearchParams({ view, ...options });
}

function readRequests(): Request[] {
  const stored = readLocal<unknown>(storageKey, []);
  return Array.isArray(stored) ? stored : [];
}

function localDate(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function tomorrow() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return localDate(date);
}

const displayDate = (date: string) => date.split("-").reverse().join("/");
const number = new Intl.NumberFormat("vi-VN");

function Feedback({
  text,
  type = "info",
}: {
  text: string;
  type?: "info" | "success" | "error";
}) {
  const Icon =
    type === "success" ? CheckCircle2 : type === "error" ? XCircle : Info;
  return (
    <div
      className={
        "pt-feedback " + (type === "error" ? "rq-error" : "pt-" + type)
      }
      role={type === "error" ? "alert" : "status"}
    >
      <Icon size={18} aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

function ProductCard({ item }: { item: Request["item"] }) {
  const ui = useTranslation();
  return (
    <div className="rq-product">
      <img src={item.image} alt="" width={64} height={64} />
      <div>
        <strong>{ui(item.name)}</strong>
        {item.variant && <p className="pt-muted">{item.variant}</p>}
        <p className="rq-supplier">
          <Store size={15} aria-hidden="true" />
          {ui(item.shop)}
        </p>
      </div>
    </div>
  );
}

function RequestFacts({
  request,
}: {
  request: Pick<Request, "quantity" | "province" | "date" | "notes">;
}) {
  const ui = useTranslation();
  return (
    <>
      <dl className="rq-facts">
        <div>
          <dt>{ui("Số lượng")}</dt>
          <dd>{number.format(request.quantity)} {ui("sản phẩm")}</dd>
        </div>
        <div>
          <dt>{ui("Tỉnh / thành phố giao hàng")}</dt>
          <dd>{request.province}</dd>
        </div>
        <div>
          <dt>{ui("Ngày giao mong muốn")}</dt>
          <dd>{displayDate(request.date)}</dd>
        </div>
      </dl>
      {request.notes && (
        <div className="rq-notes">
          <strong>{ui("Ghi chú")}</strong>
          <p>{request.notes}</p>
        </div>
      )}
    </>
  );
}

function NewRequest({
  products,
  preselected,
  initialNotes,
  go,
  save,
}: {
  products: Product[];
  preselected: string;
  initialNotes: string;
  go: Go;
  save: (request: Request) => boolean;
}) {
  const ui = useTranslation();
  const [draft, setDraft] = useState<Draft>({
    product: preselected,
    quantity: "",
    province: "",
    date: "",
    notes: initialNotes,
  });
  const [review, setReview] = useState(false);
  const [error, setError] = useState("");
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const item = products.find((product) => product.id === draft.product);
  const quantity = Number(draft.quantity);
  const minDate = tomorrow();
  const facts = {
    quantity,
    province: draft.province.trim(),
    date: draft.date,
    notes: draft.notes.trim(),
  };

  function setField(key: keyof Draft, value: string) {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setError("");
  }

  function changeStep(next: boolean) {
    setError("");
    setReview(next);
    requestAnimationFrame(() => stepHeading.current?.focus());
  }

  function valid() {
    if (!item) {
      setError("Vui lòng chọn một sản phẩm đang có trong danh mục.");
      return false;
    }
    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > 1000000 ||
      !facts.province ||
      facts.date < tomorrow()
    ) {
      setError(
        "Nhập số lượng từ 1 đến 1.000.000, tỉnh / thành phố và ngày giao từ ngày mai trở đi.",
      );
      return false;
    }
    return true;
  }

  function onReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (valid()) changeStep(true);
  }

  function send() {
    if (!item || !valid()) return;
    const suffix = Array.from(
      crypto.getRandomValues(new Uint16Array(2)),
      (part) => part.toString(16).padStart(4, "0"),
    ).join("");
    const id = "RFQ-" + suffix.toUpperCase();
    const { name, shop, image, variant } = item;
    if (
      !save({
        id,
        item: { id: item.id, name, shop, image, variant },
        ...facts,
        created: localDate(new Date()),
        status: "pending",
      })
    ) {
      setError("Không thể lưu yêu cầu trên trình duyệt này. Vui lòng thử lại.");
      return;
    }
    go(rfqUrl("requests", { id, sent: "1" }));
  }

  return (
    <div className="rq-compose">
      <section
        className="pt-card pt-panel rq-panel"
        aria-labelledby="rq-step-title"
      >
        <ol className="rq-steps" aria-label={ui("Các bước gửi yêu cầu")}>
          <li aria-current={review ? undefined : "step"}>
            <span>1</span> {ui("Nhu cầu mua")}
          </li>
          <li aria-current={review ? "step" : undefined}>
            <span>2</span> {ui("Kiểm tra và gửi")}
          </li>
        </ol>
        <h2 id="rq-step-title" ref={stepHeading} tabIndex={-1}>
          {review ? ui("Kiểm tra yêu cầu") : ui("Thông tin mua hàng")}
        </h2>
        {review ? (
          <>
            {item && <ProductCard item={item} />}
            <RequestFacts request={facts} />
            <Feedback text="Yêu cầu sẽ xuất hiện trong hộp thư mô phỏng của nhà cung cấp." />
            {error && <Feedback type="error" text={error} />}
            <div className="rq-actions">
              <button
                type="button"
                className="pt-button pt-outline"
                onClick={() => changeStep(false)}
              >
                <ArrowLeft size={18} aria-hidden="true" /> {ui("Chỉnh sửa")}
              </button>
              <button
                type="button"
                className="pt-button pt-primary"
                onClick={send}
              >
                <Send size={18} aria-hidden="true" /> {ui("Gửi yêu cầu báo giá")}
              </button>
            </div>
          </>
        ) : products.length === 0 ? (
          <div className="rq-empty">
            <p>{ui("Danh mục hiện chưa có sản phẩm để yêu cầu báo giá.")}</p>
            <button
              type="button"
              className="pt-button pt-outline"
              onClick={() => go("/")}
            >
              {ui("Về Marketplace")}
            </button>
          </div>
        ) : (
          <form className="pt-form" onSubmit={onReview}>
            <label>
              {ui("Sản phẩm")}
              <select
                required
                value={item ? draft.product : ""}
                onChange={(event) => setField("product", event.target.value)}
              >
                <option value="" disabled>
                  {ui("Chọn sản phẩm")}
                </option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {ui(product.name)}
                    {product.variant ? " – " + product.variant : ""} ·{" "}
                    {ui(product.shop)}
                  </option>
                ))}
              </select>
            </label>
            <div className="pt-form-row">
              <label>
                {ui("Số lượng dự kiến (sản phẩm)")}
                <input
                  type="number"
                  min={1}
                  max={1000000}
                  step={1}
                  required
                  placeholder={ui("Ví dụ 200")}
                  value={draft.quantity}
                  onChange={(event) => setField("quantity", event.target.value)}
                />
              </label>
              <label>
                {ui("Ngày giao mong muốn")}
                <input
                  type="date"
                  min={minDate}
                  required
                  value={draft.date}
                  onChange={(event) => setField("date", event.target.value)}
                />
              </label>
            </div>
            <label>
              {ui("Tỉnh / thành phố giao hàng")}
              <input
                required
                maxLength={100}
                placeholder={ui("Ví dụ Hà Nội")}
                value={draft.province}
                onChange={(event) => setField("province", event.target.value)}
              />
            </label>
            <label>
              {ui("Ghi chú")} <small>{ui("(tùy chọn)")}</small>
              <textarea
                rows={3}
                maxLength={notesLimit}
                placeholder={ui("Quy cách, tùy chỉnh hoặc đóng gói")}
                value={draft.notes}
                onChange={(event) => setField("notes", event.target.value)}
              />
            </label>
            {error && <Feedback type="error" text={error} />}
            <button className="pt-button pt-primary" type="submit">
              {ui("Kiểm tra yêu cầu")} <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>
        )}
      </section>
      <aside className="pt-card pt-panel rq-aside">
        <h2>{ui("Nhà cung cấp")}</h2>
        {item ? (
          <ProductCard item={item} />
        ) : (
          <p className="pt-muted">
            {ui("Chọn sản phẩm để xem gian hàng nhận yêu cầu.")}
          </p>
        )}
        <div className="rq-aside-note">
          <Package size={20} aria-hidden="true" />
          <p>
            {ui("Gian hàng sẽ xác nhận giá, số lượng có thể cung ứng và lịch giao trước khi đặt hàng.")}
          </p>
        </div>
      </aside>
    </div>
  );
}

function SellerResponse({
  request,
  update,
}: {
  request: Request;
  update: (id: string, status: Status, quote?: Quote) => boolean;
}) {
  const ui = useTranslation();
  const [showQuote, setShowQuote] = useState(false);
  const [error, setError] = useState("");
  const quoteHeading = useRef<HTMLHeadingElement>(null);

  function respond(status: Status, quote?: Quote) {
    if (update(request.id, status, quote)) {
      setError("");
      setShowQuote(false);
    } else {
      setError(
        "Không thể lưu phản hồi. Kiểm tra trạng thái yêu cầu và thử lại.",
      );
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const unitPrice = Number(data.get("unitPrice"));
    const terms = String(data.get("terms") ?? "").trim();
    const delivery = String(data.get("delivery") ?? "");
    if (
      !Number.isSafeInteger(unitPrice) ||
      unitPrice < 1 ||
      !Number.isSafeInteger(unitPrice * request.quantity) ||
      !terms ||
      delivery < localDate(new Date())
    ) {
      setError(
        "Nhập đơn giá hợp lệ, điều kiện báo giá và ngày giao từ hôm nay trở đi.",
      );
      return;
    }
    const quantity = Number(data.get("tierQuantity")),
      price = Number(data.get("tierPrice"));
    if (
      (quantity || price) &&
      (!Number.isSafeInteger(quantity) ||
        quantity <= request.quantity ||
        !Number.isSafeInteger(price) ||
        price <= 0 ||
        price >= unitPrice)
    ) {
      setError(
        "Mốc số lượng cần cao hơn yêu cầu hiện tại và đơn giá cần thấp hơn giá gốc.",
      );
      return;
    }
    respond("quoted", {
      unitPrice,
      terms,
      delivery,
      tier: quantity ? { quantity, price } : undefined,
    });
  }

  if (request.status === "declined" || request.status === "quoted") return null;

  return (
    <div className="rq-response">
      {showQuote ? (
        <>
          <h3 ref={quoteHeading} tabIndex={-1}>
            {ui("Soạn báo giá")}
          </h3>
          <form className="pt-form" onSubmit={submit}>
            <div className="pt-form-row">
              <label>
                {ui("Đơn giá (₫ / sản phẩm)")}
                <input
                  name="unitPrice"
                  type="number"
                  min={1}
                  max={1000000000}
                  step={1}
                  required
                />
              </label>
              <label>
                {ui("Ngày giao dự kiến")}
                <input
                  name="delivery"
                  type="date"
                  min={localDate(new Date())}
                  required
                />
              </label>
            </div>
            <details className="rq-extra">
              <summary>{ui("Giá theo số lượng (tùy chọn)")}</summary>
              <div className="pt-form-row">
                <label>
                  {ui("Từ số lượng")}
                  <input
                    name="tierQuantity"
                    type="number"
                    min={request.quantity + 1}
                    max={1000000}
                  />
                </label>
                <label>
                  {ui("Đơn giá ưu đãi (₫)")}
                  <input
                    type="number"
                    name="tierPrice"
                    min={1}
                    max={1000000000}
                  />
                </label>
              </div>
            </details>
            <label>
              {ui("Điều kiện báo giá")}
              <textarea
                name="terms"
                required
                maxLength={800}
                rows={3}
                placeholder={ui("Phí giao hàng, thanh toán hoặc hiệu lực báo giá")}
              />
            </label>
            <div className="rq-actions">
              <button
                className="pt-button pt-outline"
                type="button"
                onClick={() => {
                  setShowQuote(false);
                  setError("");
                }}
              >
                {ui("Hủy soạn báo giá")}
              </button>
              <button className="pt-button pt-primary" type="submit">
                <Send size={18} aria-hidden="true" /> {ui("Gửi báo giá")}
              </button>
            </div>
          </form>
        </>
      ) : (
        <>
          <h3>{ui("Phản hồi của nhà cung cấp")}</h3>
          <div className="rq-actions">
            {request.status === "pending" && (
              <button
                type="button"
                className="pt-button pt-primary"
                onClick={() => respond("capacity")}
              >
                {ui("Xác nhận khả năng cung ứng")}
              </button>
            )}
            {request.status === "capacity" && (
              <button
                type="button"
                className="pt-button pt-primary"
                onClick={() => {
                  setError("");
                  setShowQuote(true);
                  requestAnimationFrame(() => quoteHeading.current?.focus());
                }}
              >
                {ui("Soạn báo giá")}
              </button>
            )}
            <button
              type="button"
              className="pt-button pt-outline"
              onClick={() => respond("declined")}
            >
              {ui("Từ chối yêu cầu")}
            </button>
          </div>
        </>
      )}
      {error && <Feedback type="error" text={error} />}
    </div>
  );
}

function RequestList({
  requests,
  selected,
  seller,
  go,
}: {
  requests: Request[];
  selected?: Request;
  seller: boolean;
  go: Go;
}) {
  const ui = useTranslation();
  return (
    <section className="pt-card rq-list" aria-labelledby="rq-list-title">
      <div className="rq-list-title">
        <h2 id="rq-list-title">{seller ? ui("Yêu cầu đến") : ui("Lịch sử yêu cầu")}</h2>
        <p className="pt-muted">{number.format(requests.length)} {ui("yêu cầu")}</p>
      </div>
      <ul>
        {requests.map((request) => (
          <li key={request.id}>
            <button
              type="button"
              className="rq-list-item"
              aria-current={request.id === selected?.id ? "true" : undefined}
              onClick={() =>
                go(rfqUrl(seller ? "inbox" : "requests", { id: request.id }))
              }
            >
              <span>
                <small>
                  {request.id} · {displayDate(request.created)}
                </small>
                <strong>{ui(request.item.name)}</strong>
                <span className={"pt-status " + statuses[request.status].tone}>
                  {ui(statuses[request.status].label)}
                </span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RequestDetail({
  request,
  seller,
  go,
  update,
  saveFollowup,
  canRequestAgain,
}: {
  request: Request;
  seller: boolean;
  go: Go;
  update: (id: string, status: Status, quote?: Quote) => boolean;
  saveFollowup: (id: string, changes: Partial<Followup>) => boolean;
  canRequestAgain: boolean;
}) {
  const ui = useTranslation();
  const { quote } = request;
  const status = statuses[request.status];
  return (
    <section
      className="pt-card pt-panel rq-panel rq-detail"
      aria-labelledby="rq-detail-title"
    >
      <div className="rq-detail-top">
        <div>
          <p className="rq-code">{request.id}</p>
          <h2 id="rq-detail-title">{ui("Chi tiết yêu cầu")}</h2>
        </div>
        <span className={"pt-status " + status.tone} role="status">
          {ui(status.label)}
        </span>
      </div>
      <ProductCard item={request.item} />
      <RequestFacts request={request} />
      {quote && (
        <section className="rq-quote" aria-labelledby="rq-offer-title">
          <h3 id="rq-offer-title">
            <FileText size={20} aria-hidden="true" /> {ui("Báo giá của nhà cung cấp")}
          </h3>
          <dl className="rq-facts">
            <div>
              <dt>{ui("Đơn giá")}</dt>
              <dd>{money(quote.unitPrice)} {ui("/ sản phẩm")}</dd>
            </div>
            <div>
              <dt>{ui("Tổng tiền hàng")}</dt>
              <dd>{money(quote.unitPrice * request.quantity)}</dd>
            </div>
            <div>
              <dt>{ui("Ngày giao dự kiến")}</dt>
              <dd>{displayDate(quote.delivery)}</dd>
            </div>
          </dl>
          {quote.tier && (
            <p>
              {ui("Từ")} {number.format(quote.tier.quantity)} {ui("sản phẩm ·")}{" "}
              {money(quote.tier.price)} {ui("/ sản phẩm")}
            </p>
          )}
          <div className="rq-notes">
            <strong>{ui("Điều kiện báo giá")}</strong>
            <p>{quote.terms}</p>
          </div>
        </section>
      )}
      {seller ? (
        <SellerResponse key={request.id} request={request} update={update} />
      ) : (
        <div className="rq-actions">
          <button
            type="button"
            className="pt-button pt-outline"
            onClick={() =>
              go(
                "/messages?" +
                  new URLSearchParams({
                    shop: request.item.shop,
                    source: "business",
                    product: request.item.id,
                  }),
              )
            }
          >
            <MessageCircle size={18} aria-hidden="true" /> {ui("Liên hệ nhà cung cấp")}
          </button>
          {quote && canRequestAgain && (
            <button
              type="button"
              className="pt-button pt-outline"
              onClick={() => go(rfqUrl("new", { product: request.item.id }))}
            >
              {ui("Yêu cầu mới cho sản phẩm này")}
            </button>
          )}
        </div>
      )}
      {!seller && quote && request.status === "quoted" && (
        <>
          <PurchasePreview
            key={"po" + request.id}
            request={request}
            save={(changes) => saveFollowup(request.id, changes)}
          />
          <QuoteFollowup
            key={request.id}
            followup={request.followup}
            save={(changes) => saveFollowup(request.id, changes)}
          />
        </>
      )}
    </section>
  );
}

function CompareQuotes({ requests }: { requests: Request[] }) {
  const ui = useTranslation();
  const choices = requests.filter((r) => r.status === "quoted" && r.quote);
  const [chosen, choose] = useState<string[]>([]);
  if (choices.length < 2) return null;
  return (
    <details className="rq-extra pt-card pt-panel">
      <summary>{ui("So sánh báo giá (")}{choices.length})</summary>
      <p>
        {ui("Chọn các báo giá để đối chiếu. Tổng tiền hàng chưa bao gồm chi phí ngoài báo giá.")}
      </p>
      {choices.map((r) => (
        <label key={r.id}>
          <input
            type="checkbox"
            checked={chosen.includes(r.id)}
            onChange={(e) =>
              choose(
                e.target.checked
                  ? [...chosen, r.id]
                  : chosen.filter((id) => id !== r.id),
              )
            }
          />{" "}
          {r.id} · {ui(r.item.shop)} · {ui(r.item.name)}
        </label>
      ))}
      {chosen.length > 1 && (
        <div className="rq-compare">
          {choices
            .filter((r) => chosen.includes(r.id))
            .map((r) => (
              <article key={r.id}>
                <a className="biz-link" href={rfqUrl("requests", { id: r.id })}>
                  {r.id} · {ui(r.item.shop)}
                </a>
                <h3>{ui(r.item.name)}</h3>
                <p>
                  {r.quantity} × {money(r.quote!.unitPrice)}
                </p>
                <strong>{money(r.quantity * r.quote!.unitPrice)}</strong>
                <p>{ui("Giao dự kiến")} {displayDate(r.quote!.delivery)}</p>
                <p>{r.quote!.terms}</p>
              </article>
            ))}
        </div>
      )}
    </details>
  );
}
function PurchasePreview({
  request,
  save,
}: {
  request: Request;
  save: (changes: Partial<Followup>) => boolean;
}) {
  const ui = useTranslation();
  const [message, setMessage] = useState("");
  const purchase = request.followup?.purchase;
  return (
    <details className="rq-extra">
      <summary>{ui("Phiếu đặt hàng và phê duyệt nội bộ")}</summary>
      <p>
        {ui("Bản thử nghiệm trên thiết bị này. Phiếu không tạo giao dịch và không gửi tới nhà cung cấp.")}
      </p>
      <form
        className="pt-form"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const code = String(data.get("code")).trim();
          if (!code) return;
          setMessage(
            save({ purchase: { code, stage: String(data.get("stage")) } })
              ? "Đã lưu trạng thái phiếu trên thiết bị."
              : "Không lưu được phiếu.",
          );
        }}
      >
        <label>
          {ui("Mã phiếu đặt hàng (PO)")}
          <input
            name="code"
            defaultValue={purchase?.code || "PO-" + request.id}
            required
            maxLength={60}
            pattern=".*\S.*"
          />
        </label>
        <label>
          {ui("Trạng thái phê duyệt mẫu")}
          <select name="stage" defaultValue={purchase?.stage || "Bản nháp"}>
            <option value="Bản nháp">{ui("Bản nháp")}</option>
            <option value="Chờ phê duyệt">{ui("Chờ phê duyệt")}</option>
            <option value="Đã phê duyệt">{ui("Đã phê duyệt")}</option>
            <option value="Cần chỉnh sửa">{ui("Cần chỉnh sửa")}</option>
          </select>
        </label>
        <button className="pt-button pt-outline">{ui("Lưu phiếu mẫu")}</button>
        <span role="status">{message}</span>
      </form>
      <a href="/help?view=new" className="biz-link">
        {ui("Liên hệ hỗ trợ về giao dịch")}
      </a>
    </details>
  );
}
export default function Quotes({
  products,
  go,
  params,
}: {
  products: Product[];
  go: Go;
  params: URLSearchParams;
}) {
  const ui = useTranslation();
  const view = params.get("view") ?? "new";
  const seller = view === "inbox";
  const composing = view !== "requests" && !seller;
  const preselected = params.get("product") ?? "";
  const initialNotes = (params.get("notes") ?? "").slice(0, notesLimit);
  const [requests, setRequests] = useState<Request[] | null>(null);
  const requestedId = params.get("id");
  const selected =
    requests?.find((request) => request.id === requestedId) ??
    (!requestedId ? requests?.[0] : undefined);
  const title = seller
    ? "Hộp thư báo giá"
    : composing
      ? "Yêu cầu báo giá"
      : "Yêu cầu của tôi";

  useEffect(() => {
    const refresh = () => setRequests(readRequests());
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);

  function store(next: Request[]) {
    if (!tryWrite(storageKey, next)) return false;
    setRequests(next);
    return true;
  }

  function update(id: string, status: Status, quote?: Quote) {
    const latest = readRequests();
    const current = latest.find((request) => request.id === id);
    if (
      !current ||
      (status === "quoted" && current.status !== "capacity") ||
      current.status === "quoted" ||
      current.status === "declined"
    ) {
      setRequests(latest);
      return false;
    }
    return store(
      latest.map((request) =>
        request.id === id ? { ...request, status, quote } : request,
      ),
    );
  }

  function saveFollowup(id: string, changes: Partial<Followup>) {
    const latest = readRequests();
    const current = latest.find((request) => request.id === id);
    if (current?.status !== "quoted" || !current.quote) return false;

    return store(
      latest.map((request) =>
        request.id === id
          ? { ...request, followup: { ...request.followup, ...changes } }
          : request,
      ),
    );
  }

  return (
    <div className="rq-workspace">
      <header className="rq-header">
        <div>
          {seller && (
            <a className="biz-link" href="/seller">
              <ArrowLeft size={18} />
              Seller Hub
            </a>
          )}
          <h1>{ui(title)}</h1>
          <p>
            {seller
              ? ui("Xác nhận khả năng cung ứng và gửi báo giá cho người mua.")
              : composing
                ? ui("Gửi nhu cầu mua số lượng lớn tới nhà cung cấp.")
                : ui("Theo dõi phản hồi và xem báo giá từ nhà cung cấp.")}
          </p>
        </div>
        {!composing && !seller && (
          <button
            className="pt-button pt-primary"
            type="button"
            onClick={() => go(rfqUrl("new"))}
          >
            {ui("Tạo yêu cầu mới")} <ArrowRight size={18} aria-hidden="true" />
          </button>
        )}
      </header>
      {composing ? (
        <NewRequest
          key={JSON.stringify([preselected, initialNotes])}
          products={products}
          preselected={preselected}
          initialNotes={initialNotes}
          go={go}
          save={(request) => store([request, ...readRequests()])}
        />
      ) : (
        <>
          {!seller && selected && params.get("sent") === "1" && (
            <Feedback
              type="success"
              text={`Đã gửi yêu cầu ${selected.id} tới ${selected.item.shop}.`}
            />
          )}
          {seller && (
            <Feedback text="Hộp thư mô phỏng trên thiết bị này. Phản hồi sẽ xuất hiện trong lịch sử của người mua." />
          )}
          {!seller && requests && <CompareQuotes requests={requests} />}
          {requests === null ? (
            <p role="status">{ui("Đang tải yêu cầu báo giá…")}</p>
          ) : requests.length === 0 ? (
            <section className="pt-card pt-panel rq-empty">
              <span className="pt-icon-tile">
                <FileText size={22} aria-hidden="true" />
              </span>
              <h2>
                {seller ? ui("Chưa có yêu cầu đến") : ui("Chưa có yêu cầu báo giá")}
              </h2>
              <p>
                {seller
                  ? ui("Yêu cầu người mua gửi trên thiết bị này sẽ xuất hiện tại đây.")
                  : ui("Tạo yêu cầu đầu tiên để nhà cung cấp phản hồi về giá và thời gian giao hàng.")}
              </p>
              {!seller && (
                <button
                  className="pt-button pt-primary"
                  type="button"
                  onClick={() => go(rfqUrl("new"))}
                >
                  {ui("Tạo yêu cầu")}
                </button>
              )}
            </section>
          ) : (
            <div className="rq-records">
              <RequestList
                requests={requests}
                selected={selected}
                seller={seller}
                go={go}
              />
              {selected ? (
                <RequestDetail
                  request={selected}
                  seller={seller}
                  go={go}
                  update={update}
                  saveFollowup={saveFollowup}
                  canRequestAgain={products.some(
                    (product) => product.id === selected.item.id,
                  )}
                />
              ) : (
                <div className="pt-card pt-panel">
                  <Feedback
                    type="error"
                    text="Không tìm thấy yêu cầu này. Chọn một yêu cầu trong danh sách."
                  />
                </div>
              )}
            </div>
          )}
        </>
      )}
      <p className="rq-demo">
        <Info size={16} aria-hidden="true" />{" "}
        <span>
          {ui("Bản mẫu lưu trên trình duyệt này. Báo giá không tạo đơn hàng.")}{" "}
          {!seller && !composing && (
            <a href="/business?view=inbox">{ui("Xem thử vai trò nhà cung cấp")}</a>
          )}
        </span>
      </p>
    </div>
  );
}
