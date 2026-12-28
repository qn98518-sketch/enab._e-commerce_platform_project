"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  PackageCheck,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
} from "lucide-react";
import {
  checkoutInput,
  recipientAddress,
  quantitySchema,
  type BuyerOrder,
  type CartPrice,
  type CartSnapshot,
  type CheckoutInput,
  type CheckoutQuote,
  type CheckoutState,
  type PlaceResult,
} from "@enab/shared/checkout";
import type { Product } from "@/features/catalog/model";
import { currentAccount } from "@/lib/auth/session";
import { accountRequest, AccountError } from "@/features/account/account-api";
import type { AccountSnapshot } from "@/features/account/AccountSettings";
import { announceCart, CommerceError, commerceRequest } from "./commerce-api";
import { checkoutAddressPlan, recipientFromAddress } from "./checkout-address";
import "./checkout.css";
import SharedCart from "./SharedCart";
import type { SharedCartSnapshot } from "@enab/shared/shared-cart";

const money = (v: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    v,
  );
const emptyRecipient = { name: "", phone: "", city: "", ward: "", address: "" };
const statusName: Record<string, string> = {
  pending: "Chờ gian hàng xác nhận",
  confirmed: "Đã xác nhận",
  processing: "Đang chuẩn bị",
  shipping: "Đang giao",
  failed_delivery: "Giao chưa thành công",
  delivered: "Đã giao",
  completed: "Hoàn tất",
  cancelled: "Đã hủy",
};
type Pricing = Pick<
  CheckoutQuote,
  "groups" | "subtotal" | "shipping" | "discount" | "extraFees" | "total"
