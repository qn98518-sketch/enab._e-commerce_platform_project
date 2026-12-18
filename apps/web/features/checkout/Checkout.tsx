"use client";

import {
  findVoucher,
  isVoucherExpired,
  expiredVoucherReason,
} from "./vouchers";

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
  Banknote,
  Check,
  CircleCheck,
  Clock3,
  CreditCard,
  HandHeart,
  LockKeyhole,
  MapPin,
  MessageCircle,
  Minus,
  PackageCheck,
  Plus,
  ReceiptText,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Truck,
  UserRoundPlus,
  UsersRound,
} from "lucide-react";
import type { Product } from "@/features/catalog/model";
import { addressSchema } from "@enab/shared/account";
import { currentAccount } from "@/lib/auth/session";
import { shoppingSignInUrl } from "@/lib/auth/shopping-return";
import { accountRequest } from "@/features/account/account-api";
import type { AccountSnapshot } from "@/features/account/AccountSettings";
import "./checkout.css";
import { checkoutAccountIssue } from "./account-preflight";

type Cart = Record<string, number>;
type Item = Product & { quantity: number };
type Recipient = { name: string; phone: string; city: string; address: string };
export type BuyerOrder = {
  id: string;
  createdAt: string;
  items: Pick<
    Item,
    "id" | "name" | "price" | "quantity" | "image" | "shop" | "shopId"
  >[];
  total: number;
  subtotal: number;
  shipping: number;
  discount: number;
  payment: "cod" | "online";
  recipient?: Recipient;
  status?: "pending";
  invoice?: { name: string; email: string };
};
type Shared = {
  cart: Cart;
  email: string;
  status: "none" | "pending" | "active" | "review" | "revoked" | "completed";
  invitedAt: number;
};
type CheckoutProps = {
  purchase?: { id: string; quantity: number };
  path: string;
  cart: Cart;
  setCart: (cart: Cart) => void;
  products: Product[];
  go: (path: string) => void;
};

const ORDERS_KEY = "enab.orders";
const SHARED_KEY = "enab.shared-cart";
const SOURCE_KEY = "enab.checkout-source";
const DAY = 86_400_000;
const EMPTY_SHARED: Shared = {
  cart: {},
  email: "",
  status: "none",
  invitedAt: 0,
};
const currency = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});
const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeZone: "Asia/Ho_Chi_Minh",
});
const stages = ["Giỏ hàng", "Nhận hàng", "Thanh toán", "Xác nhận"];

import { readLocal, writeLocal } from "@/lib/storage/demoStore";
function getItems(cart: Cart, products: Product[]) {
  return products.flatMap((product) => {
    const quantity = cart[product.id];
    return quantity > 0 ? [{ ...product, quantity }] : [];
  });
}

