"use client";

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
import { updateDemoSession } from "@/lib/storage/demoStore";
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
type Address = {
  id: string;
  name: string;
  phone: string;
  city: string;
  address: string;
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
      ["Sản phẩm đã xem", account("viewed"), Package],
      ["Voucher của tôi", account("vouchers"), BookOpen],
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
  returns: "Trả hàng và hoàn tiền",
  order: "Chi tiết đơn hàng",
  tracking: "Theo dõi vận chuyển",
  return: "Chi tiết yêu cầu trả hàng",
  request: "Tạo yêu cầu trả hàng",
  reviews: "Đánh giá của tôi",
  review: "Đánh giá sản phẩm",
  viewed: "Sản phẩm đã xem",
  following: "Gian hàng theo dõi",
  vouchers: "Voucher của tôi",
  signin: "Đăng nhập",
  register: "Đăng ký",
  recover: "Khôi phục tài khoản",
};

const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" });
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
  const view = profile ? "profile" : (params.get("view") ?? "");
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("Minh Anh");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [session, setSession] = useState("");
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [orders, setOrders] = useState<BuyerOrder[]>([]);
  const [requests, setRequests] = useState<ReturnRequest[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [viewed, setViewed] = useState<string[]>([]);
  const [vouchers, setVouchers] = useState<string[]>([]);
  const [preferences, setPreferences] = useState({
    orders: true,
    offers: false,
  });
  const [payment, setPayment] = useState("online");
  useEffect(() => {
    setName(read("name", "Minh Anh"));
    setSession(read("buyer-session", ""));
    setAddresses(read("addresses", []));
    setOrders(read("orders", []));
    setRequests(read("returns", []));
    setReviews(read("reviews", []));
    setFollowing(read("following", []));
    setViewed(read("viewed", []));
    setVouchers(read("vouchers", []));
    setPreferences(read("buyer-notify", { orders: true, offers: false }));
    setPayment(read("buyer-payment", "online"));
    setLoaded(true);
  }, []);

  const order = orders.find(({ id }) => id === params.get("id"));
  const request = requests.find(({ orderId }) => orderId === order?.id);
  const item = order?.items.find(({ id }) => id === params.get("product"));
  const orderHref = (section: string, id: string) => account(section, { id });
  const empty = (message: string, label: string, href: string) => (
    <div className="ck-panel buyer-empty">
      <p>{message}</p>
      <a className="ck-button ck-secondary" href={href}>
        {label} <ArrowRight size={17} />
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
      {label}
    </button>
  );
  const link = (label: string, url: string) => (
    <a className="ck-button ck-secondary" href={url}>
      {label}
    </a>
  );
  const auth = ["signin", "register", "recover"].includes(view);
  let body: ReactNode;
  if (!loaded) body = <p role="status">Đang tải…</p>;
  else if (auth) {
    body = (
      <form
        className="ck-panel buyer-form"
        onSubmit={submit((data) => {
          if (view === "recover") {
            setNotice(
              "Đã ghi nhận địa chỉ email cho bước khôi phục mô phỏng. Hệ thống chưa gửi email.",
            );
            return;
          }
          try {
            updateDemoSession(
              value(data, "email"),
              view === "register" ? value(data, "name") : undefined,
            );
            go("/account");
          } catch {
            setError("Không thể đổi tài khoản trên thiết bị này.");
          }
        })}
      >
        <p className="ck-muted">
          Tài khoản dùng thử trên thiết bị này. Không cần nhập mật khẩu.
        </p>
        {view === "register" && (
          <label>
            Tên hiển thị
            <input
              name="name"
              autoComplete="name"
              maxLength={64}
              pattern=".*\S.*"
              required
            />
          </label>
        )}
        <label>
          Email dùng thử
          <input name="email" type="email" autoComplete="email" required />
        </label>
        {action(
          view === "recover"
            ? "Thử khôi phục"
            : view === "register"
              ? "Tạo tài khoản dùng thử"
              : "Đăng nhập dùng thử",
        )}
        <div className="ck-inline">
          {view !== "signin" && link("Đăng nhập", account("signin"))}
          {view !== "register" && link("Đăng ký", account("register"))}
          {view !== "recover" && link("Quên mật khẩu", account("recover"))}
        </div>
      </form>
    );
  } else if (view === "profile") {
    body = (
      <form
        className="ck-panel buyer-form"
        onSubmit={submit((data) =>
          persist("name", value(data, "name"), setName),
        )}
      >
        <label>
          Tên hiển thị
          <input
            name="name"
            defaultValue={name}
            autoComplete="name"
            required
            maxLength={64}
            pattern=".*\S.*"
          />
        </label>
        {session && <p className="ck-muted">Email dùng thử · {session}</p>}
        {action("Lưu thay đổi")}
      </form>
    );
  } else if (view === "addresses") {
    const editing = addresses.find(({ id }) => id === params.get("id"));
    body = (
      <div className="ck-stack">
        {addresses.map((entry) => (
          <article key={entry.id} className="ck-panel ck-section buyer-row">
            <div>
              <h2>{entry.name}</h2>
              <p>
                {entry.address}, {entry.city}
              </p>
              <p>{entry.phone}</p>
            </div>
            <div className="ck-inline">
              {link("Sửa", account("addresses", { id: entry.id }))}
              <button
                type="button"
                className="ck-button ck-secondary"
                onClick={() =>
                  persist(
                    "addresses",
                    addresses.filter((address) => address.id !== entry.id),
                    setAddresses,
                  )
                }
              >
                Xóa địa chỉ của {entry.name}
              </button>
            </div>
          </article>
        ))}
        <form
          className="ck-panel buyer-form"
          onSubmit={submit((data) => {
            const entry = {
              id: editing?.id ?? crypto.randomUUID(),
              name: value(data, "name"),
              phone: value(data, "phone"),
              city: value(data, "city"),
              address: value(data, "address"),
            };
            if (
              persist(
                "addresses",
                [...addresses.filter(({ id }) => id !== entry.id), entry],
                setAddresses,
              ) &&
              editing
            )
              go(account("addresses"));
          })}
        >
          <h2>
            {editing ? "Sửa địa chỉ nhận hàng" : "Thêm địa chỉ nhận hàng"}
          </h2>
          <label>
            Người nhận
            <input
              name="name"
              required
              defaultValue={editing?.name}
              pattern=".*\S.*"
              autoComplete="name"
            />
          </label>
          <label>
            Số điện thoại
            <input
              name="phone"
              required
              defaultValue={editing?.phone}
              type="tel"
              autoComplete="tel"
              pattern="[+0-9 ]{8,18}"
            />
          </label>
          <label>
            Địa chỉ
            <input
              name="address"
              required
              defaultValue={editing?.address}
              pattern=".*\S.*"
              autoComplete="street-address"
            />
          </label>
          <label>
            Tỉnh / thành phố
            <input
              name="city"
              required
              defaultValue={editing?.city}
              pattern=".*\S.*"
              autoComplete="address-level1"
            />
          </label>
          {action("Lưu địa chỉ")}
        </form>
      </div>
    );
  } else if (view === "payment") {
    body = (
      <form
        className="ck-panel buyer-form"
        onSubmit={submit((data) =>
          persist("buyer-payment", value(data, "payment"), setPayment),
        )}
      >
        <label>
          Phương thức ưu tiên
          <select name="payment" defaultValue={payment}>
            <option value="online">Thanh toán trực tuyến thử</option>
            <option value="cod">Thanh toán khi nhận hàng thử</option>
          </select>
        </label>
        <p className="ck-muted">
          Dùng làm lựa chọn ban đầu ở bước thanh toán mô phỏng.
        </p>
        {action("Lưu phương thức")}
      </form>
    );
  } else if (view === "privacy") {
    body = (
      <div className="ck-panel buyer-form">
        <p>Dữ liệu dùng thử được lưu trong trình duyệt này.</p>
        <a className="ck-text-action" href="/policy?id=privacy">
          Chính sách quyền riêng tư
        </a>
        {session ? (
          <button
            className="ck-button"
            type="button"
            onClick={() => {
              try {
                updateDemoSession("");
              } catch {
                setError("Không thể xóa dữ liệu dùng thử trên thiết bị này.");
              }
            }}
          >
            Đăng xuất tài khoản dùng thử
          </button>
        ) : (
          link("Đăng nhập dùng thử", account("signin"))
        )}
      </div>
    );
  } else if (view === "preferences") {
    body = (
      <form
        className="ck-panel buyer-form"
        onSubmit={submit((data) =>
          persist(
            "buyer-notify",
            { orders: data.has("orders"), offers: data.has("offers") },
            setPreferences,
          ),
        )}
      >
        <p className="ck-muted">Tùy chọn dùng thử được lưu trên thiết bị.</p>
        <label className="buyer-check">
          <input
            type="checkbox"
            name="orders"
            defaultChecked={preferences.orders}
          />{" "}
          Cập nhật đơn hàng
        </label>
        <label className="buyer-check">
          <input
            type="checkbox"
            name="offers"
            defaultChecked={preferences.offers}
          />{" "}
          Ưu đãi và bộ sưu tập
        </label>
        {action("Lưu tùy chọn")}
      </form>
    );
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
          {order.status === "pending" ? "Đang xử lý" : "Đã tiếp nhận"}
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
                  {product.shop} · Số lượng {product.quantity}
                </small>
                {order.status !== "pending" && (
                  <a
                    className="ck-text-action"
                    href={account("review", {
                      id: order.id,
                      product: product.id,
                    })}
                  >
                    Đánh giá {product.name}
                  </a>
                )}
              </div>
              <strong>{money(product.price * product.quantity)}</strong>
            </li>
          ))}
        </ul>
        <dl className="ck-review-details">
          <div>
            <dt>Tạm tính</dt>
            <dd>{money(order.subtotal)}</dd>
          </div>
          <div>
            <dt>Phí giao hàng</dt>
            <dd>{money(order.shipping)}</dd>
          </div>
          <div>
            <dt>Giảm giá</dt>
            <dd>{money(order.discount)}</dd>
          </div>
          <div>
            <dt>Tổng thanh toán</dt>
            <dd>
              <strong>{money(order.total)}</strong>
            </dd>
          </div>
          {order.invoice && (
            <div>
              <dt>Thông tin hóa đơn</dt>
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
        <p className="ck-muted">Tiến trình giao nhận mô phỏng.</p>
        <ol className="buyer-tracking">
          <li aria-current="step">
            <strong>
              {order.status === "pending"
                ? "Đang xử lý thanh toán"
                : "Đã tiếp nhận đơn"}
            </strong>{" "}
            · {displayDate(order.createdAt)}
          </li>
          <li>Chuẩn bị hàng</li>
          <li>Đang giao</li>
          <li>Đã giao</li>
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
            Lý do trả hàng
            <select name="reason" required defaultValue="">
              <option value="" disabled>
                Chọn lý do
              </option>
              <option>Giao sai sản phẩm</option>
              <option>Sản phẩm bị hỏng</option>
              <option>Thiếu sản phẩm</option>
              <option>Lý do khác</option>
            </select>
          </label>
          <label>
            Mô tả tình trạng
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
          <strong>Đã ghi nhận bản thử</strong> · {displayDate(request.date)}
        </p>
        <p>Lý do · {request.reason}</p>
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
            Điểm đánh giá
            <select name="rating" defaultValue={previous?.rating ?? 5}>
              {[5, 4, 3, 2, 1].map((rating) => (
                <option key={rating} value={rating}>
                  {rating} sao
                </option>
              ))}
            </select>
          </label>
          <label>
            Nhận xét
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
                "Sản phẩm đã mua"}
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
                    : "Mã không còn khả dụng."}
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
      <div className="buyer-grid">
        {links.map(([group, entries]) => (
          <section className="ck-panel buyer-group" key={group}>
            <h2>{group}</h2>
            {entries.map(([label, href, Icon]) => (
              <a key={href} className="buyer-list-row" href={href}>
                <Icon size={20} aria-hidden="true" />
                <span>
                  {label}
                  {href === "/saved" && favorites.length > 0
                    ? " (" + favorites.length + ")"
                    : ""}
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </a>
            ))}
            {group === "Cài đặt" && (
              <button
                type="button"
                className="buyer-list-row"
                onClick={openAccess}
              >
                <UserRound size={20} aria-hidden="true" />
                <span>Cài đặt trợ năng</span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            )}
          </section>
        ))}
      </div>
    );
  }
  return (
    <section className="checkout ck-container buyer-account">
      <a className="ck-back" href={view ? "/account" : "/"}>
        <ArrowLeft size={17} aria-hidden="true" />
        {view ? "Tài khoản" : "Trang chủ"}
      </a>
      <header className="ck-heading">
        <div>
          <h1>{titles[view] ?? "Tài khoản của tôi"}</h1>
          {!view && loaded && <p className="ck-intro">Xin chào, {name}</p>}
        </div>
        {!view && !session && link("Đăng nhập dùng thử", account("signin"))}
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
