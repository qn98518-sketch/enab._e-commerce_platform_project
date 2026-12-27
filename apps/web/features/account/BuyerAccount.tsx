"use client";

import { useTranslation } from "@/features/language/LanguageProvider";
import {
  findVoucher,
  isVoucherExpired,
  expiredVoucherReason,
} from "@/features/checkout/vouchers";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  ChevronRight,
  CreditCard,
  Heart,
  MapPin,
  MessageCircle,
  Package,
  ShieldCheck,
  Store,
  UserRound,
} from "lucide-react";
import { money, read, save, type Product } from "@/features/catalog/model";
import { currentAccount, signOut, accountUpdated } from "@/lib/auth/session";
import {Following} from "@/features/workspace/BuyerLibrary";
import WorkspacePage from "@/features/workspace/WorkspacePage";
import AuthForm from "./AuthForm";
import BuyerPurchases, { BuyerOverview } from "./BuyerPurchases";
import { remote } from "@/features/catalog/model";
import AccountEntry from "./AccountEntry";
import BuyerAccountMenu from "./BuyerAccountMenu";
import AccountSettings from "./AccountSettings";
import type { BuyerOrder } from "@/features/checkout/Checkout";
import "./buyer-account.css";

const account = (view: string, fields: Record<string, string> = {}) =>
  "/account?" + new URLSearchParams({ view, ...fields });

type Review = {
  orderId: string;
  productId: string;
  rating: number;
  text: string;
  name: string;
};
type ReturnRequest = {
  orderId: string;
  reason: string;
  detail: string;
  date: string;
};
const links = [
  [
    "Đơn hàng",
    [
      ["Đơn hàng của tôi", "/orders", Package],
      ["Trả hàng và hoàn tiền", account("returns"), Package],
      ["Đánh giá của tôi", account("reviews"), BookOpen],
      ["Giỏ hàng chia sẻ", "/shared", Package],
    ],
  ],
  [
    "Đã lưu",
    [
      ["Sản phẩm yêu thích", "/saved", Heart],
      ["Gian hàng theo dõi", account("following"), Store],
      ["Sản phẩm đã xem", "/history", Package],
      ["Voucher của tôi", "/wallet", BookOpen],
    ],
  ],
  [
    "Cài đặt",
    [
      ["Thông tin cá nhân", "/profile", UserRound],
      ["Sổ địa chỉ", account("addresses"), MapPin],
      ["Phương thức thanh toán", account("payment"), CreditCard],
      ["Bảo mật và quyền riêng tư", account("privacy"), ShieldCheck],
      ["Cài đặt thông báo", account("preferences"), Bell],
      ["Tùy chọn trợ năng", account("accessibility"), UserRound],
    ],
  ],
  [
    "Hỗ trợ",
    [
      ["Hộp thư", "/messages", MessageCircle],
      ["Thông báo", "/messages?tab=notifications", Bell],
      ["Yêu cầu hỗ trợ của tôi", "/help?view=tickets", MessageCircle],
      ["Kênh người bán", "/seller", Store],
    ],
  ],
] as const;

const titles: Record<string, string> = {
  profile: "Thông tin cá nhân",
  addresses: "Sổ địa chỉ",
  payment: "Phương thức thanh toán",
  privacy: "Bảo mật và quyền riêng tư",
  preferences: "Cài đặt thông báo",
  accessibility: "Tùy chọn trợ năng",
  returns: "Trả hàng và hoàn tiền",
  order: "Chi tiết đơn hàng",
  tracking: "Theo dõi vận chuyển",
  return: "Chi tiết yêu cầu trả hàng",
  request: "Chi tiết hồ sơ hậu mãi",
  reviews: "Đánh giá của tôi",
  review: "Đánh giá sản phẩm",
  viewed: "Sản phẩm đã xem",
  following: "Gian hàng theo dõi",
  vouchers: "Voucher của tôi",
  signin: "Đăng nhập",
  register: "Đăng ký",
  recover: "Khôi phục tài khoản",
};

const date = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeZone: "Asia/Ho_Chi_Minh",
});
const displayDate = (value: string) => date.format(new Date(value));