function sumItems(items: Item[]) {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

function Steps({ step, direct = false }: { step: number; direct?: boolean }) {
  return (
    <ol className="ck-steps" aria-label="Tiến trình đặt hàng">
      {stages.map((label, index) => (
        <li
          key={label}
          aria-current={index === step ? "step" : undefined}
          data-done={index < step}
        >
          <span aria-hidden="true">
            {index < step ? <Check size={15} /> : index + 1}
          </span>
          {direct && index === 0 ? "Sản phẩm" : label}
        </li>
      ))}
    </ol>
  );
}

function Totals({
  subtotal,
  shipping,
  discount,
  children,
}: {
  subtotal: number;
  shipping: number;
  discount: number;
  children?: ReactNode;
}) {
  return (
    <aside className="ck-summary ck-panel">
      <h2>Tóm tắt đơn hàng</h2>
      <dl className="ck-totals">
        <div>
          <dt>Tạm tính</dt>
          <dd>{currency.format(subtotal)}</dd>
        </div>
        <div>
          <dt>Phí giao hàng thử</dt>
          <dd>{currency.format(shipping)}</dd>
        </div>
        <div>
          <dt>Giảm giá</dt>
          <dd>
            {discount ? "−" : ""}
            {currency.format(discount)}
          </dd>
        </div>
        <div className="ck-grand">
          <dt>Tổng thanh toán</dt>
          <dd>{currency.format(subtotal + shipping - discount)}</dd>
        </div>
      </dl>
      {children}
    </aside>
  );
}

function Empty({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action: ReactNode;
}) {
  return (
    <section className="ck-panel ck-empty">
      <div className="ck-empty-icon">{icon}</div>
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </section>
  );
}

function ItemList({
  items,
  changeQuantity,
  view,
}: {
  items: Item[];
  changeQuantity?: (id: string, quantity: number) => void;
  view?: (id: string) => void;
}) {
  const shops = new Map(
    items.map((item) => [item.shopId ?? item.shop, item.shop]),
  );
  return [...shops].map(([id, shop]) => (
    <section className="ck-panel ck-shop" key={id} aria-label={shop}>
      <h2>
        <Store size={19} aria-hidden="true" />
        {shop}
      </h2>
      <ul className="ck-item-list">
        {items
          .filter((item) => (item.shopId ?? item.shop) === id)
          .map((item) => (
            <li className="ck-item" key={item.id}>
              {item.image ? (
                <img alt="" src={item.image} width={84} height={84} />
              ) : (
                <div className="ck-item-placeholder">
                  <ShoppingBag aria-hidden="true" />
                </div>
              )}
              <div className="ck-item-details">
                {view ? (
                  <button
                    type="button"
                    className="ck-title-link"
                    onClick={() => view(item.id)}
                  >
                    {item.name}
                  </button>
                ) : (
                  <strong>{item.name}</strong>
                )}
                <p>{currency.format(item.price)}</p>
                {item.quantity > item.stock && (
                  <p className="ck-error">
                    {item.shopStatus === "suspended"
                      ? "Gian hàng tạm ngừng nhận đơn mới."
                      : `Còn ${item.stock} sản phẩm`}
                  </p>
                )}
              </div>
              {changeQuantity ? (
                <div className="ck-item-actions">
                  <div
                    className="ck-quantity"
                    aria-label={`Số lượng ${item.name}`}
                  >
                    <button
                      type="button"
                      aria-label={`Giảm số lượng ${item.name}`}
                      onClick={() => changeQuantity(item.id, item.quantity - 1)}
                      disabled={item.quantity <= 1}
                    >
                      <Minus size={16} />
                    </button>
                    <span aria-live="polite">{item.quantity}</span>
                    <button
                      type="button"
                      aria-label={`Tăng số lượng ${item.name}`}
                      onClick={() => changeQuantity(item.id, item.quantity + 1)}
                      disabled={item.quantity >= item.stock}
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="ck-remove"
                    aria-label={`Xóa ${item.name}`}
                    onClick={() => changeQuantity(item.id, 0)}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ) : (
                <span className="ck-item-count">× {item.quantity}</span>
              )}
            </li>
          ))}
      </ul>
    </section>
  ));
}

export default function Checkout({
  purchase,
  path,
  cart,
  setCart,
  products,
  go,
}: CheckoutProps) {
  const [orders, setOrders] = useState<BuyerOrder[]>([]);
  const [shared, setShared] = useState<Shared>(EMPTY_SHARED);
  const [source, setSource] = useState<"personal" | "shared">("personal");
  const [role, setRole] = useState<"buyer" | "helper">("buyer");
  const [loaded, setLoaded] = useState(false);
  const [voucher, setVoucher] = useState("");
  const [appliedCode, setAppliedCode] = useState("");
  const [voucherMessage, setVoucherMessage] = useState("");
  const [payment, setPayment] = useState<BuyerOrder["payment"]>("cod");
  const [delivery, setDelivery] = useState("standard");
  const [recipient, setRecipient] = useState({
    name: "",
    phone: "",
    city: "",
    address: "",
  });
  const [savedAddresses, setSavedAddresses] = useState<
    (Recipient & { id: string })[]
  >([]);
  const [savedAddressId, setSavedAddressId] = useState("");
  const [addressInvalid, setAddressInvalid] = useState(false);
  const selectedAddress = useRef("");
  const initializedAddress = useRef(false);
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [accountRevision, setAccountRevision] = useState(0);
  const [availablePayments, setAvailablePayments] = useState<string[]>(["cod"]);
  const [invoiceEnabled, setInvoiceEnabled] = useState(false);
  const [invoice, setInvoice] = useState({ name: "", email: "" });
  const [paymentOutcome, setPaymentOutcome] = useState<
    "success" | "pending" | "failure"
  >("success");
  const [isReview, setIsReview] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [candidate, setCandidate] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const confirming = useRef(false);
  const [checking, setChecking] = useState(false);
  const pendingCheck = useRef<AbortController | null>(null);
  useEffect(() => {
    setOrders(readLocal<BuyerOrder[]>(ORDERS_KEY, []));
    const refresh = () => setShared(readLocal(SHARED_KEY, EMPTY_SHARED));
    refresh();
    function sync(e: StorageEvent) {
      if (e.key === SHARED_KEY) refresh();
    }
    window.addEventListener("storage", sync);
    setSource(readLocal(SOURCE_KEY, "personal"));

    setLoaded(true);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useEffect(() => {
    if (path !== "/checkout") setIsReview(false);
    if (path !== "/shared") setRole("buyer");
    if (path === "/orders" || path === "/success")
      setOrders(readLocal<BuyerOrder[]>(ORDERS_KEY, []));
  }, [path]);

  useEffect(() => {
    if (path !== "/checkout" || !currentAccount()) return;
    let live = true;
    const refresh = async () => {
      setAccountLoading(true);
      try {
        const data = await accountRequest<AccountSnapshot>();
        if (!live) return;
        const addresses = data.addresses.map((a) => ({
          id: a.id,
          name: a.recipient,
          phone: a.phone,
          city: a.city,
          address: a.detail,
        }));
        setSavedAddresses(addresses);
        setAvailablePayments(data.availablePayments);
        setPayment(data.paymentChoice);
        setAccountError("");
        const selected = selectedAddress.current;
        if (selected && !addresses.some((a) => a.id === selected)) {
          selectedAddress.current = "";
          setSavedAddressId("");
          setRecipient({ name: "", phone: "", city: "", address: "" });
          setIsReview(false);
          setAddressInvalid(true);
          setError(
            "Địa chỉ đã chọn đã bị xóa. Vui lòng chọn hoặc nhập lại địa chỉ.",
          );
        } else if (!initializedAddress.current) {
          initializedAddress.current = true;
          const preferred = data.addresses.find((a) => a.isDefault);
          const found = addresses.find((a) => a.id === preferred?.id);
          if (found) {
            selectedAddress.current = found.id;
            setSavedAddressId(found.id);
            setRecipient(found);
          }
        }
      } catch (e) {
        if (live)
          setAccountError(
            e instanceof Error
              ? e.message
              : "Không thể tải thông tin tài khoản.",
          );
      } finally {
        if (live) setAccountLoading(false);
      }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
    };
  }, [path, accountRevision]);

  const sharedCheckout =
    !purchase && path === "/checkout" && source === "shared";
  const selected = purchase && products.find((p) => p.id === purchase.id);
  const items = purchase
    ? selected &&
      Number.isSafeInteger(purchase.quantity) &&
      purchase.quantity > 0 &&
      purchase.quantity <= selected.stock
      ? [{ ...selected, quantity: purchase.quantity }]
      : []
    : getItems(sharedCheckout ? shared.cart : cart, products);
  const subtotal = sumItems(items);
  const checkoutItemsRevision = JSON.stringify(
    items.map(({ id, quantity, price, stock }) => [id, quantity, price, stock]),
  );
  useEffect(() => {
    setChecking(false);
    return () => {
      pendingCheck.current?.abort();
      confirming.current = false;
    };
  }, [
    path,
    isReview,
    subtotal,
    payment,
    appliedCode,
    recipient.name,
    recipient.phone,
    recipient.city,
    recipient.address,
    delivery,
    savedAddressId,
    checkoutItemsRevision,
  ]);

  const shipping = items.length
    ? delivery === "express" && path === "/checkout"
      ? 40_000
      : 25_000
    : 0;
  const offer = findVoucher(appliedCode);
  const discount =
    offer && subtotal >= offer.minimum
      ? Math.min(Math.round((subtotal * offer.rate) / 100), offer.cap)
      : 0;
  const stockIssue = items.some((item) => item.quantity > item.stock);
  const lastOrder = orders[0];

  function updateShared(next: Shared) {
    const current = readLocal(SHARED_KEY, EMPTY_SHARED);
    if (JSON.stringify(current) !== JSON.stringify(shared)) {
      setShared(current);
      setError("Giỏ chia sẻ đã thay đổi. Hãy kiểm tra lại quyền và sản phẩm.");
      return false;
    }
    try {
      writeLocal(SHARED_KEY, next);
    } catch {
      setError("Không thể lưu giỏ hàng chia sẻ trên thiết bị này.");
      return false;
    }
    setShared(next);
    setError("");
    return true;
  }

  function changeQuantity(
    current: Cart,
    id: string,
    quantity: number,
    save: (next: Cart) => void,
  ) {
    const next = { ...current };
    if (quantity <= 0) {
      delete next[id];
    } else {
      const stock = products.find((product) => product.id === id)?.stock ?? 0;
      if (!stock) return;
      next[id] = Math.min(quantity, stock);
    }
    save(next);
  }

  function beginCheckout(nextSource: "personal" | "shared") {
    if (!currentAccount()) {
      go(shoppingSignInUrl("/checkout"));
      return;
    }
    try {
      writeLocal(SOURCE_KEY, nextSource);
    } catch {
      setError("Không thể lưu nguồn giỏ hàng trên thiết bị này.");
      return;
    }
    setSource(nextSource);
    if (nextSource === "shared") {
      setAppliedCode("");
      setVoucher("");
      setVoucherMessage("");
    }
    confirming.current = false;
    setError("");
    setIsReview(false);
    go("/checkout");
  }

  const voucherCheck = useRef<AbortController | null>(null);
  useEffect(
    () => () => voucherCheck.current?.abort(),
    [voucher, subtotal, path],
  );
  async function applyVoucher(event: FormEvent) {
    event.preventDefault();
    voucherCheck.current?.abort();
    const offer = findVoucher(voucher);
    setAppliedCode("");
    if (!offer || subtotal < offer.minimum) {
      setVoucherMessage(
        !offer
          ? "Mã chưa hợp lệ. Bạn có thể dùng mã thử ENAB10."
          : "Đơn hàng chưa đạt mức tối thiểu.",
      );
      return;
    }
    const controller = new AbortController();
    voucherCheck.current = controller;
    setVoucherMessage("Đang kiểm tra mã…");
    try {
      const response = await fetch(
        "/api/checkout/preview?" + new URLSearchParams({ code: offer.code }),
        {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8000),
          ]),
        },
      );
      const preview = await response.json();
      if (controller.signal.aborted) return;
      if (response.status === 409) {
        setVoucherMessage(expiredVoucherReason);
        return;
      }
      if (!response.ok || preview.valid !== true) throw Error();
      setAppliedCode(offer.code);
      setVoucherMessage("Đã áp dụng mã " + offer.code + ".");
    } catch {
      if (!controller.signal.aborted)
        setVoucherMessage(
          "Không thể kiểm tra mã. Hãy kiểm tra kết nối rồi thử lại.",
        );
    }
  }

  async function confirmOrder() {
    if (!currentAccount()) {
      go(
        shoppingSignInUrl(
          purchase
            ? "/checkout?" +
                new URLSearchParams({
                  buy: purchase.id,
                  quantity: String(purchase.quantity),
                })
            : "/checkout",
        ),
      );
      return;
    }
    if (
      accountLoading ||
      accountError ||
      addressInvalid ||
      !availablePayments.includes(payment)
    )
      return;
    if (confirming.current || stockIssue || items.length === 0 || !isReview)
      return;
    if (!navigator.onLine) {
      setError("Chưa gửi đơn. Hãy kết nối mạng rồi thử lại.");
      return;
    }
    const controller = new AbortController();
    pendingCheck.current = controller;
    confirming.current = true;
    setChecking(true);
    setError("");
    let createdAt: string;
    const actor = currentAccount()?.id ?? null;
    if (!actor) {
      confirming.current = false;
      setChecking(false);
      return;
    }
    try {
      if (actor) {
        const snapshot = await accountRequest<AccountSnapshot>();
        if (controller.signal.aborted) return;
        const issue = checkoutAccountIssue(
          snapshot,
          actor,
          selectedAddress.current,
          recipient,
          payment,
        );
        if (issue) {
          if (issue.kind === "address") {
            selectedAddress.current = "";
            setSavedAddressId("");
            setAddressInvalid(true);
            setIsReview(false);
            setRecipient({ name: "", phone: "", city: "", address: "" });
          }
          if (issue.kind === "payment") {
            setAvailablePayments(snapshot.availablePayments);
            setIsReview(false);
          }
          setError(issue.message);
          return;
        }
      }
      const response = await fetch(
        "/api/checkout/preview?" + new URLSearchParams({ code: appliedCode }),
        {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8000),
          ]),
        },
      );
      const preview = await response.json();
      if (controller.signal.aborted) return;
      if (response.status === 409 && offer) {
        setAppliedCode("");
        setError(expiredVoucherReason + " Vui lòng kiểm tra lại tổng tiền.");
        return;
      }
      if (!response.ok || preview.valid !== true || !navigator.onLine)
        throw Error();
      createdAt = new Date(preview.serverTime).toISOString();
      if ((currentAccount()?.id ?? null) !== actor) {
        setError("Tài khoản đã thay đổi. Vui lòng kiểm tra lại đơn hàng.");
        return;
      }
    } catch {
      if (!controller.signal.aborted)
        setError(
          "Chưa gửi đơn. Không thể kiểm tra đơn hàng. Hãy kiểm tra kết nối rồi thử lại.",
        );
      return;
    } finally {
      if (!controller.signal.aborted) {
        confirming.current = false;
        setChecking(false);
      }
    }
    if (
      offer &&
      (isVoucherExpired(offer, Date.parse(createdAt)) || discount === 0)
    ) {
      setAppliedCode("");
      setError(expiredVoucherReason + " Vui lòng kiểm tra lại tổng tiền.");
      return;
    }
    if (payment === "online" && paymentOutcome === "failure") {
      setError(
        "Thanh toán thử thất bại. Giỏ hàng và thông tin nhận hàng vẫn được giữ. Chọn Chỉnh sửa thông tin để thử lại.",
      );
      return;
    }
    if (sharedCheckout) {
      const latest = readLocal(SHARED_KEY, EMPTY_SHARED);
      if (
        latest.status !== "review" ||
        Date.parse(createdAt) - latest.invitedAt >= 30 * DAY ||
        JSON.stringify(latest.cart) !== JSON.stringify(shared.cart)
      ) {
        setShared(latest);
        setIsReview(false);
        setError("Giỏ chia sẻ đã thay đổi. Hãy quay lại giỏ để duyệt lại.");
        return;
      }
    }
    const orderCode = Array.from(
      crypto.getRandomValues(new Uint8Array(6)),
      (byte) => byte.toString(16).padStart(2, "0"),
    )
      .join("")
      .toUpperCase();
    confirming.current = true;
    const order: BuyerOrder = {
      id: "EN-" + orderCode,
      createdAt,
      items: items.map(
        ({ id, name, price, quantity, image, shop, shopId }) => ({
          id,
          name,
          price,
          quantity,
          image,
          shop,
          shopId,
        }),
      ),
      total: subtotal + shipping - discount,
      subtotal,
      shipping,
      discount,
      payment,
      recipient: { ...recipient },
      ...(payment === "online" && paymentOutcome === "pending"
        ? { status: "pending" as const }
        : {}),
      ...(invoiceEnabled ? { invoice } : {}),
    };
    try {
      const next = [order, ...readLocal<BuyerOrder[]>(ORDERS_KEY, [])];
      writeLocal(ORDERS_KEY, next);
      setOrders(next);
    } catch {
      confirming.current = false;
      setError(
        "Chưa thể lưu đơn hàng. Thông tin đã nhập vẫn được giữ. Hãy thử lại.",
      );
      return;
    }
    if (sharedCheckout) {
      updateShared({ ...shared, cart: {}, status: "completed" });
    } else if (!purchase) {
      setCart({});
    }
    setRecipient({ name: "", phone: "", city: "", address: "" });
    setSavedAddressId("");
    setInvoiceEnabled(false);
    setInvoice({ name: "", email: "" });
    setPaymentOutcome("success");
    setAppliedCode("");
    setVoucher("");
    setVoucherMessage("");
    setIsReview(false);
    setError("");
    go("/success");
  }

  const back = (label: string, route: string) => (
    <button
      type="button"
      className="ck-back"
      onClick={() => {
        setError("");
        go(route);
      }}
    >
      <ArrowLeft size={17} aria-hidden="true" />
      {label}
    </button>
  );
  const browse = (
    <button type="button" className="ck-button" onClick={() => go("/")}>
      Khám phá sản phẩm <ArrowRight size={18} />
    </button>
  );
  const currentError = error && (
    <p className="ck-alert ck-error" role="alert">
      {error}
    </p>
  );

  if (path === "/orders" || path === "/success") {
    const success = path === "/success";
    return (
      <main className="checkout ck-container">
        {back("Về trang chủ", "/")}
        {success && lastOrder ? (
          <>
            <Steps step={3} />
            <section className="ck-panel ck-empty ck-success">
              <div className="ck-empty-icon">
                {lastOrder.status === "pending" ? (
                  <Clock3 size={34} aria-hidden="true" />
                ) : (
                  <CircleCheck size={34} aria-hidden="true" />
                )}
              </div>
              <h1>
                {lastOrder.status === "pending"
                  ? "Đơn hàng đang xử lý"
                  : "Đặt hàng thành công!"}
              </h1>
              <p>
                {lastOrder.status === "pending" &&
                  "Đang xác minh thanh toán. Vui lòng không thanh toán lại. "}
                Đơn thử <strong>{lastOrder.id}</strong> đã được ghi nhận trên
                thiết bị này.
              </p>
              <dl className="ck-success-total">
                <dt>Tổng thanh toán</dt>
                <dd>{currency.format(lastOrder.total)}</dd>
              </dl>
              <div className="ck-inline">
                <button
                  type="button"
                  className="ck-button"
                  onClick={() => go("/orders")}
                >
                  Xem đơn hàng <ArrowRight size={18} />
                </button>
                <button
                  type="button"
                  className="ck-button ck-secondary"
                  onClick={() => go("/")}
                >
                  Tiếp tục mua sắm
                </button>
              </div>
            </section>
          </>
        ) : (
          <>
            <h1>{success ? "Xác nhận đơn hàng" : "Đơn hàng của tôi"}</h1>
            <p className="ck-intro">
              Xem lại đơn hàng thử đã đặt trên thiết bị này.
            </p>
            {orders.length
              ? orders.map((order) => (
                  <article
                    className="ck-panel ck-order"
                    id={order.id}
                    key={order.id}
                  >
                    <header className="ck-order-head">
                      <div>
                        <h2>{order.id}</h2>
                        <time dateTime={order.createdAt}>
                          {dateFormat.format(new Date(order.createdAt))}
                        </time>
                      </div>
                      <span className="ck-chip ck-confirmed">
                        <Check size={15} />{" "}
                        {order.status === "pending"
                          ? "Đang xử lý"
                          : "Đã tiếp nhận"}
                      </span>
                    </header>
                    <ul className="ck-order-items">
                      {order.items.map((item) => (
                        <li key={item.id}>
                          {item.image && (
                            <img
                              alt=""
                              src={item.image}
                              width={54}
                              height={54}
                            />
                          )}
                          <div>
                            <button
                              type="button"
                              className="ck-title-link"
                              onClick={() => go("/product/" + item.id)}
                            >
                              {item.name}
                            </button>
                            <small>
                              {item.shop} · Số lượng {item.quantity}
                            </small>
                          </div>
                          <strong>
                            {currency.format(item.price * item.quantity)}
                          </strong>
                        </li>
                      ))}
                    </ul>
                    <footer className="ck-order-foot">
                      <div>
                        <span>
                          {order.payment === "online"
                            ? "Thanh toán trực tuyến thử"
                            : "Thanh toán khi nhận hàng thử"}
                        </span>
                        <strong>{currency.format(order.total)}</strong>
                      </div>
                      <div className="ck-order-contact">
                        <a
                          className="ck-button ck-secondary"
                          href={
                            "/account?" +
                            new URLSearchParams({ view: "order", id: order.id })
                          }
                        >
                          Chi tiết đơn hàng
                        </a>
                        {[
                          ...new Map(
                            order.items.map((item) => [
                              item.shopId ?? item.shop,
                              item,
                            ]),
                          ).values(),
                        ].map(({ shop, shopId }) => (
                          <button
                            type="button"
                            key={shopId ?? shop}
                            className="ck-button ck-secondary"
                            onClick={() =>
                              go(
                                "/messages?shop=" +
                                  encodeURIComponent(shop) +
                                  (shopId
                                    ? "&shopId=" + encodeURIComponent(shopId)
                                    : "") +
                                  "&order=" +
                                  encodeURIComponent(order.id),
                              )
                            }
                          >
                            <MessageCircle size={18} /> Nhắn tin {shop}
                          </button>
                        ))}
                      </div>
                    </footer>
                  </article>
                ))
              : loaded && (
                  <Empty
                    icon={<PackageCheck size={32} />}
                    title="Bạn chưa có đơn hàng"
                    description="Khi bạn đặt hàng thử, thông tin đơn sẽ xuất hiện ở đây."
                    action={browse}
                  />
                )}
          </>
        )}
      </main>
    );
  }

  if (path === "/shared") {
    const sharedItems = getItems(shared.cart, products);
    const now = Date.now();
    const expired =
      shared.status === "pending"
        ? now - shared.invitedAt >= DAY
        : ["active", "review"].includes(shared.status) &&
          now - shared.invitedAt >= 30 * DAY;
    const canInvite =
      expired || ["none", "revoked", "completed"].includes(shared.status);
    const statusLabels: Record<Shared["status"], string> = {
      none: "Chưa mời người hỗ trợ",
      pending: "Đang chờ chấp nhận",
      active: "Đang chuẩn bị giỏ",
      review: "Sẵn sàng để duyệt",
      revoked: "Đã thu hồi quyền",
      completed: "Đã hoàn tất",
    };

    function invite(event: FormEvent) {
      event.preventDefault();
      if (
        updateShared({
          ...shared,
          email: inviteEmail.trim(),
          status: "pending",
          invitedAt: Date.now(),
        })
      ) {
        setNotice("Đã tạo lời mời thử trên thiết bị này.");
        setInviteEmail("");
      }
    }

    return (
      <main
        data-helper-preview={role === "helper"}
        className="checkout ck-container"
      >
        {role === "buyer" && back("Về giỏ hàng cá nhân", "/cart")}
        <div className="ck-shared-hero">
          <div className="ck-shared-icon">
            <UsersRound size={28} aria-hidden="true" />
          </div>
          <div>
            <h1>Giỏ hàng chia sẻ</h1>
            <p>
              Chuẩn bị đơn cùng người bạn tin cậy. Chủ giỏ duyệt và đặt hàng.
            </p>
          </div>
          <span className="ck-chip">
            {role === "buyer" ? "Chủ giỏ" : "Người hỗ trợ"}
          </span>
        </div>
        <div className="ck-layout">
          <div className="ck-stack">
            {currentError}
            <section className="ck-panel ck-section">
              <h2>{role === "buyer" ? "Người hỗ trợ" : "Lời mời hỗ trợ"}</h2>
              <p className="ck-muted">
                Đây là bản thử trên thiết bị này. Lời mời được tạo tại đây để
                bạn trải nghiệm cả hai vai trò.
              </p>
              <div className="ck-shared-status">
                <span className="ck-chip">
                  {expired ? "Đã hết hạn" : statusLabels[shared.status]}
                </span>
                {shared.email && <span>{shared.email}</span>}
              </div>
              {role === "buyer" && canInvite && (
                <form onSubmit={invite} className="ck-invite-form">
                  <label>
                    Email người hỗ trợ
                    <input
                      type="email"
                      value={inviteEmail}
                      onChange={(event) => setInviteEmail(event.target.value)}
                      required
                      placeholder="ban@example.com"
                    />
                  </label>
                  <button type="submit" className="ck-button">
                    <UserRoundPlus size={19} /> Tạo lời mời thử
                  </button>
                </form>
              )}
              {role === "buyer" && !canInvite && (
                <div className="ck-inline">
                  <button
                    type="button"
                    className="ck-button ck-secondary"
                    onClick={() => {
                      setRole("helper");
                      setNotice("");
                    }}
                  >
                    Mở vai trò người hỗ trợ
                  </button>
                  <button
                    type="button"
                    className="ck-text-action"
                    onClick={() => {
                      if (updateShared({ ...shared, status: "revoked" }))
                        setNotice("Đã thu hồi quyền hỗ trợ.");
                    }}
                  >
                    Thu hồi quyền
                  </button>
                </div>
              )}
              {role === "helper" && (
                <div className="ck-inline">
                  {!expired && shared.status === "pending" && (
                    <button
                      type="button"
                      className="ck-button"
                      onClick={() => {
                        if (updateShared({ ...shared, status: "active" }))
                          setNotice("Đã chấp nhận lời mời.");
                      }}
                    >
                      Chấp nhận lời mời thử
                    </button>
                  )}
                  <button
                    type="button"
                    className="ck-button ck-secondary"
                    onClick={() => {
                      setRole("buyer");
                      setNotice("");
                    }}
                  >
                    Về vai trò chủ giỏ
                  </button>
                </div>
              )}
              <p className="ck-feedback" role="status">
                {notice}
              </p>
            </section>
            {(role === "buyer" ||
              (!expired && ["active", "review"].includes(shared.status))) && (
              <div className="ck-stack">
                <section className="ck-panel ck-section">
                  <h2>Sản phẩm trong giỏ chia sẻ</h2>
                  {role === "helper" && shared.status === "active" && (
                    <form
                      className="ck-invite-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (!candidate) return;
                        changeQuantity(
                          shared.cart,
                          candidate,
                          (shared.cart[candidate] ?? 0) + 1,
                          (next) => updateShared({ ...shared, cart: next }),
                        );
                        setCandidate("");
                      }}
                    >
                      <label>
                        Thêm sản phẩm
                        <select
                          value={candidate}
                          required
                          onChange={(event) => setCandidate(event.target.value)}
                        >
                          <option value="">Chọn sản phẩm</option>
                          {products
                            .filter(
                              (product) =>
                                product.stock > (shared.cart[product.id] ?? 0),
                            )
                            .map((product) => (
                              <option key={product.id} value={product.id}>
                                {product.name} ·{" "}
                                {currency.format(product.price)}
                              </option>
                            ))}
                        </select>
                      </label>
                      <button type="submit" className="ck-button ck-secondary">
                        <Plus size={18} /> Thêm
                      </button>
                    </form>
                  )}
                  {!sharedItems.length && (
                    <p className="ck-muted">Giỏ chia sẻ đang trống.</p>
                  )}
                </section>
                <ItemList
                  items={sharedItems}
                  changeQuantity={
                    role === "helper" && shared.status === "active"
                      ? (id, quantity) =>
                          changeQuantity(shared.cart, id, quantity, (next) =>
                            updateShared({ ...shared, cart: next }),
                          )
                      : undefined
                  }
                />
                {role === "helper" &&
                  shared.status === "active" &&
                  sharedItems.length > 0 && (
                    <button
                      type="button"
                      className="ck-button ck-fit"
                      onClick={() => {
                        if (updateShared({ ...shared, status: "review" })) {
                          setRole("buyer");
                          setNotice(
                            "Chủ giỏ có thể xem lại sản phẩm và tổng tiền.",
                          );
                        }
                      }}
                    >
                      <Check size={18} /> Sẵn sàng để duyệt
                    </button>
                  )}
              </div>
            )}
          </div>
          <aside className="ck-panel ck-section ck-summary">
            {role === "buyer" ? (
              <>
                <h2>Duyệt giỏ chia sẻ</h2>
                <p className="ck-muted">
                  Xem sản phẩm và tạm tính trước khi nhập thông tin nhận hàng
                  riêng.
                </p>
                <dl className="ck-totals">
                  <div className="ck-grand">
                    <dt>Tạm tính</dt>
                    <dd>{currency.format(sumItems(sharedItems))}</dd>
                  </div>
                </dl>
                <button
                  type="button"
                  className="ck-button ck-block"
                  disabled={
                    expired ||
                    shared.status !== "review" ||
                    !sharedItems.length ||
                    sharedItems.some((item) => item.quantity > item.stock)
                  }
                  onClick={() => beginCheckout("shared")}
                >
                  Duyệt và thanh toán <ArrowRight size={18} />
                </button>
              </>
            ) : (
              <>
                <h2>Phạm vi hỗ trợ</h2>
                <p className="ck-muted">
                  Bạn có thể xem và chỉnh sửa sản phẩm trong giỏ chia sẻ. Chủ
                  giỏ sẽ tự nhập thông tin nhận hàng và thanh toán.
                </p>
              </>
            )}
          </aside>
        </div>
      </main>
    );
  }

  if (path === "/checkout") {
    const cartRoute = sharedCheckout ? "/shared" : "/cart";
    return (
      <main className="checkout ck-container">
        {purchase
          ? back(
              selected ? "Về sản phẩm" : "Xem sản phẩm",
              selected ? "/product/" + selected.id : "/products",
            )
          : back(
              sharedCheckout ? "Về giỏ hàng chia sẻ" : "Về giỏ hàng",
              cartRoute,
            )}
        <h1>Thanh toán</h1>
        <p className="ck-intro">
          Kiểm tra thông tin nhận hàng và tổng chi phí trước khi đặt đơn thử.
        </p>
        <Steps step={isReview ? 2 : 1} direct={!!purchase} />
        {accountLoading && (
          <p role="status">Đang tải địa chỉ và phương thức thanh toán…</p>
        )}
        {accountError && (
          <div role="alert">
            <p>{accountError}</p>
            <button
              type="button"
              className="ck-button ck-secondary"
              onClick={() => {
                setAccountError("");
                setAccountRevision((n) => n + 1);
              }}
            >
              Tải lại thông tin tài khoản
            </button>
          </div>
        )}

        {loaded && !items.length ? (
          <Empty
            icon={<ShoppingBag size={32} />}
            title={
              purchase ? "Không thể mua sản phẩm này" : "Giỏ hàng đang trống"
            }
            description={
              purchase
                ? "Sản phẩm hoặc số lượng đã chọn không còn khả dụng."
                : "Thêm sản phẩm để tiếp tục thanh toán."
            }
            action={browse}
          />
        ) : (
          loaded && (
            <div className="ck-layout">
              <div className="ck-stack">
                <div className="ck-alert">
                  <ShieldCheck size={21} aria-hidden="true" />
                  <span>
                    Chế độ thử nghiệm. Bạn có thể nhập thông tin nhận hàng mẫu
                    và đặt đơn với số tiền mô phỏng.
                  </span>
                </div>
                {purchase && !isReview && <ItemList items={items} />}
                {currentError}
                {stockIssue && (
                  <p role="alert" className="ck-alert ck-error">
                    Số lượng trong giỏ vượt quá tồn kho. Vui lòng cập nhật giỏ
                    hàng.
                  </p>
                )}
                {isReview ? (
                  <>
                    <section className="ck-panel ck-section">
                      <h2>
                        <MapPin size={23} /> Kiểm tra thông tin nhận hàng
                      </h2>
                      <dl className="ck-review-details">
                        <div>
                          <dt>Người nhận</dt>
                          <dd>
                            {recipient.name} · {recipient.phone}
                          </dd>
                        </div>
                        <div>
                          <dt>Địa chỉ</dt>
                          <dd>
                            {recipient.address}, {recipient.city}
                          </dd>
                        </div>
                        <div>
                          <dt>Giao hàng</dt>
                          <dd>
                            {delivery === "express"
                              ? "Giao nhanh"
                              : "Giao tiêu chuẩn"}
                          </dd>
                        </div>
                        <div>
                          <dt>Thanh toán</dt>
                          <dd>
                            {payment === "online"
                              ? "Thanh toán trực tuyến thử"
                              : "Thanh toán khi nhận hàng thử"}
                          </dd>
                        </div>
                        {invoiceEnabled && (
                          <div>
                            <dt>Thông tin hóa đơn</dt>
                            <dd>
                              {invoice.name} · {invoice.email}
                            </dd>
                          </div>
                        )}
                      </dl>
                      <button
                        type="button"
                        className="ck-text-action"
                        onClick={() => setIsReview(false)}
                      >
                        Chỉnh sửa thông tin
                      </button>
                    </section>
                    <ItemList items={items} />
                  </>
                ) : (
                  <form
                    id="ck-checkout-form"
                    className="ck-stack"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (
                        accountLoading ||
                        accountError ||
                        addressInvalid ||
                        !availablePayments.includes(payment)
                      )
                        return;
                      const parsed = addressSchema.safeParse({
                        recipient: recipient.name,
                        phone: recipient.phone,
                        city: recipient.city,
                        detail: recipient.address,
                      });
                      if (!parsed.success) {
                        setError(parsed.error.issues[0].message);
                        return;
                      }
                      setIsReview(true);
                      setError("");
                    }}
                  >
                    <section className="ck-panel ck-section">
                      <h2>
                        <MapPin size={23} /> Thông tin nhận hàng
                      </h2>
                      {savedAddresses.length > 0 && (
                        <label className="ck-address-picker">
                          Chọn địa chỉ đã lưu
                          <select
                            value={savedAddressId}
                            onChange={(event) => {
                              setAddressInvalid(false);
                              selectedAddress.current = event.target.value;
                              setSavedAddressId(event.target.value);
                              const selected = savedAddresses.find(
                                ({ id }) => id === event.target.value,
                              );
                              if (selected) setRecipient(selected);
                            }}
                          >
                            <option value="">Nhập địa chỉ</option>
                            {savedAddresses.map((entry) => (
                              <option key={entry.id} value={entry.id}>
                                {entry.name} · {entry.address}, {entry.city}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <div className="ck-fields">
                        <label>
                          Họ và tên{" "}
                          <input
                            autoComplete="name"
                            required
                            value={recipient.name}
                            onChange={(event) => {
                              setAddressInvalid(false);
                              selectedAddress.current = "";
                              initializedAddress.current = true;
                              setSavedAddressId("");
                              setRecipient({
                                ...recipient,
                                name: event.target.value,
                              });
                            }}
                          />
                        </label>
                        <label>
                          Số điện thoại{" "}
                          <input
                            autoComplete="tel"
                            type="tel"
                            required
                            value={recipient.phone}
                            onChange={(event) => {
                              selectedAddress.current = "";
                              initializedAddress.current = true;
                              setSavedAddressId("");
                              setRecipient({
                                ...recipient,
                                phone: event.target.value,
                              });
                            }}
                          />
                        </label>
                        <label>
                          Địa chỉ{" "}
                          <input
                            autoComplete="street-address"
                            required
                            value={recipient.address}
                            onChange={(event) => {
                              selectedAddress.current = "";
                              initializedAddress.current = true;
                              setSavedAddressId("");
                              setRecipient({
                                ...recipient,
                                address: event.target.value,
                              });
                            }}
                          />
                        </label>
                        <label>
                          Tỉnh hoặc thành phố{" "}
                          <input
                            autoComplete="address-level1"
                            required
                            value={recipient.city}
                            onChange={(event) => {
                              selectedAddress.current = "";
                              initializedAddress.current = true;
                              setSavedAddressId("");
                              setRecipient({
                                ...recipient,
                                city: event.target.value,
                              });
                            }}
                          />
                        </label>
                      </div>
                    </section>
                    <section className="ck-panel ck-section">
                      <h2>Hóa đơn</h2>
                      <label className="ck-invoice-choice">
                        <input
                          type="checkbox"
                          checked={invoiceEnabled}
                          onChange={(event) =>
                            setInvoiceEnabled(event.target.checked)
                          }
                        />{" "}
                        Thêm thông tin hóa đơn thử
                      </label>
                      {invoiceEnabled && (
                        <div className="ck-fields">
                          <label>
                            Tên cá nhân hoặc đơn vị
                            <input
                              required
                              pattern=".*\S.*"
                              maxLength={100}
                              value={invoice.name}
                              onChange={(event) =>
                                setInvoice({
                                  ...invoice,
                                  name: event.target.value,
                                })
                              }
                            />
                          </label>
                          <label>
                            Email nhận hóa đơn
                            <input
                              required
                              type="email"
                              value={invoice.email}
                              onChange={(event) =>
                                setInvoice({
                                  ...invoice,
                                  email: event.target.value,
                                })
                              }
                            />
                          </label>
                        </div>
                      )}
                    </section>
                    <fieldset className="ck-panel ck-section ck-options">
                      <legend>
                        <Truck size={23} /> Phương thức giao hàng
                      </legend>
                      <label>
                        <input
                          type="radio"
                          name="delivery"
                          value="standard"
                          checked={delivery === "standard"}
                          onChange={() => setDelivery("standard")}
                        />
                        <span>
                          Giao tiêu chuẩn <small>3–5 ngày dự kiến</small>
                        </span>
                        <strong>{currency.format(25_000)}</strong>
                      </label>
                      <label>
                        <input
                          type="radio"
                          name="delivery"
                          value="express"
                          checked={delivery === "express"}
                          onChange={() => setDelivery("express")}
                        />
                        <span>
                          Giao nhanh <small>1–2 ngày dự kiến</small>
                        </span>
                        <strong>{currency.format(40_000)}</strong>
                      </label>
                    </fieldset>
                    <fieldset className="ck-panel ck-section ck-options">
                      <legend>
                        <CreditCard size={23} /> Phương thức thanh toán
                      </legend>
                      {availablePayments.includes("online") && (
                        <label>
                          <input
                            type="radio"
                            name="payment"
                            value="online"
                            disabled={!availablePayments.includes("online")}
                            checked={payment === "online"}
                            onChange={() => setPayment("online")}
                          />
                          <span>
                            Thanh toán trực tuyến thử{" "}
                            <small>Mô phỏng xử lý giao dịch</small>
                          </span>
                          <CreditCard size={20} aria-hidden="true" />
                        </label>
                      )}
                      <label>
                        <input
                          type="radio"
                          name="payment"
                          value="cod"
                          checked={payment === "cod"}
                          onChange={() => setPayment("cod")}
                        />
                        <span>Thanh toán khi nhận hàng thử</span>
                        <Banknote size={20} aria-hidden="true" />
                      </label>
                    </fieldset>
                    {payment === "online" && (
                      <details className="ck-panel ck-section">
                        <summary>Kịch bản thanh toán thử</summary>
                        <label className="ck-address-picker">
                          Kết quả mô phỏng
                          <select
                            value={paymentOutcome}
                            onChange={(event) =>
                              setPaymentOutcome(
                                event.target.value as typeof paymentOutcome,
                              )
                            }
                          >
                            <option value="success">Thành công</option>
                            <option value="pending">Đang xử lý</option>
                            <option value="failure">Thất bại</option>
                          </select>
                        </label>
                      </details>
                    )}
                  </form>
                )}
              </div>
              <Totals {...{ subtotal, discount, shipping }}>
                {isReview ? (
                  <button
                    type="button"
                    className="ck-button ck-block"
                    disabled={
                      stockIssue ||
                      checking ||
                      accountLoading ||
                      !!accountError ||
                      addressInvalid
                    }
                    onClick={confirmOrder}
                  >
                    {checking ? "Đang kiểm tra đơn…" : "Xác nhận đặt đơn thử"}{" "}
                    <ArrowRight size={18} />
                  </button>
                ) : (
                  <button
                    type="submit"
                    form="ck-checkout-form"
                    className="ck-button ck-block"
                    disabled={stockIssue}
                  >
                    Xem lại đơn hàng <ArrowRight size={18} />
                  </button>
                )}
                <p className="ck-secure">
                  <LockKeyhole size={16} aria-hidden="true" /> Thanh toán mô
                  phỏng
                </p>
              </Totals>
            </div>
          )
        )}
      </main>
    );
  }

  return (
    <main className="checkout ck-container">
      {back("Tiếp tục mua sắm", "/")}
      <div className="ck-heading">
        <div>
          <h1>Giỏ hàng</h1>
          <p className="ck-intro">
            {items.reduce((count, item) => count + item.quantity, 0)} sản phẩm
            trong giỏ cá nhân
          </p>
        </div>
        <button
          type="button"
          className="ck-button ck-secondary"
          onClick={() => go("/orders")}
        >
          <ReceiptText size={18} /> Đơn hàng của tôi
        </button>
      </div>
      <Steps step={0} />
      {currentError}
      {items.length ? (
        <div className="ck-layout">
          <div className="ck-stack">
            <ItemList
              items={items}
              changeQuantity={(id, quantity) =>
                changeQuantity(cart, id, quantity, setCart)
              }
              view={(id) => go("/product/" + id)}
            />
            <section className="ck-panel ck-section ck-voucher">
              <h2>
                <Tag size={22} /> Mã ưu đãi
              </h2>
              <a className="ds-link" href="/offers">
                Xem điều kiện ưu đãi
              </a>
              <form onSubmit={applyVoucher} className="ck-invite-form">
                <label>
                  Nhập mã ưu đãi{" "}
                  <input
                    value={voucher}
                    onChange={(event) => {
                      setVoucher(event.target.value);
                      setVoucherMessage("");
                      setAppliedCode("");
                    }}
                    placeholder="ENAB10"
                    required
                  />
                </label>
                <button type="submit" className="ck-button ck-secondary">
                  Áp dụng
                </button>
              </form>
              <p className="ck-feedback" role="status">
                {voucherMessage}
              </p>
            </section>
          </div>
          <div className="ck-stack">
            <Totals {...{ subtotal, discount, shipping }}>
              <button
                type="button"
                className="ck-button ck-block"
                disabled={stockIssue}
                onClick={() => beginCheckout("personal")}
              >
                Tiếp tục thanh toán <ArrowRight size={18} />
              </button>
              <p className="ck-secure">
                <LockKeyhole size={16} aria-hidden="true" /> Thanh toán mô phỏng
              </p>
            </Totals>
            <SharedNotice open={() => go("/shared")} />
          </div>
        </div>
      ) : (
        <div className="ck-layout">
          <Empty
            icon={<ShoppingBag size={32} />}
            title="Giỏ hàng của bạn đang trống"
            description="Sản phẩm bạn thêm sẽ xuất hiện ở đây."
            action={browse}
          />
          <SharedNotice open={() => go("/shared")} />
        </div>
      )}
    </main>
  );
}

function SharedNotice({ open }: { open: () => void }) {
  return (
    <aside className="ck-shared-note">
      <HandHeart size={24} aria-hidden="true" />
      <h2>Cần người hỗ trợ mua sắm?</h2>
      <p>
        Mời người bạn tin cậy cùng chuẩn bị một giỏ hàng riêng để bạn xem lại.
      </p>
      <button type="button" className="ck-text-action" onClick={open}>
        Mở giỏ hàng chia sẻ <ArrowRight size={17} />
      </button>
    </aside>
  );
}
