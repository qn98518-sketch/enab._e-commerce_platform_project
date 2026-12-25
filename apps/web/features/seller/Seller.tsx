"use client";

import {
  Accessibility,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Clock3,
  FileText,
  Handshake,
  ImagePlus,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  Mail,
  MessageCircle,
  Package,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  UserPlus,
  Users,
  UserRound,
  Truck,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import type { Product } from "@/features/catalog/model";
import { initial } from "@/features/catalog/model";
import { demoSeller } from "./sellerAccount";
import "./seller.css";
import SellerWorkspace, {
  sellerWorkspaces,
  SellerDelivery,
  SellerHelpRequest,
  type SellerWorkspaceId,
} from "./SellerWorkspace";

type Section =
  "overview" | "products" | "orders" | "helper" | SellerWorkspaceId;
type Draft = {
  id: string;
  name: string;
  category: string;
  description: string;
  image: string;
  alt: string;
  price: string;
  stock: string;
  step: number;
  updated: number;
  sku?: string;
  capacity?: string;
  origin?: string;
};
type Grant = {
  email: string;
  status: "pending" | "active" | "revoked" | "expired" | "completed";
  canEdit: boolean;
  draftId: string;
  expires: number;
  inviteExpires: number;
  events: { message: string; time: number }[];
};
type Status = "Chờ xác nhận" | "Đang chuẩn bị" | "Hoàn tất";
type Order = {
  id: string;
  customer: string;
  product: string;
  price: number;
  date: string;
  status: Status;
};
type CheckoutOrder = {
  id: string;
  createdAt: string;
  items: {
    shop: string;
    shopId?: string;
    name: string;
    quantity: number;
    price: number;
  }[];
};

const DRAFT_KEY = "enab:seller:draft";
const GRANT_KEY = "enab:seller:grant";
const ORDERS_KEY = "enab:seller:orders";
const PRODUCTS_KEY = "enab:seller:products";
const DETAILS_KEY = "enab:seller:product-details";
type ProductDetails = Record<
  string,
  Pick<Draft, "sku" | "capacity" | "origin">
>;
const DAY = 24 * 60 * 60 * 1000;
const categories = [
  "Công nghệ",
  "Thời trang",
  "Gia dụng",
  "Làm đẹp",
  "Thực phẩm",
  "Văn phòng phẩm",
  "Quà tặng",
  "Thủ công",
];
const steps = ["Thông tin cơ bản", "Hình ảnh", "Giá & tồn kho", "Xem trước"];
const orderStatuses: Status[] = ["Chờ xác nhận", "Đang chuẩn bị", "Hoàn tất"];
const initialOrders: Order[] = [
  {
    id: "EN-1042",
    customer: "Nguyễn Minh Anh",
    product: "Túi cói đan thủ công",
    price: 285000,
    date: "15/12/2026",
    status: "Chờ xác nhận",
  },
  {
    id: "EN-1041",
    customer: "Trần Gia Hân",
    product: "Giỏ lục bình tự nhiên",
    price: 180000,
    date: "14/12/2026",
    status: "Chờ xác nhận",
  },
  {
    id: "EN-1039",
    customer: "Lê Hoàng Nam",
    product: "Bộ lót ly thủ công",
    price: 120000,
    date: "13/12/2026",
    status: "Đang chuẩn bị",
  },
  {
    id: "EN-1036",
    customer: "Đỗ Phương Linh",
    product: "Khay gỗ dáng tròn",
    price: 265000,
    date: "12/12/2026",
    status: "Hoàn tất",
  },
];

const nav = [
  { id: "overview", label: "Tổng quan", icon: LayoutDashboard },
  { id: "products", label: "Sản phẩm", icon: Package },
  { id: "orders", label: "Đơn hàng", icon: ClipboardList },
  ...sellerWorkspaces,
  { id: "helper", label: "Trợ năng & hỗ trợ", icon: Handshake },
] as const;

const navGroups = [
  { label: "Vận hành", items: ["overview", "products", "orders"] },
  { label: "Quản lý gian hàng", items: ["shop", "finance", "service"] },
  { label: "Hồ sơ & hỗ trợ", items: ["onboarding", "claims", "helper"] },
] as const;

const money = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});
const dateTime = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
});
const dateOnly = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short" });

import { readLocal as read, tryWrite as save } from "@/lib/storage/demoStore";
function belongsToShop(
  item: { shopId?: string; shop: string },
  shopId: string,
) {
  return item.shopId
    ? item.shopId === shopId
    : shopId === demoSeller.shopId && item.shop === demoSeller.shopName;
}

function sellerOrders(shopId: string) {
  const existing = read(ORDERS_KEY, initialOrders);
  const savedIds = new Set(existing.map((order) => order.id));
  const recent = read<CheckoutOrder[]>("enab.orders", []).flatMap((order) => {
    const items = order.items.filter((item) => belongsToShop(item, shopId));
    if (!items.length || savedIds.has(order.id)) return [];
    return [
      {
        id: order.id,
        customer: "Khách Marketplace",
        product: items
          .map((item) => `${item.name} × ${item.quantity}`)
          .join(", "),
        price: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
        date: dateOnly.format(new Date(order.createdAt)),
        status: "Chờ xác nhận" as const,
      },
    ];
  });
  return [...recent, ...existing];
}

function newDraft(): Draft {
  return {
    id: crypto.randomUUID(),
    name: "",
    category: "",
    description: "",
    image: "",
    alt: "",
    price: "",
    stock: "",
    step: 0,
    updated: Date.now(),
  };
}

function liveGrant(grant: Grant | null): Grant | null {
  if (!grant) return null;
  if (
    (grant.status === "pending" && grant.inviteExpires <= Date.now()) ||
    ((grant.status === "pending" || grant.status === "active") &&
      grant.expires <= Date.now())
  ) {
    return { ...grant, status: "expired" };
  }
  return grant;
}

function statusIcon(status: Status) {
  return status === "Hoàn tất" ? (
    <CheckCircle2 size={14} />
  ) : (
    <Clock3 size={14} />
  );
}