export default function BuyerAccount({
  params,
  products,
  go,
  favorites,
  openAccess,
  profile,
}: {
  params: URLSearchParams;
  products: Product[];
  go: (url: string) => void;
  favorites: string[];
  openAccess: () => void;
  profile?: boolean;
}) {
  const ui = useTranslation();
  const view = profile ? "profile" : (params.get("view") ?? "");
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [session, setSession] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setError("");
    try {
      await signOut();
      go("/account?view=signin");
    } catch {
      setError("Chưa thể đăng xuất. Vui lòng thử lại.");
    } finally {
      setSigningOut(false);
    }
  }
  const [orders, setOrders] = useState<BuyerOrder[]>([]);
  const [requests, setRequests] = useState<ReturnRequest[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [viewed, setViewed] = useState<string[]>([]);
  const [vouchers, setVouchers] = useState<string[]>([]);
  useEffect(() => {
    setName(currentAccount()?.displayName ?? "");
    setSession(currentAccount()?.email ?? "");
    if (!remote) {
      setOrders(read("orders", []));
      setRequests(read("returns", []));
      setReviews(read("reviews", []));
    }
    setFollowing(read("following", []));
    setViewed(read("viewed", []));
    setVouchers(read("vouchers", []));
    setLoaded(true);
  }, []);

  useEffect(() => {
    const refreshName = () => setName(currentAccount()?.displayName ?? "");
    window.addEventListener(accountUpdated, refreshName);
    return () => window.removeEventListener(accountUpdated, refreshName);
  }, []);

  const order = orders.find(({ id }) => id === params.get("id"));
  const request = requests.find(({ orderId }) => orderId === order?.id);
  const item = order?.items.find(({ id }) => id === params.get("product"));
  const orderHref = (section: string, id: string) => account(section, { id });
  const empty = (message: string, label: string, href: string) => (
    <div className="ck-panel buyer-empty">
      <p>{message}</p>
      <a className="ck-button ck-secondary" href={href}>
        {ui(label)} <ArrowRight size={17} />
      </a>
    </div>
  );
  function persist<T>(key: string, value: T, update?: (value: T) => void) {
    try {
      save(key, value);
      update?.(value);
      setError("");
      setNotice("Đã lưu trên thiết bị này.");
      return true;
    } catch {
      setError("Không thể lưu thay đổi trên thiết bị này.");
      return false;
    }
  }
  function submit(action: (data: FormData) => void) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      action(new FormData(event.currentTarget));
    };
  }
  const value = (data: FormData, key: string) =>
    String(data.get(key) ?? "").trim();
  const action = (label: string) => (
    <button className="ck-button" type="submit">
      {ui(label)}
    </button>
  );
  const link = (label: string, url: string) => (
    <a className="ck-button ck-secondary" href={url}>
      {ui(label)}
    </a>
  );
  const auth = ["signin", "register", "recover", "reset"].includes(view);
  if (auth || (loaded && !session && !view && !profile)) {
    return (
      <AccountEntry view={view}>
        {auth &&
          (loaded ? (
            <AuthForm key={view} view={view} go={go} />
          ) : (
            <p role="status">{ui("Đang tải…")}</p>
          ))}
      </AccountEntry>
    );
  }
  let body: ReactNode;
  if (!loaded) body = <p role="status">{ui("Đang tải…")}</p>;
  else if (!session) {
    body = (
      <a className="ck-button" href="/account?view=signin">
        {ui("Đăng nhập để xem tài khoản")}
      </a>
    );
  } else if(remote && view==="following"){body=<Following/>;
  } else if (remote && ["viewed","vouchers"].includes(view)) {
 body=<WorkspacePage mode={view==="viewed"?"history":"wallet"} products={products}/>;
  } else if (
    [
      "profile",
      "addresses",
      "payment",
      "privacy",
      "preferences",
      "accessibility",
    ].includes(view)
  ) {
    body = <AccountSettings key={view} view={view} go={go} />;
  } else if (
    remote &&
    [
      "order",
      "tracking",
      "request",
      "return",
      "review",
      "returns",
      "reviews",
    ].includes(view)
  ) {
    body = <BuyerPurchases params={params} view={view} embedded />;
  } else if (
    ["order", "tracking", "request", "return", "review"].includes(view) &&
    !order
  ) {
    body = empty(
      "Không tìm thấy đơn hàng trên thiết bị này.",
      "Xem đơn hàng",
      "/orders",
    );
  } else if (view === "order" && order) {
    body = (
      <section className="ck-panel buyer-form">
        <h2>{order.id}</h2>
        <p>
          {displayDate(order.createdAt)} ·{" "}
          {order.status === "pending" ? ui("Đang xử lý") : ui("Đã tiếp nhận")}
        </p>
        <ul className="ck-order-items">
          {order.items.map((product) => (
            <li key={product.id}>
              {product.image && (
                <img src={product.image} alt="" width="54" height="54" />
              )}
              <div>
                <a className="ck-title-link" href={"/product/" + product.id}>
                  {product.name}
                </a>
                <small>
                  {product.shop} {ui("· Số lượng")} {product.quantity}
                </small>
                {order.status !== "pending" && (
                  <a
                    className="ck-text-action"
                    href={account("review", {
                      id: order.id,
                      product: product.id,
                    })}
                  >
                    {ui("Đánh giá")} {product.name}
                  </a>
                )}
              </div>
              <strong>{money(product.price * product.quantity)}</strong>
            </li>
          ))}
        </ul>
        <dl className="ck-review-details">
          <div>
            <dt>{ui("Tạm tính")}</dt>
            <dd>{money(order.subtotal)}</dd>
          </div>
          <div>
            <dt>{ui("Phí giao hàng")}</dt>
            <dd>{money(order.shipping)}</dd>
          </div>
          <div>
            <dt>{ui("Giảm giá")}</dt>
            <dd>{money(order.discount)}</dd>
          </div>
          <div>
            <dt>{ui("Tổng thanh toán")}</dt>
            <dd>
              <strong>{money(order.total)}</strong>
            </dd>
          </div>
          {order.invoice && (
            <div>
              <dt>{ui("Thông tin hóa đơn")}</dt>
              <dd>
                {order.invoice.name} · {order.invoice.email}
              </dd>
            </div>
          )}
        </dl>
        <div className="ck-inline">
          {link("Theo dõi vận chuyển", orderHref("tracking", order.id))}
          {order.status !== "pending" &&
            link(
              request ? "Xem yêu cầu trả hàng" : "Yêu cầu trả hàng",
              orderHref(request ? "return" : "request", order.id),
            )}
        </div>
      </section>
    );
  } else if (view === "tracking" && order) {
    body = (
      <section className="ck-panel buyer-form">
        <h2>{order.id}</h2>
        <p className="ck-muted">{ui("Tiến trình giao nhận mô phỏng.")}</p>
        <ol className="buyer-tracking">
          <li aria-current="step">
            <strong>
              {order.status === "pending"
                ? ui("Đang xử lý thanh toán")
                : ui("Đã tiếp nhận đơn")}
            </strong>{" "}
            · {displayDate(order.createdAt)}
          </li>
          <li>{ui("Chuẩn bị hàng")}</li>
          <li>{ui("Đang giao")}</li>
          <li>{ui("Đã giao")}</li>
        </ol>
        {link("Chi tiết đơn hàng", orderHref("order", order.id))}
      </section>
    );
  } else if (view === "request" && order) {
    body =
      request || order.status === "pending" ? (
        empty(
          request
            ? "Đơn hàng đã có yêu cầu trả hàng."
            : "Đơn hàng đang xử lý thanh toán.",
          "Xem chi tiết đơn",
          orderHref("order", order.id),
        )
      ) : (
        <form
          className="ck-panel buyer-form"
          onSubmit={submit((data) => {
            if (
              persist(
                "returns",
                [
                  {
                    orderId: order.id,
                    reason: value(data, "reason"),
                    detail: value(data, "detail"),
                    date: new Date().toISOString(),
                  },
                  ...read<ReturnRequest[]>("returns", []).filter(
                    (entry) => entry.orderId !== order.id,
                  ),
                ],
                setRequests,
              )
            )
              go(orderHref("return", order.id));
          })}
        >
          <h2>{order.id}</h2>
          <label>
            {ui("Lý do trả hàng")}
            <select name="reason" required defaultValue="">
              <option value="" disabled>
                {ui("Chọn lý do")}
              </option>
              <option>Giao sai sản phẩm</option>
              <option>Sản phẩm bị hỏng</option>
              <option>Thiếu sản phẩm</option>
              <option>Lý do khác</option>
            </select>
          </label>
          <label>
            {ui("Mô tả tình trạng")}
            <textarea name="detail" rows={4} maxLength={500} required />
          </label>
          <p className="ck-muted">Yêu cầu dùng thử được lưu trên thiết bị.</p>
          {action("Gửi yêu cầu thử")}
        </form>
      );
  } else if (view === "return" && order) {
    body = request ? (
      <section className="ck-panel buyer-form">
        <h2>{order.id}</h2>
        <p>
          <strong>{ui("Đã ghi nhận bản thử")}</strong> · {displayDate(request.date)}
        </p>
        <p>{ui("Lý do ·")} {request.reason}</p>
        <p>{request.detail}</p>
        {link("Chi tiết đơn hàng", orderHref("order", order.id))}
      </section>
    ) : (
      empty(
        "Đơn hàng chưa có yêu cầu trả hàng.",
        "Quay lại đơn hàng",
        orderHref("order", order.id),
      )
    );
  } else if (view === "returns") {
    body = requests.length ? (
      <div className="ck-stack">
        {requests.map((entry) => (
          <a
            key={entry.orderId}
            className="ck-panel buyer-list-row"
            href={orderHref("return", entry.orderId)}
          >
            <Package size={20} />
            <span>
              {entry.orderId} · {entry.reason}
            </span>
            <ChevronRight size={18} />
          </a>
        ))}
      </div>
    ) : (
      empty("Bạn chưa gửi yêu cầu trả hàng.", "Xem đơn hàng", "/orders")
    );
  } else if (view === "review" && order) {
    const previous = reviews.find(
      (entry) => entry.orderId === order.id && entry.productId === item?.id,
    );
    body =
      item && order.status !== "pending" ? (
        <form
          className="ck-panel buyer-form"
          onSubmit={submit((data) => {
            const current = read<Review[]>("reviews", []);
            if (
              persist(
                "reviews",
                [
                  {
                    orderId: order.id,
                    productId: item.id,
                    rating: Number(value(data, "rating")),
                    text: value(data, "text"),
                    name,
                  },
                  ...current.filter(
                    (entry) =>
                      entry.orderId !== order.id || entry.productId !== item.id,
                  ),
                ],
                setReviews,
              )
            )
              go(account("reviews"));
          })}
        >
          <h2>{item.name}</h2>
          <label>
            {ui("Điểm đánh giá")}
            <select name="rating" defaultValue={previous?.rating ?? 5}>
              {[5, 4, 3, 2, 1].map((rating) => (
                <option key={rating} value={rating}>
                  {rating} sao
                </option>
              ))}
            </select>
          </label>
          <label>
            {ui("Nhận xét")}
            <textarea
              name="text"
              rows={4}
              maxLength={500}
              defaultValue={previous?.text}
              required
            />
          </label>
          {action("Lưu đánh giá thử")}
        </form>
      ) : (
        empty(
          "Sản phẩm chưa có đánh giá cho đơn này.",
          "Quay lại đơn hàng",
          orderHref("order", order.id),
        )
      );
  } else if (view === "reviews") {
    body = reviews.length ? (
      <div className="ck-stack">
        {reviews.map((entry) => (
          <article
            key={entry.orderId + entry.productId}
            className="ck-panel buyer-form"
          >
            <h2>
              {products.find(({ id }) => id === entry.productId)?.name ??
                ui("Sản phẩm đã mua")}
            </h2>
            <p>
              {entry.rating}/5 sao · {entry.orderId}
            </p>
            <p>{entry.text}</p>
            {link(
              "Sửa đánh giá",
              account("review", {
                id: entry.orderId,
                product: entry.productId,
              }),
            )}
          </article>
        ))}
      </div>
    ) : (
      empty("Bạn chưa đánh giá sản phẩm nào.", "Xem đơn hàng", "/orders")
    );
  } else if (view === "following") {
    body = following.length ? (
      <div className="ck-stack">
        {following.map((shop) => (
          <a
            key={shop}
            className="ck-panel buyer-list-row"
            href={"/store?" + new URLSearchParams({ shop })}
          >
            <Store size={20} />
            <span>{products.find((p) => p.shopId === shop)?.shop ?? shop}</span>
            <ChevronRight size={18} />
          </a>
        ))}
      </div>
    ) : (
      empty("Bạn chưa theo dõi gian hàng nào.", "Khám phá gian hàng", "/stores")
    );
  } else if (view === "viewed") {
    const items = viewed.flatMap((id) =>
      products.filter((product) => product.id === id),
    );
    body = items.length ? (
      <div className="ck-stack">
        {items.map((product) => (
          <a
            key={product.id}
            className="ck-panel buyer-list-row"
            href={"/product/" + product.id}
          >
            <img src={product.image} alt="" width="48" height="48" />
            <span>
              {product.name} · {money(product.price)}
            </span>
            <ChevronRight size={18} />
          </a>
        ))}
      </div>
    ) : (
      empty("Bạn chưa xem sản phẩm nào.", "Khám phá sản phẩm", "/products")
    );
  } else if (view === "vouchers") {
    body = vouchers.length ? (
      <div className="ck-stack">
        {vouchers.map((code) => {
          const offer = findVoucher(code);
          const expired = offer && isVoucherExpired(offer);
          return (
            <article className="ck-panel buyer-form" key={code}>
              <h2>{code}</h2>
              <p>
                {expired
                  ? expiredVoucherReason
                  : offer
                    ? `Hết ngày ${offer.expiresOn} (giờ Việt Nam)`
                    : ui("Mã không còn khả dụng.")}
              </p>
              {link("Xem điều kiện ưu đãi", "/offers")}
              {offer && !expired && link("Mở giỏ hàng", "/cart")}
            </article>
          );
        })}
      </div>
    ) : (
      empty("Bạn chưa lưu voucher nào.", "Xem ưu đãi", "/offers")
    );
  } else {
    body = (
      <>
        {remote && <BuyerOverview />}
        <div className="buyer-grid">
          {links.map(([group, entries]) => (
            <section className="ck-panel buyer-group" key={group}>
              <h2>{group}</h2>
              {entries.map(([label, href, Icon]) => (
                <a key={href} className="buyer-list-row" href={href}>
                  <Icon size={20} aria-hidden="true" />
                  <span>
                    {ui(label)}
                    {href === "/saved" && favorites.length > 0
                      ? " (" + favorites.length + ")"
                      : ""}
                  </span>
                  <ChevronRight size={16} aria-hidden="true" />
                </a>
              ))}
              {group === "Cài đặt" && <BuyerAccountMenu placement="settings" />}
              {group === "Cài đặt" && (
                <button
                  type="button"
                  className="buyer-list-row"
                  onClick={openAccess}
                >
                  <UserRound size={20} aria-hidden="true" />
                  <span>{ui("Cài đặt trợ năng")}</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              )}
            </section>
          ))}
        </div>
      </>
    );
  }
  return (
    <section className="checkout ck-container buyer-account">
      <a className="ck-back" href={view ? "/account" : "/"}>
        <ArrowLeft size={17} aria-hidden="true" />
        {view ? ui("Tài khoản") : ui("Trang chủ")}
      </a>
      <header className="ck-heading">
        <div>
          <h1>
            {ui((view === "reset" ? "Đặt lại mật khẩu" : titles[view]) ?? "Tài khoản của tôi")}
          </h1>
          {!view && loaded && session && name.trim() && (
            <p className="ck-intro">{ui("Xin chào,")} {name}</p>
          )}
        </div>
        {!view && loaded && session && (
          <button
            className="ck-button ck-secondary"
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            aria-busy={signingOut}
          >
            {signingOut ? ui("Đang đăng xuất…") : ui("Đăng xuất")}
          </button>
        )}
      </header>
      <p className="ck-feedback" role="status">
        {notice}
      </p>
      {error && (
        <p className="ck-alert ck-error" role="alert">
          {error}
        </p>
      )}
      <div className="buyer-body">{body}</div>
    </section>
  );
}
