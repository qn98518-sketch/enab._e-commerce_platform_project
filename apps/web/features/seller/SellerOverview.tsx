"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileText,
  MessageCircle,
  Package,
  RefreshCw,
  ShieldCheck,
  Store,
  Wallet,
} from "lucide-react";
import { sellerToolsRequest, workspaceRequest } from "@/features/workspace/api";
import {
  sellerHref,
  sellerSubject,
  type SellerShop,
  type SellerSection,
} from "./sellerHubModel";
import styles from "./seller-hub.module.css";
type Ops = {
  serverNow: string;
  days: number;
  counts: Record<string, number>;
  total: number;
  orders: {
    id: string;
    number?: string;
    item: string;
    placed_at: string;
    due_at?: string;
    status?: string;
  }[];
};
type Stats = {
  revenue: string;
  orders: number;
  serverNow: string;
  method: string;
};
const vnd = (raw?: string) =>
  raw !== undefined && /^-?[0-9]+$/.test(raw)
    ? BigInt(raw).toLocaleString("vi-VN") + " ₫"
    : "—";
export default function SellerOverview({
  shop,
  go,
}: {
  shop: SellerShop;
  go: (url: string) => void;
}) {
  const [days, setDays] = useState(7),
    [retry, setRetry] = useState(0),
    [ops, setOps] = useState<Ops>(),
    [stats, setStats] = useState<Stats>(),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const ticket = useRef(0);
  useEffect(() => {
    let live = true;
    const current = ++ticket.current;
    setLoading(true);
    setError("");
    setOps(undefined);
    setStats(undefined);
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(new Date());
    const end = new Date(today + "T00:00:00Z"),
      begin = new Date(end);
    begin.setUTCDate(begin.getUTCDate() - days + 1);
    end.setUTCDate(end.getUTCDate() + 1);
    const q = new URLSearchParams({
      shopId: shop.id,
      from: begin.toISOString().slice(0, 10),
      to: end.toISOString().slice(0, 10),
    });
    void Promise.allSettled([
      workspaceRequest<Ops>(
        "/shops/operations?" +
          new URLSearchParams({
            shopId: shop.id,
            days: String(days),
            kind: "pending",
            offset: "0",
          }),
      ),
      sellerToolsRequest<Stats>("/analytics?" + q),
    ]).then(([operation, finance]) => {
      if (!live || ticket.current !== current) return;
      if (operation.status === "fulfilled") setOps(operation.value);
      if (finance.status === "fulfilled") setStats(finance.value);
      if (operation.status === "rejected" || finance.status === "rejected")
        setError(
          "Một phần dữ liệu chưa tải được. Bạn có thể thử lại hoặc mở phân hệ để kiểm tra.",
        );
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [shop.id, days, retry]);
  const navigate = (section: SellerSection) => go(sellerHref(shop.id, section));
  const count = (key: string) =>
    ops?.counts[key] === undefined
      ? "—"
      : ops.counts[key].toLocaleString("vi-VN");
  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <p className={styles.eyebrow}>Không gian làm việc của bạn</p>
          <h1>Tổng quan</h1>
          <p>
            {shop.name} <span aria-hidden="true">·</span>{" "}
            {sellerSubject(shop.subjectType)}
          </p>
        </div>
        <label className={styles.period}>
          Kỳ báo cáo
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            <option value={7}>7 ngày qua</option>
            <option value={30}>30 ngày qua</option>
          </select>
        </label>
      </div>
      <section className={styles.welcome}>
        <div>
          <span className={styles.welcomeTag}>
            <Store size={17} />
            Seller Hub
          </span>
          <h2>Mỗi ngày, thêm một cơ hội kinh doanh.</h2>
          <p>Theo dõi công việc và chăm chút gian hàng của bạn trên enab.</p>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.amber}
              onClick={() => navigate("orders")}
            >
              Xem đơn hàng <ArrowRight size={20} />
            </button>
            <button
              type="button"
              className={styles.welcomeLink}
              onClick={() => navigate("products")}
            >
              Quản lý sản phẩm <ArrowUpRight size={19} />
            </button>
          </div>
        </div>
        <div className={styles.welcomeArt} aria-hidden="true">
          <Store size={100} strokeWidth={1.2} />
          <span>
            <CheckCircle2 size={25} />
          </span>
        </div>
      </section>
      {loading && (
        <p role="status" className={styles.loading}>
          Đang cập nhật dữ liệu gian hàng…
        </p>
      )}
      {error && (
        <div role="alert" className={styles.loadError}>
          <p>{error}</p>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => setRetry((n) => n + 1)}
          >
            <RefreshCw size={17} />
            Thử lại
          </button>
        </div>
      )}
      <div className={styles.stats} aria-label="Số liệu gian hàng">
        {[
          {
            label: "Tiền hàng đã đối soát",
            value: vnd(stats?.revenue),
            note: "Đơn hoàn tất, đã thu đủ tiền",
            Icon: Wallet,
            to: "finance",
          },
          {
            label: "Đơn cần xử lý",
            value: count("pending"),
            note: "Đơn đặt trong kỳ đang chọn",
            Icon: ClipboardList,
            to: "orders",
          },
          {
            label: "Bản nháp sản phẩm",
            value: count("drafts"),
            note: "Bản nháp cập nhật trong kỳ",
            Icon: Package,
            to: "products",
          },
          {
            label: "Đơn quá hạn",
            value: count("overdue"),
            note: "Cần kiểm tra thời hạn xử lý",
            Icon: Clock3,
            to: "orders",
          },
        ].map(({ label, value, note, Icon, to }) => (
          <button
            type="button"
            className={styles.stat}
            key={label}
            onClick={() => navigate(to as SellerSection)}
          >
            <span className={styles.statTop}>
              {label}
              <span>
                <Icon size={21} />
              </span>
            </span>
            <strong>{value}</strong>
            <small>{note}</small>
          </button>
        ))}
      </div>
      <div className={styles.dashboardGrid}>
        <section className={styles.card}>
          <div className={styles.cardHead}>
            <div>
              <h2>Việc cần làm</h2>
              <p>Đơn hàng cần xử lý trong {days} ngày qua.</p>
            </div>
            <button
              type="button"
              className={styles.textLink}
              onClick={() => navigate("orders")}
            >
              Tất cả đơn <ArrowRight size={18} />
            </button>
          </div>
          {!ops ? (
            <p className={styles.noResults}>
              {loading
                ? "Đang tải công việc…"
                : "Chưa tải được danh sách công việc."}
            </p>
          ) : !ops.orders.length ? (
            <div className={styles.dashboardEmpty}>
              <span>
                <CheckCircle2 size={30} />
              </span>
              <h3>Chưa có đơn cần xử lý trong kỳ</h3>
              <p>
                Bạn có thể tiếp tục cập nhật sản phẩm hoặc xem lịch sử đơn hàng.
              </p>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => navigate("products")}
              >
                Quản lý sản phẩm <ArrowRight size={18} />
              </button>
            </div>
          ) : (
            <ul className={styles.taskList}>
              {ops.orders.slice(0, 5).map((o) => (
                <li key={o.id}>
                  <span className={styles.taskIcon}>
                    <ClipboardList size={21} />
                  </span>
                  <div>
                    <strong>
                      {o.number ? "EN-" + o.number : "Đơn " + o.id.slice(0, 8)}
                    </strong>
                    <p>{o.item || "Đơn hàng của gian hàng"}</p>
                    <small>
                      {new Date(o.placed_at).toLocaleString("vi-VN")}
                      {o.due_at &&
                        " · Hạn " + new Date(o.due_at).toLocaleString("vi-VN")}
                    </small>
                  </div>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={"Xem đơn " + (o.number ?? o.id)}
                    onClick={() =>
                      go(
                        sellerHref(shop.id, "orders") +
                          "&order=" +
                          encodeURIComponent(o.id),
                      )
                    }
                  >
                    <ChevronArrow />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={styles.card}>
          <div className={styles.cardHead}>
            <div>
              <h2>Truy cập nhanh</h2>
              <p>Công cụ dành cho gian hàng của bạn.</p>
            </div>
          </div>
          <div className={styles.quickLinks}>
            <button type="button" onClick={() => navigate("products")}>
              <span>
                <Package size={22} />
              </span>
              <div>
                <strong>Sản phẩm & tồn kho</strong>
                <small>Quản lý nháp, giá và khả năng cung ứng</small>
              </div>
              <ArrowRight size={18} />
            </button>
            <button type="button" onClick={() => navigate("claims")}>
              <span>
                <ShieldCheck size={22} />
              </span>
              <div>
                <strong>Xác minh hòa nhập</strong>
                <small>Theo dõi hồ sơ và phạm vi nhãn</small>
              </div>
              <ArrowRight size={18} />
            </button>
            <a href="/messages">
              <span>
                <MessageCircle size={22} />
              </span>
              <div>
                <strong>Trao đổi với người mua</strong>
                <small>Mở hộp thư và tiếp tục hội thoại</small>
              </div>
              <ArrowRight size={18} />
            </a>
            <a href="/support">
              <span>
                <FileText size={22} />
              </span>
              <div>
                <strong>Hỗ trợ khi cần</strong>
                <small>Gửi yêu cầu và theo dõi kết quả</small>
              </div>
              <ArrowRight size={18} />
            </a>
          </div>
        </section>
      </div>
      <p className={styles.dataNote}>
        {ops?.serverNow &&
          "Cập nhật " + new Date(ops.serverNow).toLocaleString("vi-VN") + ". "}
        Số liệu vận hành theo kỳ đơn/nháp; tiền hàng theo giao dịch hoàn tất đã
        đối soát, không gồm phí vận chuyển.
      </p>
    </>
  );
}
function ChevronArrow() {
  return <ArrowUpRight size={20} />;
}