function OrderTable({
  orders,
  onOrder,
  compact,
}: {
  orders: Order[];
  onOrder: (order: Order) => void;
  compact?: boolean;
}) {
  return (
    <div
      className="seller-table-wrap"
      role="region"
      aria-label="Bảng đơn hàng"
      tabIndex={0}
    >
      <table className="seller-table">
        <thead>
          <tr>
            <th scope="col">Mã đơn hàng</th>
            <th scope="col">Khách hàng</th>
            {!compact && <th scope="col">Ngày đặt</th>}
            <th scope="col">Tổng tiền</th>
            <th scope="col">Trạng thái</th>
            {!compact && (
              <th scope="col">
                <span className="seller-sr">Chi tiết</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <th scope="row">
                <button
                  type="button"
                  className="seller-text-button"
                  onClick={() => onOrder(order)}
                >
                  #{order.id}
                </button>
              </th>
              <td>{order.customer}</td>
              {!compact && <td>{order.date}</td>}
              <td className="seller-numeric">{money.format(order.price)}</td>
              <td>
                <span className="seller-status" data-status={order.status}>
                  {statusIcon(order.status)}
                  {order.status}
                </span>
              </td>
              {!compact && (
                <td>
                  <button
                    type="button"
                    className="seller-icon-button"
                    aria-label={`Xem đơn ${order.id}`}
                    onClick={() => onOrder(order)}
                  >
                    <ChevronRight size={18} />
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!orders.length && (
        <p className="seller-empty">Chưa có đơn hàng ở trạng thái này.</p>
      )}
    </div>
  );
}

export default function Seller({
  start,
  publish,
  go,
  shopId,
  shopName,
  focusOnMount,
  openAccess,
}: {
  start?: string | null;
  publish: (product: Product) => Promise<void>;
  go: (path: string) => void;
  shopId: string;
  shopName: string;
  focusOnMount?: boolean;
  openAccess?: () => void;
}) {
  const [section, setSection] = useState<Section>(
    nav.find((item) => item.id === start)?.id || "overview",
  );
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState(false);
  const [orders, setOrders] = useState(initialOrders);
  const [products, setProducts] = useState<Product[]>(() =>
    initial.filter((product) => belongsToShop(product, shopId)),
  );
  const [productDetails, setProductDetails] = useState<ProductDetails>({});
  const [orderFilter, setOrderFilter] = useState<Status | "all">("all");
  const [selectedOrder, setSelectedOrder] = useState("");
  const [grant, setGrant] = useState<Grant | null>(null);
  const [helperMode, setHelperMode] = useState(false);
  const [helperStep, setHelperStep] = useState(0);
  const [simple, setSimple] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [draftStatus, setDraftStatus] = useState("");
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState("");
  const [reading, setReading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const listingHeading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(Boolean(focusOnMount));
  const publishing = useRef(false);

  useEffect(() => {
    const load = () => {
      setDraft(read<Draft | null>(DRAFT_KEY, null));
      setGrant(liveGrant(read<Grant | null>(GRANT_KEY, null)));
      setOrders(sellerOrders(shopId));
      setProducts(
        read(PRODUCTS_KEY, initial).filter((product) =>
          belongsToShop(product, shopId),
        ),
      );
      setProductDetails(read(DETAILS_KEY, {}));
      setSimple(read("enab:seller:simple", false));
    };
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, [shopId]);
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (editing ? listingHeading : heading).current?.focus();
  }, [section, editing, selectedOrder, draft?.step, helperStep]);
  useEffect(() => {
    if (!grant || !["pending", "active"].includes(grant.status)) return;
    const expiration =
      grant.status === "pending"
        ? Math.min(grant.inviteExpires, grant.expires)
        : grant.expires;
    const timer = window.setTimeout(
      () => setGrant(liveGrant(read<Grant | null>(GRANT_KEY, null))),
      Math.min(expiration - Date.now(), 2147483647),
    );
    return () => window.clearTimeout(timer);
  }, [grant]);

  const pendingCount = orders.filter(
    (order) => order.status === "Chờ xác nhận",
  ).length;
  const preparingCount = orders.filter(
    (order) => order.status === "Đang chuẩn bị",
  ).length;
  const completedOrders = orders.filter((order) => order.status === "Hoàn tất");
  const completedValue = completedOrders.reduce(
    (sum, order) => sum + order.price,
    0,
  );
  const recentOrders = orders.slice(0, 7).reverse();
  const recentMax = Math.max(1, ...recentOrders.map((order) => order.price));
  const activeOrder = orders.find((order) => order.id === selectedOrder);
  const helperAccess =
    grant?.status === "active" && grant.draftId === draft?.id;
  const readonly = helperMode && (!helperAccess || !grant?.canEdit);
  const currentStep = helperMode ? helperStep : (draft?.step ?? 0);
  const sectionName = nav.find((item) => item.id === section)?.label;
  const filteredOrders =
    orderFilter === "all"
      ? orders
      : orders.filter((order) => order.status === orderFilter);

  function open(next: Section, order = "") {
    moveFocus.current = next !== section || editing || order !== selectedOrder;
    if (navOpen && !moveFocus.current) {
      heading.current?.focus();
    }
    setNavOpen(false);
    setError("");
    setInvalid("");
    setNotice("");
    setEditing(false);
    setSelectedOrder(order);
    setSection(next);
  }

  function openDraft() {
    moveFocus.current = true;
    setNavOpen(false);
    setError("");
    setInvalid("");
    setNotice("");
    setDraftStatus("");
    if (!draft) {
      const first = newDraft();
      if (!save(DRAFT_KEY, first))
        setDraftStatus("Không thể lưu bản nháp trên thiết bị này.");
      setDraft(first);
    }
    setSection("products");
    setEditing(true);
  }

  function updateDraft(patch: Partial<Draft>, announce = true) {
    if (!draft) return false;
    if (helperMode) {
      const current = liveGrant(read<Grant | null>(GRANT_KEY, null));
      if (
        current?.status !== "active" ||
        !current.canEdit ||
        current.draftId !== draft.id
      ) {
        setGrant(current);
        setError("Quyền chỉnh sửa bản nháp không còn hiệu lực.");
        return false;
      }
    }
    const latest = read<Draft | null>(DRAFT_KEY, null);
    const next = {
      ...(latest?.id === draft.id ? latest : draft),
      ...patch,
      updated: Date.now(),
    };
    setDraft(next);
    const saved = save(DRAFT_KEY, next);
    if (announce || !saved)
      setDraftStatus(
        saved
          ? "Đã lưu bản nháp trên thiết bị này"
          : "Không thể lưu bản nháp. Hãy thử lại.",
      );
    if (
      saved &&
      helperMode &&
      !grant?.events.some(
        (event) => event.message === "Người hỗ trợ đã chỉnh sửa bản nháp.",
      )
    ) {
      grantEvent("Người hỗ trợ đã chỉnh sửa bản nháp.");
    }
    return true;
  }

  function setStep(step: number) {
    moveFocus.current = true;
    if (helperMode) setHelperStep(step);
    else updateDraft({ step });
  }

  function change(field: keyof Draft, value: string) {
    if (invalid === field) {
      setInvalid("");
      setError("");
    }
    updateDraft({ [field]: value });
  }

  function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    event.currentTarget.value = "";
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 2 * 1024 * 1024
    ) {
      setInvalid("image");
      setError("Chọn ảnh JPG, PNG hoặc WebP có dung lượng tối đa 2 MB.");
      return;
    }
    setReading(true);
    const url = URL.createObjectURL(file);
    const image = new Image();
    const finish = () => {
      URL.revokeObjectURL(url);
      setReading(false);
    };
    image.onload = () => {
      const scale = Math.min(
        1,
        1200 / Math.max(image.naturalWidth, image.naturalHeight),
      );
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        finish();
        setError("Không thể chuẩn bị ảnh. Hãy thử chọn lại tệp.");
        return;
      }
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      setError("");
      setInvalid("");
      updateDraft({ image: canvas.toDataURL("image/jpeg", 0.82) });
      finish();
    };
    image.onerror = () => {
      finish();
      setError("Không thể đọc ảnh. Hãy thử chọn lại tệp.");
    };
    image.src = url;
  }

  function validateStep(step: number) {
    if (!draft) return false;
    let field = "";
    let message = "";
    if (step === 0 && !draft.name.trim())
      [field, message] = ["name", "Nhập tên sản phẩm."];
    else if (step === 0 && !draft.category)
      [field, message] = ["category", "Chọn danh mục của sản phẩm."];
    else if (step === 0 && !draft.description.trim())
      [field, message] = ["description", "Nhập mô tả sản phẩm."];
    else if (step === 1 && !draft.image)
      [field, message] = ["image", "Thêm ảnh chính của sản phẩm."];
    else if (step === 1 && !draft.alt.trim())
      [field, message] = ["alt", "Mô tả ngắn nội dung ảnh sản phẩm."];
    else if (
      step === 2 &&
      (!Number.isSafeInteger(Number(draft.price)) || Number(draft.price) < 1000)
    )
      [field, message] = ["price", "Nhập giá bán nguyên từ 1.000 đồng."];
    else if (
      step === 2 &&
      (!draft.stock.trim() ||
        !Number.isSafeInteger(Number(draft.stock)) ||
        Number(draft.stock) < 0)
    )
      [field, message] = ["stock", "Nhập số lượng tồn kho từ 0 trở lên."];
    setInvalid(field);
    setError(message);
    if (field) {
      if (step !== currentStep) setStep(step);
      else document.getElementById(`seller-field-${field}`)?.focus();
    }
    return !field;
  }

  async function submitListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || reading || (helperMode && !helperAccess)) return;
    if (currentStep < 3) {
      if (readonly || validateStep(currentStep)) setStep(currentStep + 1);
      return;
    }
    if (helperMode || publishing.current || ![0, 1, 2].every(validateStep))
      return;
    publishing.current = true;
    setSubmitting(true);
    const product: Product = {
      id: draft.id,
      name: draft.name.trim(),
      category: draft.category,
      description: draft.description.trim(),
      image: draft.image,
      alt: draft.alt,
      price: Number(draft.price),
      stock: Number(draft.stock),
      shop: shopName,
      shopId,
      rating: 0,
      sold: 0,
      publishedAt: new Date().toISOString(),
      made: false,
    };
    try {
      await publish(product);
      const next = [
        product,
        ...read(PRODUCTS_KEY, initial).filter(
          (item) => item.id !== product.id && belongsToShop(item, shopId),
        ),
      ];
      save(PRODUCTS_KEY, next);
      setProducts(next);
      const details = {
        ...read<ProductDetails>(DETAILS_KEY, {}),
        [product.id]: {
          sku: draft.sku,
          capacity: draft.capacity,
          origin: draft.origin,
        },
      };
      if (save(DETAILS_KEY, details)) setProductDetails(details);
      save(DRAFT_KEY, null);
      setDraft(null);
      if (
        grant?.draftId === draft.id &&
        ["pending", "active"].includes(grant.status)
      )
        grantEvent("Chủ gian hàng đã đăng sản phẩm.", "completed");
      open("products");
      setNotice("Đã đăng sản phẩm lên Marketplace.");
    } catch {
      setError("Chưa thể đăng sản phẩm. Bản nháp vẫn còn, hãy thử lại.");
    } finally {
      publishing.current = false;
      setSubmitting(false);
    }
  }

  function grantEvent(message: string, status?: Grant["status"]) {
    const current = liveGrant(read<Grant | null>(GRANT_KEY, grant));
    if (!current) return false;
    const next = {
      ...current,
      status: status ?? current.status,
      events: [...current.events, { message, time: Date.now() }],
    };
    if (!save(GRANT_KEY, next)) {
      setError("Không thể cập nhật quyền hỗ trợ. Hãy thử lại.");
      return false;
    }
    setGrant(next);
    return true;
  }

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email")).trim();
    const target = read<Draft | null>(DRAFT_KEY, null) ?? draft ?? newDraft();
    if (!save(DRAFT_KEY, target)) {
      setError("Không thể lưu bản nháp để cấp quyền hỗ trợ.");
      return;
    }
    const now = Date.now();
    const next: Grant = {
      email,
      status: "pending",
      canEdit: fields.get("edit") === "on",
      draftId: target.id,
      expires: now + Number(fields.get("duration")) * DAY,
      inviteExpires: now + DAY,
      events: [{ message: "Chủ gian hàng đã tạo lời mời.", time: now }],
    };
    if (!save(GRANT_KEY, next)) {
      setError("Không thể tạo lời mời. Hãy thử lại.");
      return;
    }
    setDraft(target);
    setGrant(next);
    setNotice("Đã tạo lời mời mô phỏng.");
    setError("");
  }

  function accept() {
    const current = liveGrant(read<Grant | null>(GRANT_KEY, null));
    if (current?.status !== "pending") {
      setGrant(current);
      setError("Lời mời không còn hiệu lực.");
      return;
    }
    if (grantEvent("Người hỗ trợ đã chấp nhận lời mời.", "active"))
      setNotice("Người hỗ trợ đã chấp nhận lời mời.");
  }

  function actionOrder(order: Order) {
    const status =
      order.status === "Chờ xác nhận" ? "Đang chuẩn bị" : "Hoàn tất";
    const next: Order[] = sellerOrders(shopId).map((item) =>
      item.id === order.id ? { ...item, status } : item,
    );
    if (!save(ORDERS_KEY, next)) {
      setError("Không thể lưu thay đổi đơn hàng. Hãy thử lại.");
      return;
    }
    setOrders(next);
    setNotice(
      status === "Hoàn tất" ? "Đã hoàn tất đơn hàng." : "Đã xác nhận đơn hàng.",
    );
  }

  function toggleSimple() {
    setSimple(!simple);
    save("enab:seller:simple", !simple);
  }

  const fieldProps = (name: string) => ({
    id: `seller-field-${name}`,
    "aria-invalid": invalid === name || undefined,
    "aria-describedby": invalid === name ? "seller-error" : undefined,
  });

  return (
    <div
      className="seller"
      data-helper-preview={helperMode}
      data-simple={simple || undefined}
    >
      <a className="seller-skip" href="#seller-main">
        Bỏ qua điều hướng Seller Hub
      </a>
      <div className="seller-shell">
        <aside className="seller-sidebar" data-nav-open={navOpen || undefined}>
          <div className="seller-brand">
            <img src="/logo.svg" width={94} height={31} alt="enab." />
            <strong>
              Seller
              <br />
              Hub
            </strong>
            <button
              type="button"
              className="seller-button seller-secondary seller-menu-toggle"
              aria-controls="seller-side-content"
              aria-expanded={navOpen}
              onClick={() => setNavOpen(!navOpen)}
            >
              <Menu size={18} aria-hidden="true" /> Menu
            </button>
          </div>
          <div id="seller-side-content" className="seller-side-content">
            <div className="seller-shop">
              <span className="seller-shop-mark">
                <Store size={21} aria-hidden="true" />
              </span>
              <div>
                <strong>{shopName}</strong>
                <span>Gian hàng đang hoạt động</span>
              </div>
            </div>
            <nav className="seller-nav" aria-label="Điều hướng Seller Hub">
              {navGroups.map((group) => (
                <div className="seller-nav-group" key={group.label}>
                  <p className="seller-nav-label">{group.label}</p>
                  {nav
                    .filter((item) => group.items.some((id) => id === item.id))
                    .map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        disabled={helperMode && item.id !== "helper"}
                        aria-current={section === item.id ? "page" : undefined}
                        onClick={() => open(item.id)}
                      >
                        <item.icon size={19} aria-hidden="true" />
                        <span>{item.label}</span>
                        {item.id === "orders" && pendingCount > 0 && (
                          <span
                            className="seller-nav-count"
                            aria-label={`${pendingCount} đơn chờ xác nhận`}
                          >
                            {pendingCount}
                          </span>
                        )}
                      </button>
                    ))}
                </div>
              ))}
              <button
                type="button"
                disabled={helperMode}
                onClick={() => go("/business?view=inbox")}
              >
                <FileText size={19} aria-hidden="true" />
                <span>Yêu cầu báo giá</span>
              </button>
            </nav>
            <div className="seller-sidebar-foot">
              <button
                type="button"
                disabled={helperMode}
                onClick={() => go("/")}
              >
                <ShoppingBag size={18} aria-hidden="true" /> Về Marketplace
                <ArrowUpRight
                  className="seller-nav-arrow"
                  size={15}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        </aside>

        <header className="seller-topbar">
          <nav className="seller-breadcrumb" aria-label="Đường dẫn Seller Hub">
            <button
              type="button"
              disabled={helperMode}
              onClick={() => open("overview")}
            >
              Seller Hub
            </button>
            <ChevronRight size={14} aria-hidden="true" />
            <span aria-current="page">{sectionName}</span>
          </nav>
          <div className="seller-top-actions">
            {openAccess && (
              <button
                type="button"
                className="seller-icon-button"
                onClick={openAccess}
                aria-label="Trợ năng"
              >
                <Accessibility size={20} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="seller-icon-button"
              onClick={() => go("/messages")}
              disabled={helperMode}
              aria-label="Tin nhắn"
            >
              <MessageCircle size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="seller-icon-button seller-user-button"
              onClick={() => go("/account")}
              disabled={helperMode}
              aria-label="Tài khoản"
            >
              <UserRound size={19} aria-hidden="true" />
            </button>
          </div>
        </header>
        <main id="seller-main" className="seller-main" tabIndex={-1}>
          {helperMode && (
            <div className="seller-banner seller-helper-banner">
              <Users size={20} />
              <p>Đang xem với vai trò người hỗ trợ</p>
              <button
                className="seller-button seller-secondary"
                type="button"
                onClick={() => {
                  setHelperMode(false);
                  open("helper");
                }}
              >
                Về vai trò chủ gian hàng
              </button>
            </div>
          )}
          <div className="seller-flash" role="status">
            {notice && (
              <>
                <CheckCircle2 size={18} />
                {notice}
              </>
            )}
          </div>

          {sellerWorkspaces.some((item) => item.id === section) && (
            <SellerWorkspace
              key={section}
              section={section as SellerWorkspaceId}
              heading={heading}
              {...{ products, orders, go, shopId, shopName }}
            />
          )}

          {section === "overview" && (
            <>
              <div className="seller-heading">
                <div>
                  <h1 ref={heading} tabIndex={-1}>
                    Tổng quan gian hàng
                  </h1>
                  <p>Theo dõi hoạt động và quản lý công việc của gian hàng.</p>
                </div>
                <button
                  className="seller-button seller-primary"
                  type="button"
                  onClick={openDraft}
                >
                  <Plus size={20} /> Đăng sản phẩm
                </button>
              </div>
              {!simple && (
                <section
                  className="seller-welcome"
                  aria-label="Chào mừng đến Seller Hub"
                >
                  <h2>Xin chào, {shopName}!</h2>
                  <p>
                    Bạn có {pendingCount} đơn chờ xác nhận và {preparingCount}{" "}
                    đơn đang chuẩn bị.
                  </p>
                  <div className="seller-buttons">
                    <button
                      className="seller-button seller-welcome-primary"
                      type="button"
                      onClick={() => {
                        setOrderFilter("all");
                        open("orders");
                      }}
                    >
                      <ShoppingBag size={18} aria-hidden="true" /> Xử lý đơn
                      hàng
                    </button>
                    <a
                      className="seller-button seller-welcome-secondary"
                      href={"/store?shopId=" + encodeURIComponent(shopId)}
                    >
                      Xem gian hàng{" "}
                      <ArrowUpRight size={17} aria-hidden="true" />
                    </a>
                  </div>
                </section>
              )}
              <div className="seller-metrics">
                {!simple && (
                  <article>
                    <span className="seller-metric-icon">
                      <ArrowDownToLine size={21} aria-hidden="true" />
                    </span>
                    <span className="seller-metric-label">
                      Giá trị đơn hoàn tất
                    </span>
                    <strong>{money.format(completedValue)}</strong>
                    <span className="seller-meta">Tổng từ đơn đã hoàn tất</span>
                  </article>
                )}
                <article>
                  <span className="seller-metric-icon">
                    <ClipboardList size={21} />
                  </span>
                  <span className="seller-metric-label">Đơn cần xác nhận</span>
                  <strong>{pendingCount}</strong>
                  <button
                    className="seller-text-button"
                    type="button"
                    onClick={() => {
                      setOrderFilter("Chờ xác nhận");
                      open("orders");
                    }}
                  >
                    Xem đơn hàng <ArrowRight size={15} />
                  </button>
                </article>
                <article>
                  <span className="seller-metric-icon seller-metric-blue">
                    <Package size={21} />
                  </span>
                  <span className="seller-metric-label">Sản phẩm đã đăng</span>
                  <strong>{products.length}</strong>
                  <button
                    className="seller-text-button"
                    type="button"
                    onClick={() => open("products")}
                  >
                    Quản lý sản phẩm <ArrowRight size={15} />
                  </button>
                </article>
                {!simple && (
                  <article>
                    <span className="seller-metric-icon">
                      <CheckCircle2 size={21} aria-hidden="true" />
                    </span>
                    <span className="seller-metric-label">Đơn đã hoàn tất</span>
                    <strong>{completedOrders.length}</strong>
                    <button
                      className="seller-text-button"
                      type="button"
                      onClick={() => {
                        setOrderFilter("Hoàn tất");
                        open("orders");
                      }}
                    >
                      Xem đơn hoàn tất{" "}
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </article>
                )}
              </div>
              <div
                className="seller-dashboard-grid"
                data-single={simple || undefined}
              >
                {!simple && (
                  <section
                    className="seller-panel seller-activity"
                    aria-labelledby="seller-activity-title"
                  >
                    <div className="seller-panel-heading">
                      <div>
                        <h2 id="seller-activity-title">
                          Giá trị đơn hàng gần đây
                        </h2>
                        <p>Tối đa 7 đơn, bao gồm tất cả trạng thái.</p>
                      </div>
                    </div>
                    {recentOrders.length > 0 ? (
                      <ul className="seller-chart">
                        {recentOrders.map((order) => (
                          <li key={order.id}>
                            <span
                              className="seller-chart-track"
                              aria-hidden="true"
                            >
                              <span
                                style={{
                                  blockSize: `${(order.price / recentMax) * 100}%`,
                                }}
                              />
                            </span>
                            <button
                              className="seller-text-button"
                              type="button"
                              onClick={() => open("orders", order.id)}
                            >
                              <span>#{order.id}</span>
                              <span className="seller-chart-value">
                                {money.format(order.price)}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="seller-empty">Chưa có đơn hàng.</p>
                    )}
                  </section>
                )}
                <section
                  className="seller-panel seller-tasks"
                  aria-labelledby="seller-tasks-title"
                >
                  <div className="seller-panel-heading">
                    <div>
                      <h2 id="seller-tasks-title">Việc cần làm</h2>
                      <p>Tiếp tục công việc đang xử lý trong gian hàng.</p>
                    </div>
                    <button
                      type="button"
                      className="seller-switch"
                      role="switch"
                      aria-checked={simple}
                      onClick={toggleSimple}
                    >
                      <span aria-hidden="true" />
                      Chế độ đơn giản
                    </button>
                  </div>
                  <div className="seller-task-row">
                    <span className="seller-task-icon seller-metric-gold">
                      <Clock3 size={20} />
                    </span>
                    <div>
                      <strong>
                        {pendingCount
                          ? "Xác nhận đơn hàng mới"
                          : "Đã xử lý đơn hàng mới"}
                      </strong>
                      <p>
                        {pendingCount
                          ? `${pendingCount} đơn hàng đang chờ bạn xác nhận.`
                          : "Hiện không có đơn hàng chờ xác nhận."}
                      </p>
                    </div>
                    <button
                      className="seller-button seller-secondary"
                      type="button"
                      onClick={() => {
                        setOrderFilter("Chờ xác nhận");
                        open("orders");
                      }}
                    >
                      Mở đơn hàng <ArrowRight size={17} />
                    </button>
                  </div>
                  {!simple && (
                    <div className="seller-task-row">
                      <span className="seller-task-icon">
                        <Truck size={20} aria-hidden="true" />
                      </span>
                      <div>
                        <strong>Chuẩn bị hàng</strong>
                        <p>{preparingCount} đơn đang được chuẩn bị.</p>
                      </div>
                      <button
                        className="seller-button seller-secondary"
                        type="button"
                        onClick={() => {
                          setOrderFilter("Đang chuẩn bị");
                          open("orders");
                        }}
                      >
                        Xem đơn <ArrowRight size={17} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  {draft && (
                    <div className="seller-task-row">
                      <span className="seller-task-icon">
                        <FileText size={20} />
                      </span>
                      <div>
                        <strong>Tiếp tục bản nháp</strong>
                        <p>
                          {draft.name || "Sản phẩm chưa có tên"} ·{" "}
                          {steps[draft.step]}
                        </p>
                      </div>
                      <button
                        className="seller-button seller-secondary"
                        type="button"
                        onClick={openDraft}
                      >
                        Mở bản nháp <ArrowRight size={17} />
                      </button>
                    </div>
                  )}
                </section>
              </div>
              {!simple && (
                <div className="seller-dashboard-grid">
                  <section
                    className="seller-panel seller-order-panel"
                    aria-labelledby="seller-recent-title"
                  >
                    <div className="seller-panel-heading">
                      <div>
                        <h2 id="seller-recent-title">Đơn hàng gần đây</h2>
                      </div>
                      <button
                        className="seller-text-button"
                        type="button"
                        onClick={() => {
                          setOrderFilter("all");
                          open("orders");
                        }}
                      >
                        Xem tất cả <ArrowRight size={16} />
                      </button>
                    </div>
                    <OrderTable
                      compact
                      orders={orders.slice(0, 3)}
                      onOrder={(order) => open("orders", order.id)}
                    />
                  </section>
                  <section className="seller-panel seller-business-card">
                    <span className="seller-task-icon" aria-hidden="true">
                      <FileText size={22} />
                    </span>
                    <h2>Mở rộng cơ hội Business B2B</h2>
                    <p>Xem yêu cầu báo giá từ khách hàng doanh nghiệp.</p>
                    <button
                      className="seller-button seller-secondary"
                      type="button"
                      onClick={() => go("/business?view=inbox")}
                    >
                      Yêu cầu báo giá{" "}
                      <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  </section>
                </div>
              )}
              <section className="seller-support-band">
                <span className="seller-task-icon">
                  <Handshake size={22} />
                </span>
                <div>
                  <h2>Cần người hỗ trợ?</h2>
                  <p>
                    Mời một người bạn tin tưởng xem hoặc chuẩn bị bản nháp cùng
                    bạn.
                  </p>
                </div>
                <button
                  className="seller-button seller-secondary"
                  type="button"
                  onClick={() => open("helper")}
                >
                  Quản lý hỗ trợ <ArrowRight size={17} />
                </button>
              </section>
            </>
          )}

          {section === "products" && !editing && (
            <>
              <div className="seller-heading">
                <div>
                  <h1 ref={heading} tabIndex={-1}>
                    Sản phẩm
                  </h1>
                  <p>Quản lý bản nháp và các sản phẩm đã đăng.</p>
                </div>
                <button
                  className="seller-button seller-primary"
                  type="button"
                  onClick={openDraft}
                >
                  <Plus size={20} />
                  {draft ? "Tiếp tục bản nháp" : "Đăng sản phẩm"}
                </button>
              </div>
              {draft && (
                <section className="seller-panel seller-tasks">
                  <div className="seller-panel-heading">
                    <h2>Bản nháp</h2>
                  </div>
                  <div className="seller-task-row">
                    <span className="seller-task-icon">
                      <FileText size={21} />
                    </span>
                    <div>
                      <strong>{draft.name || "Sản phẩm chưa có tên"}</strong>
                      <p>
                        Bước {draft.step + 1}/4 · Lưu lần cuối{" "}
                        {dateTime.format(draft.updated)}
                      </p>
                    </div>
                    <button
                      className="seller-button seller-secondary"
                      type="button"
                      onClick={openDraft}
                    >
                      Mở bản nháp <ArrowRight size={17} />
                    </button>
                  </div>
                </section>
              )}
              <section className="seller-panel">
                <div className="seller-panel-heading">
                  <h2>
                    Đã đăng{" "}
                    <span className="seller-count">{products.length}</span>
                  </h2>
                </div>
                {products.length ? (
                  products.map((product) => (
                    <div className="seller-task-row" key={product.id}>
                      <img
                        className="seller-product-thumb"
                        src={product.image}
                        alt=""
                      />
                      <div>
                        <strong>{product.name}</strong>
                        <p>
                          {product.category} · Còn {product.stock}
                          {productDetails[product.id]?.sku &&
                            ` · SKU ${productDetails[product.id].sku}`}
                        </p>
                        {productDetails[product.id]?.capacity && (
                          <p>
                            Công suất {productDetails[product.id].capacity} sản
                            phẩm/tuần
                          </p>
                        )}
                        {productDetails[product.id]?.origin && (
                          <p>Nguồn gốc {productDetails[product.id].origin}</p>
                        )}
                      </div>
                      <strong className="seller-numeric">
                        {money.format(product.price)}
                      </strong>
                    </div>
                  ))
                ) : (
                  <div className="seller-empty seller-empty-large">
                    <Package size={28} />
                    <strong>Chưa có sản phẩm đã đăng</strong>
                    <p>Sản phẩm sẽ xuất hiện tại đây sau khi bạn đăng.</p>
                  </div>
                )}
              </section>
            </>
          )}

          {section === "products" && editing && draft && (
            <>
              <div className="seller-heading">
                <div>
                  <button
                    className="seller-text-button"
                    type="button"
                    onClick={() => open(helperMode ? "helper" : "products")}
                  >
                    <ArrowLeft size={17} />{" "}
                    {helperMode ? "Trợ năng & hỗ trợ" : "Danh sách sản phẩm"}
                  </button>
                  <h1 ref={heading} tabIndex={-1}>
                    Đăng sản phẩm
                  </h1>
                  <p>
                    Hoàn thành từng bước. Bản nháp được lưu khi bạn chỉnh sửa.
                  </p>
                </div>
              </div>
              <ol className="seller-steps" aria-label="Các bước đăng sản phẩm">
                {steps.map((step, index) => (
                  <li
                    key={step}
                    aria-current={currentStep === index ? "step" : undefined}
                  >
                    <span aria-hidden="true">
                      {index < currentStep ? <Check size={17} /> : index + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
              {helperMode && !helperAccess ? (
                <div className="seller-panel seller-empty" role="alert">
                  <LockKeyhole size={24} />
                  <p>Quyền xem bản nháp không còn hiệu lực.</p>
                </div>
              ) : (
                <form
                  className="seller-panel seller-listing"
                  onSubmit={submitListing}
                  noValidate
                >
                  <div className="seller-panel-heading">
                    <div>
                      <h2 ref={listingHeading} tabIndex={-1}>
                        {steps[currentStep]}
                      </h2>
                      <p>
                        Bước {currentStep + 1} trong {steps.length}
                        {readonly ? " · Chỉ xem" : ""}
                      </p>
                    </div>
                  </div>
                  <fieldset
                    disabled={readonly || submitting}
                    className="seller-fields"
                  >
                    {currentStep === 0 && (
                      <>
                        <label htmlFor="seller-field-name">
                          Tên sản phẩm <span aria-hidden="true">*</span>
                        </label>
                        <input
                          {...fieldProps("name")}
                          required
                          maxLength={120}
                          value={draft.name}
                          onChange={(event) =>
                            change("name", event.target.value)
                          }
                          placeholder="Ví dụ: Giỏ lục bình đan thủ công"
                        />
                        <label htmlFor="seller-field-category">
                          Danh mục <span aria-hidden="true">*</span>
                        </label>
                        <select
                          {...fieldProps("category")}
                          required
                          value={draft.category}
                          onChange={(event) =>
                            change("category", event.target.value)
                          }
                        >
                          <option value="">Chọn danh mục</option>
                          {categories.map((category) => (
                            <option key={category}>{category}</option>
                          ))}
                        </select>
                        <label htmlFor="seller-field-description">
                          Mô tả sản phẩm <span aria-hidden="true">*</span>
                        </label>
                        <textarea
                          {...fieldProps("description")}
                          required
                          rows={5}
                          maxLength={2000}
                          value={draft.description}
                          onChange={(event) =>
                            change("description", event.target.value)
                          }
                          placeholder="Chất liệu, kích thước và cách sử dụng"
                        />
                        <label htmlFor="seller-field-origin">
                          Nguồn gốc & chứng từ tham chiếu
                        </label>
                        <input
                          {...fieldProps("origin")}
                          value={draft.origin ?? ""}
                          maxLength={180}
                          onChange={(event) =>
                            change("origin", event.target.value)
                          }
                        />
                      </>
                    )}
                    {currentStep === 1 && (
                      <>
                        <label htmlFor="seller-field-image">
                          Ảnh chính <span aria-hidden="true">*</span>
                        </label>
                        <div className="seller-upload">
                          {draft.image ? (
                            <img
                              src={draft.image}
                              alt={draft.alt || "Xem trước ảnh sản phẩm"}
                            />
                          ) : (
                            <ImagePlus size={35} aria-hidden="true" />
                          )}
                          <div>
                            <input
                              {...fieldProps("image")}
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={upload}
                            />
                            <p>JPG, PNG hoặc WebP, tối đa 2 MB.</p>
                          </div>
                          {draft.image && (
                            <button
                              type="button"
                              className="seller-icon-button"
                              onClick={() => updateDraft({ image: "" })}
                              aria-label="Xóa ảnh"
                            >
                              <X size={21} />
                            </button>
                          )}
                        </div>
                        <label htmlFor="seller-field-alt">
                          Mô tả ảnh <span aria-hidden="true">*</span>
                        </label>
                        <input
                          {...fieldProps("alt")}
                          required
                          maxLength={180}
                          value={draft.alt}
                          onChange={(event) =>
                            change("alt", event.target.value)
                          }
                          placeholder="Ví dụ: Giỏ lục bình màu nâu nhạt có hai quai"
                        />
                      </>
                    )}
                    {currentStep === 2 && (
                      <>
                        <label htmlFor="seller-field-price">
                          Giá bán (₫) <span aria-hidden="true">*</span>
                        </label>
                        <input
                          {...fieldProps("price")}
                          required
                          type="number"
                          inputMode="numeric"
                          min={1000}
                          step={1}
                          value={draft.price}
                          onChange={(event) =>
                            change("price", event.target.value)
                          }
                          placeholder="180000"
                        />
                        <label htmlFor="seller-field-stock">
                          Số lượng tồn kho <span aria-hidden="true">*</span>
                        </label>
                        <input
                          {...fieldProps("stock")}
                          required
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={1}
                          value={draft.stock}
                          onChange={(event) =>
                            change("stock", event.target.value)
                          }
                          placeholder="10"
                        />
                        <label htmlFor="seller-field-sku">
                          Mã sản phẩm (SKU)
                        </label>
                        <input
                          {...fieldProps("sku")}
                          maxLength={40}
                          value={draft.sku ?? ""}
                          onChange={(event) =>
                            change("sku", event.target.value)
                          }
                        />
                        <label htmlFor="seller-field-capacity">
                          Công suất cung ứng (sản phẩm/tuần)
                        </label>
                        <input
                          {...fieldProps("capacity")}
                          type="number"
                          min={0}
                          step={1}
                          value={draft.capacity ?? ""}
                          onChange={(event) =>
                            change("capacity", event.target.value)
                          }
                        />
                      </>
                    )}
                    {currentStep === 3 && (
                      <div className="seller-preview">
                        {draft.image && (
                          <img src={draft.image} alt={draft.alt} />
                        )}
                        <div>
                          <span className="seller-meta">{draft.category}</span>
                          <h3>{draft.name}</h3>
                          <strong className="seller-preview-price">
                            {money.format(Number(draft.price))}
                          </strong>
                          <p>{draft.description}</p>
                          <p>Còn {draft.stock} sản phẩm</p>
                          {draft.sku && <p>Mã sản phẩm {draft.sku}</p>}
                          {draft.capacity && (
                            <p>Công suất {draft.capacity} sản phẩm/tuần</p>
                          )}
                          {draft.origin && <p>Nguồn gốc {draft.origin}</p>}
                        </div>
                      </div>
                    )}
                  </fieldset>
                  {error && (
                    <p
                      id="seller-error"
                      className="seller-form-error"
                      role="alert"
                    >
                      {error}
                    </p>
                  )}
                  <div className="seller-listing-footer">
                    <div className="seller-save" role="status">
                      {draftStatus && (
                        <>
                          {draftStatus.startsWith("Đã lưu") && (
                            <CheckCircle2 size={16} />
                          )}{" "}
                          {draftStatus}
                        </>
                      )}
                    </div>
                    <div className="seller-buttons">
                      {currentStep > 0 && (
                        <button
                          className="seller-button seller-secondary"
                          type="button"
                          disabled={reading || submitting}
                          onClick={() => setStep(currentStep - 1)}
                        >
                          <ArrowLeft size={17} /> Quay lại
                        </button>
                      )}
                      <button
                        className="seller-button seller-secondary"
                        type="button"
                        disabled={readonly || reading || submitting}
                        onClick={() => updateDraft({})}
                      >
                        Lưu bản nháp
                      </button>
                      {!(currentStep === 3 && helperMode) && (
                        <button
                          className="seller-button seller-primary"
                          type="submit"
                          disabled={reading || submitting}
                        >
                          {submitting
                            ? "Đang đăng…"
                            : currentStep === 3
                              ? "Đăng sản phẩm"
                              : "Tiếp tục"}
                          <ArrowRight size={17} />
                        </button>
                      )}
                    </div>
                  </div>
                </form>
              )}
            </>
          )}

          {section === "orders" && (
            <>
              <div className="seller-heading">
                <div>
                  {activeOrder && (
                    <button
                      className="seller-text-button"
                      type="button"
                      onClick={() => open("orders")}
                    >
                      <ArrowLeft size={17} /> Danh sách đơn hàng
                    </button>
                  )}
                  <h1 ref={heading} tabIndex={-1}>
                    {activeOrder ? `Đơn hàng #${activeOrder.id}` : "Đơn hàng"}
                  </h1>
                  <p>
                    {activeOrder
                      ? `Ngày đặt ${activeOrder.date}`
                      : "Theo dõi và xử lý đơn hàng của gian hàng."}
                  </p>
                </div>
              </div>
              {activeOrder ? (
                <>
                  <section className="seller-panel seller-order-detail">
                    <div className="seller-panel-heading">
                      <h2>Thông tin đơn hàng</h2>
                      <span
                        className="seller-status"
                        data-status={activeOrder.status}
                      >
                        {statusIcon(activeOrder.status)}
                        {activeOrder.status}
                      </span>
                    </div>
                    <dl>
                      <div>
                        <dt>Khách hàng</dt>
                        <dd>{activeOrder.customer}</dd>
                      </div>
                      <div>
                        <dt>Sản phẩm</dt>
                        <dd>{activeOrder.product}</dd>
                      </div>
                      <div>
                        <dt>Tổng tiền</dt>
                        <dd className="seller-numeric">
                          {money.format(activeOrder.price)}
                        </dd>
                      </div>
                    </dl>
                    {error && (
                      <p className="seller-form-error" role="alert">
                        {error}
                      </p>
                    )}
                    <div className="seller-buttons seller-order-actions">
                      <button
                        type="button"
                        className="seller-button seller-secondary"
                        onClick={() => go("/messages")}
                      >
                        <MessageCircle size={18} /> Mở tin nhắn
                      </button>
                      {activeOrder.status !== "Hoàn tất" && (
                        <button
                          type="button"
                          className="seller-button seller-primary"
                          onClick={() => actionOrder(activeOrder)}
                        >
                          <Check size={18} />
                          {activeOrder.status === "Chờ xác nhận"
                            ? "Xác nhận đơn"
                            : "Đánh dấu hoàn tất"}
                        </button>
                      )}
                    </div>
                  </section>
                  <SellerDelivery
                    key={activeOrder.id}
                    id={activeOrder.id}
                    status={activeOrder.status}
                  />
                </>
              ) : (
                <section className="seller-panel seller-order-panel">
                  <div
                    className="seller-order-filters"
                    aria-label="Lọc đơn theo trạng thái"
                  >
                    <button
                      type="button"
                      aria-pressed={orderFilter === "all"}
                      onClick={() => setOrderFilter("all")}
                    >
                      Tất cả
                    </button>
                    {orderStatuses.map((status) => (
                      <button
                        type="button"
                        key={status}
                        aria-pressed={orderFilter === status}
                        onClick={() => setOrderFilter(status)}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                  <OrderTable
                    orders={filteredOrders}
                    onOrder={(order) => open("orders", order.id)}
                  />
                </section>
              )}
            </>
          )}

          {section === "helper" && (
            <>
              <div className="seller-heading">
                <div>
                  <h1 ref={heading} tabIndex={-1}>
                    Trợ năng & hỗ trợ
                  </h1>
                  <p>Cấp quyền chuẩn bị bản nháp cho người bạn tin tưởng.</p>
                </div>
              </div>
              <div className="seller-banner">
                <ShieldCheck size={24} />
                <p>
                  Quyền hỗ trợ chỉ áp dụng cho một bản nháp sản phẩm. Chủ gian
                  hàng giữ quyền đăng sản phẩm và có thể thu hồi quyền bất cứ
                  lúc nào.
                </p>
              </div>
              {error && (
                <p className="seller-form-error" role="alert">
                  {error}
                </p>
              )}
              {!helperMode &&
                (!grant ||
                  ["revoked", "expired", "completed"].includes(
                    grant.status,
                  )) && (
                  <form
                    className="seller-panel seller-listing"
                    onSubmit={invite}
                  >
                    <div className="seller-panel-heading">
                      <div>
                        <h2>Mời người hỗ trợ</h2>
                        <p>
                          Thử tạo lời mời và chấp nhận ngay trên thiết bị này.
                        </p>
                      </div>
                      <span className="seller-task-icon">
                        <UserPlus size={21} />
                      </span>
                    </div>
                    <div className="seller-fields">
                      <label htmlFor="seller-helper-email">
                        Email người hỗ trợ
                      </label>
                      <input
                        id="seller-helper-email"
                        type="email"
                        name="email"
                        autoComplete="off"
                        required
                        placeholder="ten@example.com"
                      />
                      <label htmlFor="seller-helper-duration">
                        Thời hạn truy cập
                      </label>
                      <select
                        id="seller-helper-duration"
                        name="duration"
                        defaultValue="30"
                      >
                        <option value="1">1 ngày</option>
                        <option value="7">7 ngày</option>
                        <option value="30">30 ngày</option>
                      </select>
                      <div className="seller-permission">
                        <CheckCircle2 size={19} />{" "}
                        <span>Xem bản nháp sản phẩm</span>
                      </div>
                      <label className="seller-check">
                        <input type="checkbox" name="edit" defaultChecked /> Cho
                        phép chỉnh sửa bản nháp
                      </label>
                    </div>
                    <div className="seller-listing-footer">
                      <button
                        type="submit"
                        className="seller-button seller-primary"
                      >
                        <Mail size={18} /> Tạo lời mời
                      </button>
                    </div>
                  </form>
                )}
              {grant && (
                <section className="seller-panel seller-grant">
                  <div className="seller-panel-heading">
                    <div>
                      <h2>Quyền hỗ trợ</h2>
                      <p>{grant.email}</p>
                    </div>
                    <span
                      className="seller-status"
                      data-status={
                        grant.status === "active" ? "Hoàn tất" : "Chờ xác nhận"
                      }
                    >
                      {grant.status === "active" ? (
                        <BadgeCheck size={16} />
                      ) : (
                        <Clock3 size={15} />
                      )}
                      {
                        {
                          pending: "Chờ chấp nhận",
                          active: "Đang hoạt động",
                          revoked: "Đã thu hồi",
                          expired: "Đã hết hạn",
                          completed: "Đã hoàn thành",
                        }[grant.status]
                      }
                    </span>
                  </div>
                  <dl>
                    <div>
                      <dt>Phạm vi</dt>
                      <dd>
                        {draft?.id === grant.draftId
                          ? draft.name || "Sản phẩm chưa có tên"
                          : "Bản nháp sản phẩm"}
                      </dd>
                    </div>
                    <div>
                      <dt>Quyền</dt>
                      <dd>
                        {grant.canEdit
                          ? "Xem và chỉnh sửa bản nháp"
                          : "Xem bản nháp"}
                      </dd>
                    </div>
                    <div>
                      <dt>Hết hạn</dt>
                      <dd>
                        {dateTime.format(
                          grant.status === "pending"
                            ? Math.min(grant.inviteExpires, grant.expires)
                            : grant.expires,
                        )}
                      </dd>
                    </div>
                  </dl>
                  <div className="seller-buttons seller-order-actions">
                    {grant.status === "pending" && !helperMode && (
                      <button
                        type="button"
                        className="seller-button seller-primary"
                        onClick={accept}
                      >
                        <Check size={18} /> Mô phỏng chấp nhận
                      </button>
                    )}
                    {grant.status === "active" &&
                      draft?.id === grant.draftId && (
                        <button
                          type="button"
                          className="seller-button seller-primary"
                          onClick={() => {
                            setHelperStep(draft.step);
                            setHelperMode(true);
                            openDraft();
                          }}
                        >
                          <Users size={18} /> Mở vai trò hỗ trợ
                        </button>
                      )}
                    {["active", "pending"].includes(grant.status) &&
                      !helperMode && (
                        <button
                          type="button"
                          className="seller-button seller-secondary"
                          onClick={() => {
                            if (
                              grantEvent(
                                "Chủ gian hàng đã thu hồi quyền hỗ trợ.",
                                "revoked",
                              )
                            )
                              setNotice("Đã thu hồi quyền hỗ trợ.");
                          }}
                        >
                          <LockKeyhole size={17} /> Thu hồi quyền
                        </button>
                      )}
                  </div>
                  <div className="seller-history">
                    <h3>Nhật ký hoạt động</h3>
                    <ul>
                      {[...grant.events].reverse().map((event, index) => (
                        <li key={`${event.time}-${index}`}>
                          <span>{event.message}</span>
                          <time dateTime={new Date(event.time).toISOString()}>
                            {dateTime.format(event.time)}
                          </time>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              )}
              {!helperMode && (
                <>
                  <SellerHelpRequest draftName={draft?.name} />
                  <div className="seller-buttons">
                    <a
                      className="seller-button seller-secondary"
                      href="/academy"
                    >
                      Hướng dẫn trên Academy
                    </a>
                    <a
                      className="seller-button seller-secondary"
                      href="/community"
                    >
                      Cố vấn và Community
                    </a>
                  </div>
                </>
              )}
              <section className="seller-support-band">
                <span className="seller-task-icon">
                  <CircleHelp size={22} />
                </span>
                <div>
                  <h2>Chế độ đơn giản</h2>
                  <p>Rút gọn tổng quan để tập trung vào công việc cần làm.</p>
                </div>
                <button
                  type="button"
                  className="seller-switch"
                  role="switch"
                  aria-checked={simple}
                  onClick={toggleSimple}
                >
                  <span aria-hidden="true" />
                  {simple ? "Đang bật" : "Đang tắt"}
                </button>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
