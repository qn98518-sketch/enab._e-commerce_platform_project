"use client";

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
import type { Product } from "./model";
import { readDemoSession } from "./demoSession";
import { PolicyArticles, DemoPolicyGate, loadDemoPolicies, readDemoPolicyReceipt, type DisplayPolicy } from "./DemoPolicies";
import { demoRequest } from "./demoApi";
import "./checkout.css";

type Cart = Record<string, number>;
type Item = Product & { quantity: number };
type Order = {
  id: string;
  createdAt: string;
  items: Pick<Item, "id" | "name" | "price" | "quantity" | "image" | "shop" | "shopId">[];
  total: number;
  subtotal: number;
  shipping: number;
  discount: number;
  payment: "cod" | "online";
  policyVersion?: string;
  policySnapshot?:DisplayPolicy[];
  voucherCode?:string;
};
type Shared = {
  cart: Cart;
  email: string;
  status: "none" | "pending" | "active" | "review" | "revoked" | "completed";
  invitedAt: number;
};
type CheckoutProps = {
  voucherCode:string;
  path: string;
  cart: Cart;
  setCart: (cart: Cart) => void;
  products: Product[];
  go: (path: string) => void;
};

const ORDERS_KEY = "enab.orders";
const redemptionKey=(id:string)=>"enab.pending-redemption."+readDemoSession()+"."+id;
function storeOrder(order:Order){
  const current=readLocal<Order[]>(ORDERS_KEY,[]);
  const next=current.some(o=>o.id===order.id)?current:[order,...current];
  writeLocal(ORDERS_KEY,next);
  if(order.voucherCode)localStorage.removeItem(redemptionKey(order.id));
  return next;
}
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
const dateFormat = new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" });
const stages = ["Giỏ hàng", "Nhận hàng", "Thanh toán", "Xác nhận"];

import { readLocal, writeLocal } from "./demoStore";
function getItems(cart: Cart, products: Product[]) {
  return products.flatMap((product) => {
    const quantity = cart[product.id];
    return quantity > 0 ? [{ ...product, quantity }] : [];
  });
}