>;
const emptyPricing: Pricing = {
  groups: [],
  subtotal: 0,
  shipping: 0,
  discount: 0,
  extraFees: 0,
  total: 0,
};
function Totals({
  value,
  children,
  showHeading = true,
}: {
  value: Pricing;
  children?: ReactNode;
  showHeading?: boolean;
}) {
  const ui = useTranslation();
  const title = ui("Tóm tắt thanh toán");
  return (
    <aside className="ck-summary ck-panel" aria-label={title}>
      {showHeading && <h2>{title}</h2>}
      <dl className="ck-totals">
        <div>
          <dt>{ui("Tiền hàng")}</dt>
          <dd>{money(value.subtotal)}</dd>
        </div>
        <div>
          <dt>{ui("Giảm giá")}</dt>
          <dd>−{money(value.discount)}</dd>
        </div>
        <div>
          <dt>{ui("Giao hàng (")}{value.groups.length} {ui("gian hàng)")}</dt>
          <dd>{money(value.shipping)}</dd>
        </div>
        <div>
          <dt>{ui("Thuế/phí bổ sung")}</dt>
          <dd>{money(value.extraFees)}</dd>
        </div>
        <div className="ck-grand">
          <dt>{ui("Tổng phải trả")}</dt>
          <dd>{money(value.total)}</dd>
        </div>
      </dl>
      {children}
    </aside>
  );
}
function Empty({ title, children }: { title: string; children: ReactNode }) {
  const ui = useTranslation();
  return (
    <section className="ck-panel ck-empty">
      <ShoppingBag aria-hidden="true" />
      <h2>{ui(title)}</h2>
      {children}
    </section>
  );
}
function OrderCards({
  orders,
  reload,
}: {
  orders: BuyerOrder[];
  reload: () => Promise<void>;
}) {
  const ui = useTranslation();
  const [cancel, setCancel] = useState(""),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function cancelOrder(e: FormEvent) {
    e.preventDefault();
    if (!reason.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await commerceRequest(`/orders/${cancel}/cancel`, "POST", { reason });
      setCancel("");
      setReason("");
      await reload();
      announceCart(await commerceRequest<CartSnapshot>("/cart"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa thể hủy đơn.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ck-stack">
      {error && (
        <p className="ck-alert" role="alert">
          {ui(error)}
        </p>
      )}
      {orders.map((o) => (
        <article className="ck-panel ck-order" key={o.id}>
          <div className="ck-heading">
            <h2>{o.shopName}</h2>
            <span className="ck-chip">{statusName[o.status] ?? o.status}</span>
          </div>
          <p>
            {ui("Mã đơn EN-")}{o.number} ·{" "}
            {new Date(o.createdAt).toLocaleString("vi-VN")}
          </p>
          <p className="ck-payment-state">
            {o.paymentStatus === "succeeded"
              ? ui("Đã thanh toán")
              : o.paymentStatus === "pending"
                ? ui("Thanh toán đang xử lý")
                : o.paymentStatus === "failed"
                  ? ui("Thanh toán thất bại")
                  : o.method === "cod"
                    ? ui("COD · Thanh toán khi nhận hàng")
                    : ui("Chưa thanh toán")}
          </p>
          <ul className="ck-order-items">
            {o.lines.map((l) => (
              <li key={l.skuId}>
                <span>
                  {l.name}
                  {l.variant ? " · " + l.variant : ""} × {l.quantity}
                </span>
                <strong>{money(l.unitPrice * l.quantity - l.discount)}</strong>
              </li>
            ))}
          </ul>
          <dl className="ck-totals">
            <div>
              <dt>{ui("Tiền hàng")}</dt>
              <dd>{money(o.subtotal)}</dd>
            </div>
            <div>
              <dt>{ui("Giảm giá")}</dt>
              <dd>−{money(o.discount)}</dd>
            </div>
            <div>
              <dt>{ui("Giao hàng")}</dt>
              <dd>{money(o.shipping)}</dd>
            </div>
            <div>
              <dt>{ui("Thuế/phí bổ sung")}</dt>
              <dd>{money(o.extraFees)}</dd>
            </div>
            <div className="ck-grand">
              <dt>{ui("Tổng đơn")}</dt>
              <dd>{money(o.total)}</dd>
            </div>
          </dl>
          <p>
            {ui("Người nhận:")} {o.recipient.name} · {o.recipient.phone}
          </p>
          <p>{recipientAddress(o.recipient)}</p>
          {o.invoice && (
            <p>
              {ui("Yêu cầu hóa đơn:")} {o.invoice.name} · {o.invoice.email}
            </p>
          )}
          {o.status === "pending" &&
            (cancel === o.id ? (
              <form onSubmit={cancelOrder} className="ck-cancel-form">
                <label>
                  {ui("Lý do hủy")}
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    maxLength={500}
                    required
                    disabled={busy}
                  />
                </label>
                <button className="ck-button" disabled={busy}>
                  {ui("Xác nhận hủy đơn")}
                </button>
                <button
                  className="ck-button ck-outline"
                  type="button"
                  onClick={() => setCancel("")}
                  disabled={busy}
                >
                  {ui("Giữ đơn")}
                </button>
              </form>
            ) : (
              <div className="ck-order-actions">
                <button
                  type="button"
                  className="ck-button ck-danger-outline"
                  onClick={() => setCancel(o.id)}
                >
                  {ui("Hủy đơn chờ xác nhận")}
                </button>
              </div>
            ))}
        </article>
      ))}
    </div>
  );
}
type CloudCheckoutProps = {
  path: string;
  params: URLSearchParams;
  products: Product[];
  purchase?: { id: string; quantity: number };
  go: (url: string) => void;
};
export default function CloudCheckout(props: CloudCheckoutProps) {
  return props.path === "/shared" ? (
    <SharedCart params={props.params} products={props.products} go={props.go} />
  ) : (
    <CloudPurchase {...props} />
  );
}
function CloudPurchase({
  path,
  params,
  products,
  purchase,
  go,
}: CloudCheckoutProps) {
  const ui = useTranslation();
  const sharedId = params.get("shared");
  const [sharedScope, setSharedScope] = useState<SharedCartSnapshot>();
  const cartHref = sharedId
    ? "/shared?invite=" + encodeURIComponent(sharedId)
    : "/cart";
  const actor = currentAccount()?.id ?? "",
    pendingKey =
      "enab.checkout.pending." +
      actor +
      (sharedId ? ":shared:" + sharedId : "");
  const [cart, setCart] = useState<CartSnapshot>(),
    [price, setPrice] = useState<CartPrice>(),
    [quote, setQuote] = useState<CheckoutQuote>();
  const [acceptedQuote, setAcceptedQuote] = useState("");
  const [orders, setOrders] = useState<BuyerOrder[]>([]),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState(""),
    [changes, setChanges] = useState<string[]>([]),
    [fields, setFields] = useState<Record<string, string>>({});
  const [code, setCode] = useState(params.get("code") ?? ""),
    [applied, setApplied] = useState(""),
    [review, setReview] = useState(false),
    [qtyEpoch, setQtyEpoch] = useState(0);
  const [recipient, setRecipient] = useState(emptyRecipient),
    [addressId, setAddressId] = useState("");
  const [saveAddress, setSaveAddress] = useState(false),
    [makeDefault, setMakeDefault] = useState(false);
  const [addresses, setAddresses] = useState<AccountSnapshot["addresses"]>([]),
    [delivery, setDelivery] = useState<"standard" | "express">("standard");
  const [invoiceEnabled, setInvoiceEnabled] = useState(false),
    [invoice, setInvoice] = useState({
      name: "",
      email: "",
      taxCode: "",
      address: "",
    });
  const pending = useRef<
      | { quoteId: string; requestKey: string; policyVersionIds?: string[] }
      | undefined
    >(undefined),
    working = useRef(false);
  const checkoutId = params.get("checkout");
  const button = (url: string, label: string) => (
    <button className="ck-button" onClick={() => go(url)}>
      {ui(label)}
      <ArrowRight size={18} />
    </button>
  );
  function report(e: unknown) {
    setError(e instanceof Error ? e.message : "Chưa thể tải dữ liệu.");
    if (e instanceof AccountError) {
      const names: Record<string, string> = {
        recipient: "name",
        detail: "address",
      };
      setFields(
        Object.fromEntries(
          e.fields.map((f) => [
            "recipient." + (names[f.field] ?? f.field),
            f.message,
          ]),
        ),
      );
    }
    if (e instanceof CommerceError) {
      setFields(Object.fromEntries(e.fields.map((f) => [f.field, f.message])));
      if (e.quote) {
        setQuote(e.quote);
        setCode(e.quote.input.code);
        setApplied(e.quote.input.code);
        setChanges(e.changes);
        setReview(true);
      } else if (e.code === "ADDRESS_INCOMPLETE") {
        setReview(false);
        setQuote(undefined);
        setAcceptedQuote("");
      } else if (e.code.startsWith("SHARED_")) {
        setReview(false);
        setQuote(undefined);
        setCart(undefined);
      } else if (
        ["ADDRESS_CHANGED", "CART_EMPTY", "ITEM_CHANGED"].includes(e.code)
      ) {
        setReview(false);
        if (e.code === "ADDRESS_CHANGED") {
          setAddresses((saved) => saved.filter((a) => a.id !== addressId));
          setAddressId("");
          setRecipient(emptyRecipient);
        }
      }
    }
  }
  async function run(work: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError("");
    setFields({});
    try {
      await work();
    } catch (e) {
      report(e);
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  async function loadPrice(next: CartSnapshot, promo = applied) {
    if (!next.lines.some((l) => l.selected)) {
      setPrice(undefined);
      return;
    }
    try {
      setPrice(
        await commerceRequest<CartPrice>("/cart/price", "POST", {
          code: promo,
          delivery: "standard",
        }),
      );
    } catch (e) {
      if (e instanceof CommerceError && e.code === "VOUCHER_INVALID" && promo) {
        setApplied("");
        setCode("");
        setPrice(
          await commerceRequest<CartPrice>("/cart/price", "POST", {
            code: "",
            delivery: "standard",
          }),
        );
        setError(
          "Mã không còn áp dụng. Giỏ được giữ nguyên; phần giảm giá đã được bỏ khỏi tổng.",
        );
      } else throw e;
    }
  }
  async function refreshCart() {
    if (sharedId && path === "/checkout") {
      const scope = await commerceRequest<SharedCartSnapshot>(
        "/shared/" + encodeURIComponent(sharedId),
      );
      if (scope.role !== "owner")
        throw new CommerceError(
          "Chỉ chủ giỏ được nhập thông tin nhận hàng và đặt mua.",
          403,
          "SHARED_CLOSED",
        );
      if (scope.status === "completed" && scope.completion) {
        sessionStorage.removeItem(pendingKey);
        go("/success?checkout=" + scope.completion.checkoutId);
        return false;
      }
      if (scope.status !== "approved")
        throw new CommerceError(
          "Giỏ chưa được duyệt đúng phiên bản hoặc quyền hỗ trợ đã hết. Quay lại giỏ chia sẻ.",
          409,
          "SHARED_REVIEW_REQUIRED",
        );
      setSharedScope(scope);
      setCart({
        id: scope.cartId,
        ownerId: actor,
        revision: scope.revision,
        lines: scope.lines,
        selectedSubtotal: scope.subtotal,
      });
      return true;
    }
    const next = await commerceRequest<CartSnapshot>("/cart");
    setCart(next);
    announceCart(next);
    if (path === "/cart") await loadPrice(next);
    return true;
  }
  async function refreshOrders() {
    setOrders(await commerceRequest<BuyerOrder[]>("/orders"));
  }
  async function refreshAddresses(applyDefault = false) {
    const a = await accountRequest<AccountSnapshot>();
    setAddresses(a.addresses);
    if (applyDefault && !a.addresses.length) setMakeDefault(true);
    if (applyDefault) {
      const d = a.addresses.find((item) => item.isDefault);
      if (d) {
        setAddressId(d.id);
        setRecipient(recipientFromAddress(d));
        setMakeDefault(d.isDefault);
      }
    }
  }
  async function checkResult(id = checkoutId ?? pending.current?.quoteId) {
    if (!id) return;
    let result: CheckoutState;
    try {
      result = await commerceRequest<CheckoutState>(
        "/checkouts/" + encodeURIComponent(id),
      );
    } catch (e) {
      if (
        e instanceof CommerceError &&
        e.status === 404 &&
        pending.current?.quoteId === id
      ) {
        sessionStorage.removeItem(pendingKey);
        pending.current = undefined;
        setUncertain(false);
      }
      throw e;
    }
    if (result.status === "placed") {
      sessionStorage.removeItem(pendingKey);
      pending.current = undefined;
      setUncertain(false);
      setOrders(result.orders);
      if (path !== "/success")
        go("/success?checkout=" + encodeURIComponent(result.checkoutId));
    } else {
      if (
        path === "/checkout" &&
        ((result.quote.source === "shared") !== !!sharedId ||
          (sharedId && result.quote.input.sharedInviteId !== sharedId))
      )
        throw new CommerceError(
          "Báo giá không thuộc giỏ đang mở. Quay lại đúng giỏ để xác nhận.",
          409,
          "SHARED_CHANGED",
        );
      setQuote(result.quote);
      setRecipient({ ...emptyRecipient, ...result.quote.input.recipient });
      setAddressId(result.quote.input.addressId ?? "");
      setDelivery(result.quote.input.delivery);
      setCode(result.quote.input.code);
      setApplied(result.quote.input.code);
      setInvoiceEnabled(!!result.quote.input.invoice);
      if (result.quote.input.invoice) setInvoice(result.quote.input.invoice);
      setUncertain(false);
      if (path === "/success") {
        setReview(false);
        setError(
          "Máy chủ chưa ghi nhận đơn cho báo giá này. Hãy quay lại bước xác nhận.",
        );
      } else {
        setReview(true);
      }
    }
  }
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        if (path === "/orders") {
          await refreshOrders();
          return;
        }
        if (path === "/success") {
          if (checkoutId) await checkResult(checkoutId);
          return;
        }
        if (!(await refreshCart())) return;
        if (path === "/checkout") {
          await refreshAddresses(true);
          if (!live) return;
          const saved = sessionStorage.getItem(pendingKey);
          if (saved) {
            let restored: { quoteId: string; requestKey: string } | undefined;
            try {
              const v = JSON.parse(saved);
              if (
                typeof v.quoteId === "string" &&
                typeof v.requestKey === "string"
              ) {
                restored = v;
              }
            } catch {
              sessionStorage.removeItem(pendingKey);
            }
            if (restored) {
              pending.current = restored;
              setUncertain(true);
              await checkResult(restored.quoteId);
            }
          }
        }
      } catch (e) {
        if (live) report(e);
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => {
      live = false;
    };
    // Route/identity changes remount this component; drafts are kept while editing the review.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!sharedId || path !== "/checkout") return;
    let active = true;
    const refreshScope = () => {
      if (!document.hidden && !working.current)
        void refreshCart().catch((e) => {
          if (active) report(e);
        });
    };
    window.addEventListener("focus", refreshScope);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshScope);
    };
    // Shared checkout keeps recipient drafts; only access/revision is refreshed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedId, path]);
  async function change(
    skuId: string,
    update: { quantity?: number; selected?: boolean },
    remove = false,
  ) {
    if (!cart) return;
    if (
      update.quantity !== undefined &&
      !quantitySchema.safeParse(update.quantity).success
    ) {
      setQtyEpoch((n) => n + 1);
      setError("Số lượng phải là số nguyên từ 1 đến 999.");
      return;
    }
    await run(async () => {
      if (update.selected !== undefined)
        setCart({
          ...cart,
          lines: cart.lines.map((l) =>
            l.skuId === skuId ? { ...l, selected: update.selected! } : l,
          ),
        });
      let next: CartSnapshot;
      try {
        next = await commerceRequest<CartSnapshot>(
          "/cart/items/" + skuId,
          remove ? "DELETE" : "PATCH",
          { revision: cart.revision, ...update },
        );
      } catch (e) {
        setCart(cart);
        setQtyEpoch((n) => n + 1);
        if (
          e instanceof CommerceError &&
          ["CART_CHANGED", "DATA_CHANGED"].includes(e.code)
        )
          await refreshCart();
        throw e;
      }
      setCart(next);
      announceCart(next);
      setQuote(undefined);
      await loadPrice(next);
    });
  }
  async function preview(e: FormEvent) {
    e.preventDefault();
    await run(async () => {
      const item = purchase
        ? products.find((p) => p.id === purchase.id)
        : undefined;
      if (purchase && !item?.skuId)
        throw new CommerceError("Sản phẩm mua ngay không còn trong catalog.");
      const input = {
        source: sharedId ? "shared" : purchase ? "buy_now" : "personal",
        ...(sharedId
          ? { sharedInviteId: sharedId, sharedRevision: sharedScope?.revision }
          : {}),
        ...(purchase
          ? { items: [{ skuId: item!.skuId, quantity: purchase.quantity }] }
          : {}),
        recipient,

        delivery,
        method: "cod",
        code,
        ...(invoiceEnabled ? { invoice } : {}),
      };
      const valid = checkoutInput.safeParse(input);
      if (!valid.success) {
        setFields(
          Object.fromEntries(
            valid.error.issues.map((i) => [i.path.join("."), i.message]),
          ),
        );
        setError("Kiểm tra các trường được đánh dấu.");
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLElement>('.ck-cloud [aria-invalid="true"]')
            ?.focus(),
        );
        return;
      }
      const plan = checkoutAddressPlan(
        addresses,
        addressId,
        valid.data.recipient,
        saveAddress,
        makeDefault,
      );
      let boundAddressId = plan.addressId;
      if (plan.mutation) {
        const { id } = await accountRequest<{ id: string }>(
          plan.mutation.path,
          plan.mutation.method,
          plan.mutation.input,
        );
        const saved = { ...plan.mutation.input, id };
        setAddresses((all) => [
          ...all
            .filter((a) => a.id !== id)
            .map((a) => (saved.isDefault ? { ...a, isDefault: false } : a)),
          saved,
        ]);
        setAddressId(id);
        setSaveAddress(false);
        boundAddressId = id;
      }
      const q = await commerceRequest<CheckoutQuote>("/quotes", "POST", {
        ...valid.data,
        ...(boundAddressId ? { addressId: boundAddressId } : {}),
      });
      setQuote(q);
      setReview(true);
      setApplied(q.input.code);
      setChanges([]);
      pending.current = undefined;
      sessionStorage.removeItem(pendingKey);
    });
  }
  async function place() {
    if (!quote || !quote.canConfirm) return;
    if (
      (quote.policies ?? []).some((p) => p.key !== "accessibility") &&
      acceptedQuote !== quote.id
    ) {
      setError("Cần xem và đồng ý chính sách của báo giá.");
      return;
    }
    await run(async () => {
      const intent =
        pending.current?.quoteId === quote.id
          ? pending.current
          : {
              quoteId: quote.id,
              requestKey: crypto.randomUUID(),
              policyVersionIds: (quote.policies ?? [])
                .filter((p) => p.key !== "accessibility")
                .map((p) => p.id),
            };
      pending.current = intent;
      sessionStorage.setItem(pendingKey, JSON.stringify(intent));
      try {
        const result = await commerceRequest<PlaceResult>(
          "/checkouts",
          "POST",
          intent,
        );
        if (result.status === "placed") {
          sessionStorage.removeItem(pendingKey);
          pending.current = undefined;
          const next = await commerceRequest<CartSnapshot>("/cart").catch(
            () => undefined,
          );
          if (next) announceCart(next);
          go("/success?checkout=" + encodeURIComponent(result.checkoutId));
        }
      } catch (e) {
        const isUncertain =
          !(e instanceof CommerceError) ||
          e.status === 0 ||
          e.status >= 500 ||
          e.code === "DATA_CHANGED";
        if (isUncertain && !(e instanceof CommerceError && e.quote)) {
          setUncertain(true);
        } else {
          pending.current = undefined;
          sessionStorage.removeItem(pendingKey);
        }
        throw e;
      }
    });
  }
  const field = (
    key: string,
    label: string,
    value: string,
    onChange: (v: string) => void,
    type = "text",
    required = true,
  ) => (
    <div className="ck-cloud-field">
      <label>
        {ui(label)}
        <input
          type={type}
          disabled={busy}
          required={required}
          maxLength={key.includes("address") ? 500 : 254}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!fields[key]}
          aria-describedby={fields[key] ? "ck-error-" + key : undefined}
        />
      </label>
      {fields[key] && (
        <small className="ck-error" id={"ck-error-" + key}>
          {fields[key]}
        </small>
      )}
    </div>
  );
  function invalidateQuote() {
    setQuote(undefined);
    setReview(false);
    setAcceptedQuote("");
    setChanges([]);
  }
  const formInput = (key: keyof typeof emptyRecipient, v: string) => {
    setRecipient((r) => ({ ...r, [key]: v }));
    invalidateQuote();
    setFields((old) => ({ ...old, ["recipient." + key]: "" }));
  };
  return (
    <main className="checkout ck-container ck-cloud">
      <button
        className="ck-back"
        onClick={() => go(path === "/cart" ? "/" : cartHref)}
      >
        <ArrowLeft size={18} />
        {path === "/cart" ? ui("Tiếp tục mua sắm") : ui("Về giỏ hàng")}
      </button>
      <div className="ck-heading">
        <h1>
          {path === "/cart"
            ? ui("Giỏ hàng")
            : path === "/orders"
              ? ui("Đơn hàng của tôi")
              : path === "/success"
                ? ui("Kết quả đặt hàng")
                : path === "/shared"
                  ? ui("Giỏ hàng chia sẻ")
                  : review
                    ? ui("Rà soát trước khi đặt")
                    : ui("Thông tin đặt hàng")}
        </h1>
        {path !== "/orders" && (
          <button className="ck-text-action" onClick={() => go("/orders")}>
            {ui("Xem đơn hàng")}
          </button>
        )}
      </div>
      {error && (
        <div className="ck-alert" role="alert">
          <p>{ui(error)}</p>
          {loading
            ? null
            : !review && (
                <button
                  className="ck-text-action"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      if (path === "/orders") await refreshOrders();
                      else if (path === "/success") await checkResult();
                      else if (path === "/checkout") {
                        if (sharedId) {
                          if (await refreshCart())
                            await refreshAddresses(!addressId);
                        } else
                          await Promise.all([
                            refreshCart(),
                            refreshAddresses(!addressId),
                          ]);
                      } else await refreshCart();
                    })
                  }
                >
                  {ui("Tải lại trạng thái")}
                </button>
              )}
        </div>
      )}
      {loading ? (
        <p role="status">{ui("Đang tải dữ liệu từ máy chủ…")}</p>
      ) : error &&
        (((path === "/cart" || path === "/checkout") && !cart) ||
          ((path === "/orders" || path === "/success") && !orders.length)) ? (
        <section className="ck-panel ck-section">
          <h2>{ui("Chưa thể tải dữ liệu")}</h2>
          <p>
            Sử dụng “Tải lại trạng thái” để kiểm tra lại kết nối với máy chủ.
          </p>
          {path === "/success" && button("/checkout", "Quay lại thanh toán")}
        </section>
      ) : path === "/orders" ? (
        <>
          {!orders.length ? (
            <Empty title={ui("Bạn chưa có đơn hàng")}>
              <p>Các đơn được tạo thành công sẽ xuất hiện tại đây.</p>
              {button("/products", "Khám phá sản phẩm")}
            </Empty>
          ) : (
            <OrderCards orders={orders} reload={refreshOrders} />
          )}
        </>
      ) : path === "/success" ? (
        <>
          {orders.length ? (
            <>
              <section className="ck-panel ck-section">
                <h2>
                  <PackageCheck />
                  {ui("Đã tạo")} {orders.length} {ui("đơn hàng")}
                </h2>
                <p>
                  Thanh toán COD khi nhận hàng. Đơn đã tạo không có nghĩa là đã
                  thanh toán hoặc đã được giao.
                </p>
              </section>
              <OrderCards
                orders={orders}
                reload={async () => {
                  await checkResult();
                }}
              />
            </>
          ) : (
            <Empty title={ui("Chưa có kết quả đặt hàng")}>
              <p>
                Không có đơn thành công nào được xác nhận ở màn hình này. Trạng
                thái được lấy từ máy chủ.
              </p>
              {button("/orders", "Kiểm tra đơn hàng")}
              {pending.current && (
                <button
                  className="ck-button ck-outline"
                  onClick={() => void run(() => checkResult())}
                >
                  {ui("Kiểm tra trạng thái")}
                </button>
              )}
            </Empty>
          )}
        </>
      ) : path === "/cart" ? (
        <>
          {!cart?.lines.length ? (
            <Empty title={ui("Giỏ hàng đang trống")}>
              <p>{ui("Chọn sản phẩm để bắt đầu mua sắm.")}</p>
              {button("/products", "Khám phá sản phẩm")}
            </Empty>
          ) : (
            <div className="ck-layout">
              <div className="ck-stack">
                {[...new Set(cart.lines.map((l) => l.shopId))].map((shopId) => (
                  <section className="ck-panel ck-shop" key={shopId}>
                    <h2>
                      <Store size={19} />
                      {cart.lines.find((l) => l.shopId === shopId)!.shopName}
                    </h2>
                    <ul className="ck-item-list">
                      {cart.lines
                        .filter((l) => l.shopId === shopId)
                        .map((l) => (
                          <li className="ck-item ck-cart-line" key={l.skuId}>
                            <input
                              type="checkbox"
                              aria-label={
                                ui("Chọn") + " " +
                                l.name +
                                (l.variant ? " · " + l.variant : "")
                              }
                              checked={l.selected}
                              disabled={busy}
                              onChange={(e) =>
                                void change(l.skuId, {
                                  selected: e.target.checked,
                                })
                              }
                            />
                            {l.image && (
                              <img
                                src={l.image}
                                alt=""
                                width={72}
                                height={72}
                              />
                            )}
                            <div className="ck-item-details">
                              <button
                                className="ck-title-link"
                                onClick={() =>
                                  go(
                                    "/product/" +
                                      encodeURIComponent(l.productId),
                                  )
                                }
                              >
                                {l.name}
                              </button>
                              {l.variant && <p>{l.variant}</p>}
                              <p>{money(l.unitPrice)}</p>
                              <p
                                className={
                                  !l.purchasable || l.quantity > l.available
                                    ? "ck-error"
                                    : "ck-muted"
                                }
                              >
                                {!l.purchasable
                                  ? ui("Không còn được bán")
                                  : `Còn ${l.available} sản phẩm`}
                              </p>
                            </div>
                            <div className="ck-item-actions">
                              <div className="ck-quantity">
                                <button
                                  disabled={busy || l.quantity <= 1}
                                  aria-label={ui("Giảm số lượng") + " " + l.name}
                                  onClick={() =>
                                    void change(l.skuId, {
                                      quantity: l.quantity - 1,
                                    })
                                  }
                                >
                                  −
                                </button>
                                <input
                                  key={
                                    l.skuId + ":" + l.quantity + ":" + qtyEpoch
                                  }
                                  type="number"
                                  min={1}
                                  max={999}
                                  step={1}
                                  defaultValue={l.quantity}
                                  aria-label={ui("Số lượng") + " " + l.name}
                                  disabled={busy}
                                  onBlur={(e) => {
                                    if (e.target.value !== String(l.quantity))
                                      void change(l.skuId, {
                                        quantity: Number(e.target.value),
                                      });
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter")
                                      e.currentTarget.blur();
                                  }}
                                />
                                <button
                                  disabled={
                                    busy ||
                                    l.quantity >= l.available ||
                                    l.quantity >= 999
                                  }
                                  aria-label={ui("Tăng số lượng") + " " + l.name}
                                  onClick={() =>
                                    void change(l.skuId, {
                                      quantity: l.quantity + 1,
                                    })
                                  }
                                >
                                  +
                                </button>
                              </div>
                              <strong>{money(l.unitPrice * l.quantity)}</strong>
                              <button
                                className="ck-remove"
                                disabled={busy}
                                aria-label={ui("Xóa") + " " + l.name}
                                onClick={() => void change(l.skuId, {}, true)}
                              >
                                <Trash2 size={18} />
                              </button>
                            </div>
                          </li>
                        ))}
                    </ul>
                  </section>
                ))}
              </div>
              <Totals
                value={
                  price ?? {
                    ...emptyPricing,
                    subtotal: cart.selectedSubtotal,
                    total: cart.selectedSubtotal,
                  }
                }
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(async () => {
                      const p = await commerceRequest<CartPrice>(
                        "/cart/price",
                        "POST",
                        { code, delivery: "standard" },
                      );
                      setPrice(p);
                      setApplied(p.code);
                    });
                  }}
                  className="ck-voucher-form"
                >
                  <label>
                    {ui("Mã giảm giá")}
                    <input
                      value={code}
                      maxLength={40}
                      onChange={(e) => setCode(e.target.value)}
                      disabled={busy}
                    />
                  </label>
                  <button
                    className="ck-button ck-outline"
                    disabled={busy || !cart.lines.some((l) => l.selected)}
                  >
                    {ui("Áp dụng")}
                  </button>
                </form>
                {applied && <p role="status">{ui("Đã áp dụng")} {applied}</p>}
                <button
                  className="ck-button"
                  disabled={
                    busy ||
                    !price?.canConfirm ||
                    !cart.lines.some((l) => l.selected)
                  }
                  onClick={() =>
                    go(
                      "/checkout" +
                        (applied ? "?code=" + encodeURIComponent(applied) : ""),
                    )
                  }
                >
                  {ui("Tiếp tục đặt hàng")} <ArrowRight size={18} />
                </button>
                <p className="ck-muted">
                  Chỉ mua các dòng được chọn. Mỗi gian hàng có một đơn và phí
                  giao hàng riêng.
                </p>
                {price?.issues.map((x) => (
                  <p className="ck-error" key={x}>
                    {x}
                  </p>
                ))}
              </Totals>
            </div>
          )}
        </>
      ) : (
        <>
          {uncertain ? (
            <Empty title={ui("Đang kiểm tra kết quả xác nhận")}>
              <p>
                Chưa xác định yêu cầu trước đã tạo đơn hay chưa. Kiểm tra máy
                chủ trước khi gửi lại.
              </p>
              <button
                className="ck-button"
                disabled={busy}
                onClick={() => void run(() => checkResult())}
              >
                {ui("Kiểm tra trạng thái")}
              </button>
              <button
                type="button"
                className="ck-button ck-secondary"
                disabled={busy}
                onClick={() => {
                  sessionStorage.removeItem(pendingKey);
                  pending.current = undefined;
                  setUncertain(false);
                  setReview(false);
                  setError("");
                }}
              >
                {ui("Quay lại tạo báo giá mới")}
              </button>
            </Empty>
          ) : review && quote ? (
            <div className="ck-layout ck-review">
              <div className="ck-stack">
                <section className="ck-panel ck-section">
                  <h2>
                    <Check />
                    {ui("Kiểm tra lần cuối")}
                  </h2>
                  <p>
                    {ui("Báo giá có hiệu lực đến")}{" "}
                    {new Date(quote.expiresAt).toLocaleTimeString("vi-VN")}. Máy
                    chủ sẽ kiểm tra lại trước khi ghi đơn.
                  </p>
                  {changes.length > 0 && (
                    <div className="ck-quote-changes" role="status">
                      <strong>{ui("Báo giá mới cần bạn xác nhận lại")}</strong>
                      <ul>
                        {changes.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
                {quote.groups.map((g) => (
                  <section className="ck-panel ck-section" key={g.shopId}>
                    <h2>
                      <Store size={19} />
                      {g.shopName}
                    </h2>
                    <ul className="ck-order-items">
                      {g.lines.map((l) => (
                        <li key={l.skuId}>
                          <span>
                            {l.name}
                            {l.variant ? " · " + l.variant : ""} × {l.quantity}
                          </span>
                          <strong>{money(l.lineTotal - l.discount)}</strong>
                        </li>
                      ))}
                    </ul>
                    <p>
                      {ui("Giao hàng:")} {money(g.shipping)} {ui("· Giảm giá:")}{" "}
                      {money(g.discount)}
                    </p>
                    <strong>{ui("Tổng đơn:")} {money(g.total)}</strong>
                  </section>
                ))}
                <section className="ck-panel ck-section">
                  <h2>
                    <Truck />
                    {ui("Thông tin nhận hàng")}
                  </h2>
                  <p>
                    {quote.input.recipient.name} · {quote.input.recipient.phone}
                  </p>
                  <p>{recipientAddress(quote.input.recipient)}</p>
                  <p>
                    {quote.input.delivery === "express"
                      ? "Giao nhanh"
                      : ui("Giao tiêu chuẩn")}{" "}
                    {ui("· Thanh toán khi nhận hàng (COD)")}
                  </p>
                  {quote.input.invoice && (
                    <p>
                      {ui("Yêu cầu hóa đơn:")} {quote.input.invoice.name} ·{" "}
                      {quote.input.invoice.email}
                    </p>
                  )}
                  <button
                    className="ck-text-action"
                    disabled={busy}
                    onClick={() => {
                      invalidateQuote();
                      setError("");
                    }}
                  >
                    {ui("Chỉnh sửa thông tin")}
                  </button>
                </section>
              </div>
              <Totals value={quote} showHeading={false}>
                {!!quote.policies?.length && (
                  <section className="ck-policies">
                    <h2>{ui("Chính sách áp dụng")}</h2>
                    {quote.policies.map((p) => (
                      <details key={p.id}>
                        <summary>{p.title}</summary>
                        <div className="ck-policy-body">
                          <p>{p.body}</p>
                          <a
                            href={"/policy?version=" + p.id}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {ui("Xem chi tiết")}
                          </a>
                        </div>
                      </details>
                    ))}
                    {quote.policies.some((p) => p.key !== "accessibility") && (
                      <label className="ck-check-label ck-consent">
                        <input
                          type="checkbox"
                          disabled={busy}
                          checked={acceptedQuote === quote.id}
                          onChange={(e) =>
                            setAcceptedQuote(e.target.checked ? quote.id : "")
                          }
                        />
                        {ui("Tôi đã đọc và đồng ý với các chính sách nêu trên.")}
                      </label>
                    )}
                  </section>
                )}

                <button
                  className="ck-button"
                  disabled={busy || !quote.canConfirm}
                  onClick={() => void place()}
                >
                  {busy
                    ? ui("Đang xác nhận…")
                    : pending.current
                      ? ui("Gửi lại cùng yêu cầu")
                      : ui("Xác nhận đặt") + " " + quote.groups.length + " " + ui("đơn COD")}
                </button>
              </Totals>
            </div>
          ) : (
            <form onSubmit={preview} className="ck-layout" noValidate>
              <div className="ck-stack">
                <section className="ck-panel ck-section ck-cloud-form">
                  <h2>{ui("Địa chỉ nhận hàng")}</h2>
                  <div className="ck-cloud-field">
                    <label htmlFor="ck-saved-address">{ui("Địa chỉ đã lưu")}</label>
                    <select
                      id="ck-saved-address"
                      value={addressId}
                      disabled={busy}
                      onChange={(e) => {
                        const a = addresses.find(
                          (a) => a.id === e.target.value,
                        );
                        setAddressId(a?.id ?? "");
                        setRecipient(
                          a ? recipientFromAddress(a) : emptyRecipient,
                        );
                        setSaveAddress(false);
                        setMakeDefault(a?.isDefault ?? addresses.length === 0);
                        setFields({});
                        setError("");
                        invalidateQuote();
                      }}
                    >
                      <option value="">{ui("Nhập địa chỉ mới")}</option>
                      {addresses.map((a) => (
                        <option value={a.id} key={a.id}>
                          {a.label || a.recipient} ·{" "}
                          {[a.detail, a.ward, a.city]
                            .filter(Boolean)
                            .join(", ")}
                          {a.isDefault ? " " + ui("(Mặc định)") : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  {fields.addressId && (
                    <p className="ck-error">{fields.addressId}</p>
                  )}
                  {field("recipient.name", "Họ và tên", recipient.name, (v) =>
                    formInput("name", v),
                  )}
                  {field(
                    "recipient.phone",
                    "Số điện thoại",
                    recipient.phone,
                    (v) => formInput("phone", v),
                    "tel",
                  )}
                  {field(
                    "recipient.city",
                    "Tỉnh/thành phố",
                    recipient.city,
                    (v) => formInput("city", v),
                  )}
                  {field("recipient.ward", "Phường/xã", recipient.ward, (v) =>
                    formInput("ward", v),
                  )}
                  {field(
                    "recipient.address",
                    "Địa chỉ chi tiết",
                    recipient.address,
                    (v) => formInput("address", v),
                  )}
                  <div className="ck-address-options">
                    <label className="ck-check-label">
                      <input
                        type="checkbox"
                        disabled={busy}
                        checked={saveAddress}
                        onChange={(e) => setSaveAddress(e.target.checked)}
                      />
                      {addressId
                        ? ui("Cập nhật thay đổi vào sổ địa chỉ")
                        : "Lưu địa chỉ cho lần mua hàng tiếp theo"}
                    </label>
                    <p className="ck-muted">
                      {saveAddress
                        ? "Địa chỉ được lưu khi bạn rà soát đơn hàng."
                        : "Thông tin này chỉ áp dụng cho đơn hàng hiện tại; sổ địa chỉ được giữ nguyên."}
                    </p>
                    {saveAddress && (
                      <label className="ck-check-label">
                        <input
                          type="checkbox"
                          disabled={busy}
                          checked={makeDefault}
                          onChange={(e) => setMakeDefault(e.target.checked)}
                        />
                        {ui("Đặt làm địa chỉ mặc định")}
                      </label>
                    )}
                    <a href="/account?view=addresses">
                      {ui("Quản lý sổ địa chỉ trong Tài khoản")}
                    </a>
                  </div>
                </section>
                <section className="ck-panel ck-section ck-cloud-form">
                  <h2>{ui("Giao hàng và thanh toán")}</h2>
                  <div className="ck-cloud-field">
                    <label htmlFor="ck-delivery">{ui("Hình thức giao hàng")}</label>
                    <select
                      id="ck-delivery"
                      disabled={busy}
                      value={delivery}
                      onChange={(e) => {
                        setDelivery(
                          e.target.value as CheckoutInput["delivery"],
                        );
                        invalidateQuote();
                      }}
                    >
                      <option value="standard">
                        {ui("Tiêu chuẩn — 25.000 ₫/gian hàng")}
                      </option>
                      <option value="express">
                        {ui("Giao nhanh — 40.000 ₫/gian hàng")}
                      </option>
                    </select>
                  </div>
                  <p>
                    Thanh toán khi nhận hàng (COD). Chưa thu tiền ở bước xác
                    nhận.
                  </p>
                  <label>
                    {ui("Mã giảm giá")}
                    <input
                      value={code}
                      disabled={busy}
                      onChange={(e) => {
                        setCode(e.target.value);
                        invalidateQuote();
                      }}
                      maxLength={40}
                      aria-invalid={!!fields.code}
                    />
                    {fields.code && (
                      <small className="ck-error">{fields.code}</small>
                    )}
                  </label>
                </section>
                <section className="ck-panel ck-section ck-cloud-form">
                  <label className="ck-check-label">
                    <input
                      type="checkbox"
                      checked={invoiceEnabled}
                      disabled={busy}
                      onChange={(e) => {
                        setInvoiceEnabled(e.target.checked);
                        invalidateQuote();
                      }}
                    />
                    {ui("Yêu cầu hóa đơn")}
                  </label>
                  {invoiceEnabled && (
                    <>
                      {field(
                        "invoice.name",
                        "Tên đơn vị/cá nhân",
                        invoice.name,
                        (v) => setInvoice((i) => ({ ...i, name: v })),
                      )}
                      {field(
                        "invoice.email",
                        "Email nhận hóa đơn",
                        invoice.email,
                        (v) => setInvoice((i) => ({ ...i, email: v })),
                        "email",
                      )}
                      {field(
                        "invoice.taxCode",
                        "Mã số thuế (nếu có)",
                        invoice.taxCode,
                        (v) => setInvoice((i) => ({ ...i, taxCode: v })),
                        "text",
                        false,
                      )}
                      {field(
                        "invoice.address",
                        "Địa chỉ hóa đơn (nếu có)",
                        invoice.address,
                        (v) => setInvoice((i) => ({ ...i, address: v })),
                        "text",
                        false,
                      )}
                    </>
                  )}
                </section>
              </div>
              <aside className="ck-panel ck-summary">
                <h2>{ui("Xác nhận theo báo giá máy chủ")}</h2>
                <p>
                  Tiền hàng, voucher, tồn và phí của từng gian hàng được tính
                  lại khi rà soát. Đổi địa chỉ hoặc hình thức giao hàng phải lấy
                  báo giá mới trước khi xác nhận. Phí hiện tại cố định theo từng
                  gian hàng và hình thức giao hàng.
                </p>
                <button
                  className="ck-button"
                  disabled={
                    busy || (!purchase && !cart?.lines.some((l) => l.selected))
                  }
                >
                  {busy ? ui("Đang lấy báo giá…") : ui("Rà soát đơn hàng")}
                </button>
                {!purchase && !cart?.lines.some((l) => l.selected) && (
                  <p className="ck-error">{ui("Giỏ trống hoặc chưa chọn dòng mua.")}</p>
                )}
              </aside>
            </form>
          )}
        </>
      )}
    </main>
  );
}