function sumItems(items: Item[]) {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

function Steps({ step }: { step: number }) {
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
          {label}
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
  const shops = [...new Set(items.map((item) => item.shop))];
  return shops.map((shop) => (
    <section className="ck-panel ck-shop" key={shop} aria-label={shop}>
      <h2>
        <Store size={19} aria-hidden="true" />
        {shop}
      </h2>
      <ul className="ck-item-list">
        {items
          .filter((item) => item.shop === shop)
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
                  <p className="ck-error">Còn {item.stock} sản phẩm</p>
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
  voucherCode,
  path,
  cart,
  setCart,
  products,
  go,
}: CheckoutProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [shared, setShared] = useState<Shared>(EMPTY_SHARED);
  const [source, setSource] = useState<"personal" | "shared">("personal");
  const [role, setRole] = useState<"buyer" | "helper">("buyer");
  const [loaded, setLoaded] = useState(false);
  const [voucher, setVoucher] = useState(voucherCode);
  const [quote,setQuote]=useState<{code:string;discount:number;cart:string}|null>(null);
  const [checking,setChecking]=useState(false);
  const pendingOrder=useRef<{key:string;id:string}|null>(null);
  const [placing,setPlacing]=useState(false);
  const [voucherMessage, setVoucherMessage] = useState("");
  const [payment, setPayment] = useState<Order["payment"]>("online");
  const [delivery, setDelivery] = useState("standard");
  const [recipient, setRecipient] = useState({
    name: "",
    phone: "",
    city: "",
    address: "",
  });
  const [isReview, setIsReview] = useState(false);
  const [policyGate, setPolicyGate] = useState(false);
  const [gatePolicies, setGatePolicies] = useState<DisplayPolicy[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [candidate, setCandidate] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const confirming = useRef(false);

  useEffect(() => {
    setOrders(readLocal<Order[]>(ORDERS_KEY, []));
    // A lost redemption response must not consume a voucher without its order.
    let active=true;
    async function recover(){
      const prefix=redemptionKey("");
      const pending=Object.keys(localStorage).filter(k=>k.startsWith(prefix));
      if(!pending.length)return;
      const wallet=await demoRequest<{code:string;order_id:string|null}[]>("/preferences/vouchers");
      if(!active)return;
      for(const key of pending){
        const order=readLocal<Order|null>(key,null);
        if(!order||key!==redemptionKey(order.id))continue;
        if(wallet.some(v=>v.code===order.voucherCode && v.order_id===order.id)){
          setOrders(storeOrder(order));
          if(order.items.length===Object.keys(cart).length && order.items.every(i=>cart[i.id]===i.quantity))setCart({});
        }
      }
    }
    void recover().catch(()=>{if(active)setError("Chưa khôi phục được đơn dùng mã. Kiểm tra kết nối và dung lượng lưu trữ rồi tải lại.")});
    const refresh = () => setShared(readLocal(SHARED_KEY, EMPTY_SHARED));
    refresh();
    function sync(e: StorageEvent) {
      if (e.key === SHARED_KEY) refresh();
    }
    window.addEventListener("storage", sync);
    setSource(readLocal(SOURCE_KEY, "personal"));
    setLoaded(true);
    return () => {active=false;window.removeEventListener("storage", sync)};
  }, []);

  useEffect(() => {
    if (path !== "/checkout") setIsReview(false);
    if (path !== "/shared") setRole("buyer");
    if (path === "/orders" || path === "/success")
      setOrders(readLocal<Order[]>(ORDERS_KEY, []));
  }, [path]);

  const sharedCheckout = path === "/checkout" && source === "shared";
  const activeCart = sharedCheckout ? shared.cart : cart;
  const items = getItems(activeCart, products);
  const subtotal = sumItems(items);
  const shipping = items.length
    ? delivery === "express" && path === "/checkout"
      ? 40_000
      : 25_000
    : 0;
  const lines=items.map(({id,quantity,price})=>({id,quantity,price}));
  const cartKey=JSON.stringify(lines);
  const discount=quote && quote.cart===cartKey && !sharedCheckout ? quote.discount:0;
  useEffect(()=>{
    if(quote && quote.cart!==cartKey){setQuote(null);setVoucherMessage("Giỏ đã thay đổi. Hãy áp dụng lại mã.")}
  },[cartKey,quote]);
  const stockIssue = Object.entries(activeCart).some(([id, quantity]) => quantity > 0 && (!products.some((item) => item.id === id) || quantity > (products.find((item) => item.id === id)?.stock ?? 0)));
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

  const missingIds=(current:Cart)=>Object.keys(current).filter(id=>current[id]>0&&!products.some(p=>p.id===id));
  function unavailableRows(current:Cart,save?:(next:Cart)=>void){
    return missingIds(current).map(id=>
      <div className="ck-panel" key={id}>
        <p>Sản phẩm không còn bán · {id}</p>
        {save&&<button type="button" className="ck-button ck-secondary" onClick={()=>changeQuantity(current,id,0,save)}>Xóa sản phẩm không còn bán</button>}
      </div>);
  }
  function beginCheckout(nextSource: "personal" | "shared") {
    try {
      writeLocal(SOURCE_KEY, nextSource);
    } catch {
      setError("Không thể lưu nguồn giỏ hàng trên thiết bị này.");
      return;
    }
    setSource(nextSource);
    if (nextSource === "shared") {
      setQuote(null);
      setVoucher("");
      setVoucherMessage("");
    }
    confirming.current = false;
    setError("");
    setIsReview(false);
    go("/checkout");
  }

  async function applyVoucher(event:FormEvent){
    event.preventDefault();
    setChecking(true);setQuote(null);setVoucherMessage("");
    try{
     const result=await demoRequest<{code:string;discount:number}>("/preferences/vouchers/quote",{method:"POST",body:JSON.stringify({code:voucher,lines})});
     setQuote({...result,cart:cartKey});setVoucherMessage("Đã áp dụng mã "+result.code+". Giảm "+currency.format(result.discount));
    }catch(e){setVoucherMessage(e instanceof Error?e.message:"Không thể kiểm tra mã.")}
    finally{setChecking(false)}
  }

  async function confirmOrder() {
    if (confirming.current || stockIssue || items.length === 0 || !isReview)
      return;
    confirming.current = true;
    let policies: DisplayPolicy[];
    try { policies = await loadDemoPolicies(); }
    catch { confirming.current = false; setError("Không thể kiểm tra phiên bản chính sách. Vui lòng thử lại."); return; }
    let receipt = readDemoPolicyReceipt(policies);
    if(receipt){
      try{
        const accepted=await demoRequest<{policy_version_id:string}[]>("/policies/acceptances");
        if(!policies.every(p=>p.key==="accessibility"||accepted.some(a=>a.policy_version_id===p.ref)))receipt=null;
      } catch{confirming.current=false;setError("Không kiểm tra được xác nhận điều khoản.");return}
    }
    if(quote && !discount){confirming.current=false;setError("Giỏ đã thay đổi. Hãy kiểm tra lại mã.");return}
    if (!receipt) { confirming.current = false; setGatePolicies(policies); setPolicyGate(true); return; }
    if (sharedCheckout) {
      const latest = readLocal(SHARED_KEY, EMPTY_SHARED);
      if (
        latest.status !== "review" ||
        Date.now() - latest.invitedAt >= 30 * DAY ||
        JSON.stringify(latest.cart) !== JSON.stringify(shared.cart)
      ) {
        setShared(latest);
        confirming.current = false;
        setIsReview(false);
        setError("Giỏ chia sẻ đã thay đổi. Hãy quay lại giỏ để duyệt lại.");
        return;
      }
    }
    const serverItems = items.filter((item) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(item.id));
    if (serverItems.length) {
      try {
        const latest = await demoRequest<Product[]>("/products");
        if (serverItems.some((item) => { const current = latest.find((product) => product.id === item.id); return !current || current.stock < item.quantity || current.price !== item.price; })) {
          confirming.current = false;
          setIsReview(false);
          setError("Sản phẩm, giá hoặc số lượng đã thay đổi. Vui lòng kiểm tra lại giỏ hàng.");
          return;
        }
      } catch {
        confirming.current = false;
        setError("Không kiểm tra được tình trạng sản phẩm. Vui lòng thử lại.");
        return;
      }
    }
    const orderCode = Array.from(
      crypto.getRandomValues(new Uint8Array(4)),
      (byte) => byte.toString(16).padStart(2, "0"),
    )
      .join("")
      .toUpperCase();
    const order: Order = {
      id: "EN-" + orderCode,
      createdAt: new Date().toISOString(),
      items: items.map(({ id, name, price, quantity, image, shop, shopId }) => ({
        shopId,
        id,
        name,
        price,
        quantity,
        image,
        shop,
      })),
      total: subtotal + shipping - discount,
      subtotal,
      shipping,
      discount,
      payment,
      policyVersion: receipt.version,policySnapshot:policies,voucherCode:quote?.code,
    };
    if(quote && discount){
      const key=JSON.stringify([readDemoSession(),quote,shipping,payment,receipt.version]);
      if(pendingOrder.current?.key===key)order.id=pendingOrder.current.id;
      pendingOrder.current={key,id:order.id};
      setPlacing(true);
      try{
        writeLocal(redemptionKey(order.id),order);
        await demoRequest("/preferences/vouchers/redeem",{method:"POST",body:JSON.stringify({code:quote.code,lines,discount,orderId:order.id})});
      }catch(e){
        confirming.current=false;setError((e instanceof Error?e.message:"Không kiểm tra được mã.")+" Thử lại hoặc quay lại giỏ để thay đổi mã.");return;
      }finally{setPlacing(false)}
    }
    try {
      setOrders(storeOrder(order));
    } catch {
      confirming.current = false;
      setError(
        "Chưa thể lưu đơn hàng. Thông tin đã nhập vẫn được giữ. Hãy thử lại.",
      );
      return;
    }
    if (sharedCheckout) {
      updateShared({ ...shared, cart: {}, status: "completed" });
    } else {
      setCart({});
    }
    pendingOrder.current=null;
    setRecipient({ name: "", phone: "", city: "", address: "" });
    setQuote(null);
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
                <CircleCheck size={34} aria-hidden="true" />
              </div>
              <h1>Đặt hàng thành công!</h1>
              <p>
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
                        <Check size={15} /> Đã tiếp nhận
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
                        {order.voucherCode && <p>Mã {order.voucherCode} · Giảm {currency.format(order.discount)}</p>}
                        {order.policySnapshot ? <details className="order-policies"><summary>Chính sách áp dụng cho đơn {order.id}</summary>
                          <p>Bản mẫu tại thời điểm đặt đơn. Các đường dẫn hỗ trợ giữ mã đơn này.</p>
                          <PolicyArticles policies={order.policySnapshot} order={order.id}/></details>:<a href="/policies">Xem chính sách hiện tại (đơn cũ chưa lưu bản áp dụng)</a>}
                        <button type="button" className="ck-button ck-secondary" onClick={()=>go("/support?order="+encodeURIComponent(order.id))}>Yêu cầu hỗ trợ</button>
                        {[...new Set(order.items.map((item) => item.shop))].map(
                          (shop) => (
                            <button
                              type="button"
                              key={shop}
                              className="ck-button ck-secondary"
                              onClick={() =>
                                go(
                                  "/messages?shop=" +
                                    encodeURIComponent(order.items.find(item=>item.shop===shop)?.shopId || shop) +
                                    "&order=" +
                                    encodeURIComponent(order.id),
                                )
                              }
                            >
                              <MessageCircle size={18} /> Nhắn tin {shop}
                            </button>
                          ),
                        )}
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
                  {unavailableRows(shared.cart,role==="buyer"||shared.status==="active"?(next)=>updateShared({...shared,cart:next}):undefined)}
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
                    missingIds(shared.cart).length>0 || sharedItems.some((item) => item.quantity > item.stock)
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
        {back(
          sharedCheckout ? "Về giỏ hàng chia sẻ" : "Về giỏ hàng",
          cartRoute,
        )}
        <h1>Thanh toán</h1>
        <p className="ck-intro">
          Kiểm tra thông tin nhận hàng và tổng chi phí trước khi đặt đơn thử.
        </p>
        <Steps step={isReview ? 2 : 1} />
        {loaded && !items.length ? (
          <Empty
            icon={<ShoppingBag size={32} />}
            title="Giỏ hàng đang trống"
            description="Thêm sản phẩm để tiếp tục thanh toán."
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
                {currentError}
                <a href="/policies" target="_blank" rel="noopener noreferrer">Đọc điều kiện mua và chính sách trước khi đặt (mở thẻ mới)</a>
                {quote && <p>Mã {quote.code} · Giảm {currency.format(discount)}</p>}
                {policyGate && <DemoPolicyGate key={gatePolicies.map(p=>p.ref).join(",")} policies={gatePolicies} onCancel={() => setPolicyGate(false)} onAccept={() => { setPolicyGate(false); void confirmOrder(); }} />}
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
                      setIsReview(true);
                      setError("");
                    }}
                  >
                    <section className="ck-panel ck-section">
                      <h2>
                        <MapPin size={23} /> Thông tin nhận hàng
                      </h2>
                      <div className="ck-fields">
                        <label>
                          Họ và tên{" "}
                          <input
                            autoComplete="name"
                            required
                            value={recipient.name}
                            onChange={(event) =>
                              setRecipient({
                                ...recipient,
                                name: event.target.value,
                              })
                            }
                          />
                        </label>
                        <label>
                          Số điện thoại{" "}
                          <input
                            autoComplete="tel"
                            type="tel"
                            required
                            value={recipient.phone}
                            onChange={(event) =>
                              setRecipient({
                                ...recipient,
                                phone: event.target.value,
                              })
                            }
                          />
                        </label>
                        <label>
                          Địa chỉ{" "}
                          <input
                            autoComplete="street-address"
                            required
                            value={recipient.address}
                            onChange={(event) =>
                              setRecipient({
                                ...recipient,
                                address: event.target.value,
                              })
                            }
                          />
                        </label>
                        <label>
                          Tỉnh hoặc thành phố{" "}
                          <input
                            autoComplete="address-level1"
                            required
                            value={recipient.city}
                            onChange={(event) =>
                              setRecipient({
                                ...recipient,
                                city: event.target.value,
                              })
                            }
                          />
                        </label>
                      </div>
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
                      <label>
                        <input
                          type="radio"
                          name="payment"
                          value="online"
                          checked={payment === "online"}
                          onChange={() => setPayment("online")}
                        />
                        <span>
                          Thanh toán trực tuyến thử{" "}
                          <small>Mô phỏng xử lý giao dịch</small>
                        </span>
                        <CreditCard size={20} aria-hidden="true" />
                      </label>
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
                  </form>
                )}
              </div>
              <Totals {...{ subtotal, discount, shipping }}>
                {isReview ? (
                  <button
                    type="button"
                    className="ck-button ck-block"
                    disabled={stockIssue || policyGate || placing}
                    onClick={confirmOrder}
                  >
                    Xác nhận đặt đơn thử <ArrowRight size={18} />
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
      {unavailableRows(cart,setCart)}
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
              <a href="/wallet">Xem ví và điều kiện áp dụng</a>
              <form onSubmit={applyVoucher} className="ck-invite-form">
                <label>
                  Nhập mã ưu đãi{" "}
                  <input
                    value={voucher}
                    disabled={checking} onChange={(event) => {setQuote(null);setVoucherMessage("");setVoucher(event.target.value)}}
                    placeholder="ENAB10"
                    required
                  />
                </label>
                <button type="submit" className="ck-button ck-secondary" disabled={checking || !voucher.trim()}>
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
                disabled={stockIssue||checking}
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
