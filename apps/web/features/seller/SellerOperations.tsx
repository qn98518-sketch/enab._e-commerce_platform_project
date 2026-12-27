"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import LanguageSwitch from "@/features/language/LanguageSwitch";
import { useRef, useEffect, type ReactNode } from "react";
import {
  ArrowRight,
  Package,
  Truck,
  Wallet,
  FileCheck2,
  ShoppingBag,
  MessageCircle,
} from "lucide-react";
import type { Account } from "@/lib/auth/session";
import type { WorkspaceCapabilities } from "@enab/shared/workspace";
import AccountSettings from "@/features/account/AccountSettings";
import SellerManagement from "@/features/workspace/SellerManagement";
import SellerBusiness from "@/features/workspace/SellerBusiness";
import SellerFinance from "@/features/workspace/SellerFinance";
import SellerDelegations from "@/features/workspace/SellerDelegations";
import SellerVerification from "@/features/verification/SellerVerification";
import SellerCases from "@/features/account/SellerCases";
import { SellerOrders } from "@/features/fulfilment/Fulfilment";
import { SupportTickets } from "@/features/workspace/SupportTickets";
import Inbox from "@/features/portals/Inbox";
import { CloseShop } from "./SellerAccountActions";
import SellerOverview from "./SellerOverview";
import {
  sellerHref,
  sellerSubject,
  type SellerShop,
  type SellerSection,
} from "./sellerHubModel";
import {
  sellerTabs,
  selectedPanel,
  type OperationsSection,
} from "./operationsModel";
import OperationsTable from "./OperationsTable";
import "@/features/portals/portals.css";
import "@/features/checkout/checkout.css";
import "@/features/account/buyer-account.css";
import s from "./operations.module.css";

type Props = {
  section: OperationsSection;
  name: string;
  user: Account;
  shop: SellerShop;
  params: URLSearchParams;
  caps: WorkspaceCapabilities & { payoutConfigured: boolean };
  go: (url: string) => void;
  toggle: ReactNode;
  openAccess: () => void;
  simple: boolean;
};

export default function SellerOperations(props: Props) {
  const ui = useTranslation();
  const { section, name, shop, params, go } = props;
  const tabs: Record<string, string> = sellerTabs[section],
    panel = selectedPanel(section, params);
  const body = useRef<HTMLDivElement>(null),
    nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const current = nav.current?.querySelector<HTMLElement>(
      '[aria-current="page"]',
    );
    if (current && nav.current) {
      const rail = nav.current;
      const left = current.offsetLeft;
      const right = left + current.offsetWidth;
      if (
        left < rail.scrollLeft ||
        right > rail.scrollLeft + rail.clientWidth
      ) {
        rail.scrollLeft = left;
      }
    }
  }, [panel]);
  function change(id: string) {
    if (id === panel) return;
    if (
      body.current?.querySelector('[data-seller-unsaved="true"]') &&
      !confirm("Rời tab này và bỏ nội dung chưa lưu?")
    )
      return;
    go(
      sellerHref(shop.id, section) +
        "&panel=" +
        id +
        (id === "packing" ? "&queue=packing" : ""),
    );
  }
  return (
    <div className={s.page}>
      <header>
        <h1>{ui(name)}</h1>
        <p>
          {ui(shop.name)} · {ui(sellerSubject(shop.subjectType))}
        </p>
      </header>
      <nav ref={nav} className={s.tabs} aria-label={ui(name)}>
        {Object.entries(tabs).map(([id, label]) => (
          <button
            type="button"
            key={id}
            aria-current={id === panel ? "page" : undefined}
            onClick={() => change(id)}
          >
            {ui(label)}
          </button>
        ))}
      </nav>
      <div
        className={s.body}
        data-panel={panel}
        key={shop.id + params.toString()}
        ref={body}
      >
        <Panel {...props} panel={panel} title={ui(tabs[panel])} change={change} />
      </div>
    </div>
  );
}

function Panel({
  shop,
  section,
  panel,
  title,
  go,
  params,
  caps,
  user,
  simple,
  openAccess,
  toggle,
  change,
}: Props & { panel: string; title: string; change: (id: string) => void }) {
  const ui = useTranslation();
  const shopId = shop.id,
    link = (dest: SellerSection, tab?: string) =>
      sellerHref(shopId, dest) + (tab ? "&panel=" + tab : "");
  const table = (view = panel, label = title) => (
    <OperationsTable
      view={view}
      title={ui(label)}
      shopId={shopId}
      initialLow={view === "stock" && params.get("filter") === "low"}
    />
  );
  const ticket = (topic?: string) => (
    <SupportTickets
      storeId={shop.id}
      role="seller"
      params={topic ? new URLSearchParams({ topic }) : params}
    />
  );
  const card = (children: ReactNode) => (
    <section className={s.card}>
      <h2>{ui(title)}</h2>
      {children}
    </section>
  );
  const next = (tab: string, label: string) => (
    <button className={s.primary} onClick={() => change(tab)}>
      {ui(label)}
      <ArrowRight size={16} />
    </button>
  );
  if (section === "inventory")
    return panel === "plans" ? (
      <>
        {table()}
        <div>{next("allocation", "Xem công suất theo kỳ")}</div>
      </>
    ) : (
      table()
    );
  if (section === "orders")
    return panel === "list" ? <SellerOrders shopId={shopId} /> : table();
  if (section === "shipping") {
    if (panel === "packing")
      return (
        <>
          {card(
            <div className={s.tools}>
              {[
                "Kiểm tra SKU và số lượng",
                "Bảo vệ sản phẩm",
                "Dán nhãn và kiểm tra mã kiện",
              ].map((label) => (
                <label key={label}>
                  <input type="checkbox" />
                  {ui(label)}
                </label>
              ))}
            </div>,
          )}
          <SellerOrders shopId={shopId} />
        </>
      );
    if (panel === "pickup")
      return (
        <>
          {card(
            <p>
              {ui("Ghi rõ mã đơn, địa điểm và khung giờ mong muốn. Đội hỗ trợ sẽ xác nhận khu vực và thời gian lấy hàng.")}
            </p>,
          )}
          {ticket("pickup")}
        </>
      );
    return (
      <>
        {panel === "shipments" && (
          <div>{next("packing", "Đóng gói và tạo vận đơn")}</div>
        )}
        {table()}
      </>
    );
  }
  if (section === "customers" || section === "service") {
    if (panel === "returns" || panel === "disputes")
      return (
        <div className={`checkout ${s.cases}`}>
          <SellerCases shopId={shopId} disputes={panel === "disputes"} />
        </div>
      );
    if (panel === "reviews" || panel === "templates")
      return (
        <SellerBusiness shopId={shopId} group="customers" initialTab={panel} />
      );
    if (panel === "alerts")
      return (
        <div className={`portals ${s.notifications}`}>
          <Inbox
            embedded
            go={go}
            products={[]}
            params={new URLSearchParams({ tab: "notifications" })}
          />
        </div>
      );
    if (panel === "inbox")
      return (
        <>
          {table()}
          <a href="/messages">{ui("Mở hộp thư tài khoản")}</a>
        </>
      );
    return table();
  }
  if (section === "growth")
    return panel === "productStats" ? (
      table()
    ) : (
      <SellerBusiness
        shopId={shopId}
        group="growth"
        initialTab={panel === "stats" ? "analytics" : panel}
      />
    );
  if (section === "finance") {
    if (panel === "expenses")
      return (
        <SellerBusiness shopId={shopId} group="finance" initialTab="expenses" />
      );
    if (["revenue", "fees", "payouts"].includes(panel)) return table();
    return (
      <>
        {panel === "bank" && (
          <a href={link("shop") + "&focus=payout"}>
            {ui("Cập nhật thông tin nhận tiền")}
          </a>
        )}
        <SellerFinance shopId={shopId} panel={panel} />
      </>
    );
  }
  if (section === "claims")
    return (
      <>
        {panel === "center" && <div>{next("evidence", "Gửi minh chứng")}</div>}
        <SellerVerification shopId={shopId} panel={panel} />
        {panel === "renew" && (
          <a href={link("support", "tickets")}>{ui("Yêu cầu hỗ trợ xét lại hồ sơ")}</a>
        )}
      </>
    );
  if (section === "business") {
    if (panel === "eligibility")
      return (
        <>
          {card(
            <>
              <p>
                {ui("Bắt đầu với SKU đang bán, khai báo quy mô lô, công suất, thời gian chuẩn bị và minh chứng. Quyền cung ứng chỉ có hiệu lực sau thẩm định.")}
              </p>
              {next("application", "Mở hồ sơ đăng ký")}
            </>,
          )}
          {table("qualification", "Kết quả đánh giá")}
        </>
      );
    if (panel === "application")
      return (
        <SellerOverview
          shop={shop}
          go={go}
          seller={user.displayName}
          simple={simple}
          section="business"
          params={params}
        />
      );
    if (panel === "invitations")
      return (
        <>
          {card(
            <>
              <p>
                {ui("Lời mời được gửi qua hộp thư tài khoản. Kiểm tra yêu cầu và phạm vi cung ứng trước khi phản hồi.")}
              </p>
              <a href="/messages?tab=notifications">
                {ui("Xem lời mời trong thông báo")}
              </a>
            </>,
          )}
          {table("review", "Các lần đánh giá")}
        </>
      );
    if (panel === "recovery")
      return (
        <>
          {table("governance", "Quyền cần xem xét")}
          {ticket("recovery")}
        </>
      );
    if (panel === "handoff")
      return (
        <>
          {table()}
          <a href="/business">{ui("Mở enab Business")}</a>
        </>
      );
    if (panel === "quotes")
      return (
        <>
          {table()}
          <div>{next("rfq", "Mở yêu cầu để báo giá")}</div>
        </>
      );
    return table();
  }
  if (section === "onboarding") {
    if (panel === "entry")
      return card(
        <>
          <p>
            {ui("Đăng nhập tài khoản Marketplace, chọn đăng ký bán hàng và hoàn tất hồ sơ chủ thể. Bạn có thể tiếp tục bản đã lưu trong quy trình đăng ký.")}
          </p>
          <div className={s.tools}>
            {next("flow", "Mở quy trình đăng ký")}
            <a href="/">{ui("Về Marketplace")}</a>
          </div>
        </>,
      );
    return (
      <>
        <SellerManagement
          role="seller"
          caps={caps}
          shopId={shopId}
          applicationId={shop.applicationId}
          panel={panel}
          view="onboarding"
        />
        {panel !== "flow" && <div>{next("flow", "Mở hồ sơ đăng ký")}</div>}
        {panel === "appeals" && ticket("appeal")}
      </>
    );
  }
  if (section === "helper" && panel === "manage")
    return <SellerDelegations shopId={shopId} />;
  if (panel === "supporters")
    return (
      <>
        {table()}
        <a href={link("helper")}>{ui("Mời người hỗ trợ và quản lý ủy quyền")}</a>
      </>
    );
  if (panel === "permissions")
    return (
      <>
        {table()}
        <p>
          {ui("Ủy quyền bản nháp chỉ áp dụng cho bản nháp được mời. Người hỗ trợ không được thay chủ gian hàng gửi duyệt.")}
        </p>
      </>
    );
  if (panel === "audit") return table();
  if (section === "support") {
    if (panel === "tickets") return ticket();
    if (panel === "access")
      return (
        <>
          {card(
            <div className={s.tools}>
              <button className={s.primary} onClick={openAccess}>
                {ui("Tùy chọn trợ năng")}
              </button>
              {toggle}
              <a href="/support?topic=barrier">{ui("Báo rào cản trợ năng")}</a>
            </div>,
          )}
          <div className={`checkout buyer-account ${s.settings}`}>
            <AccountSettings view="accessibility" go={go} />
          </div>
        </>
      );
    if (panel === "learning")
      return card(
        <div className={s.steps}>
          {(
            [
              ["products", "Chọn sản phẩm", Package],
              ["inventory", "Kiểm tra tồn", FileCheck2],
              ["orders", "Xác nhận đơn", ShoppingBag],
              ["shipping", "Đóng gói và giao", Truck],
              ["finance", "Đối soát", Wallet],
            ] as const
          ).map(([dest, label, Icon], i) => (
            <a key={dest} href={link(dest)}>
              <Icon size={24} />
              {i + 1}. {ui(label)}
            </a>
          ))}
        </div>,
      );
    return card(
      <>
        <details open>
          <summary>{ui("Trao đổi với khách hàng")}</summary>
          <p>
            {ui("Xác nhận mã đơn, số lượng và thời hạn bằng văn bản. Không yêu cầu mã OTP, mật khẩu hay thông tin ngân hàng.")}
          </p>
          <a href={link("customers")}>
            <MessageCircle size={16} /> {ui("Hội thoại gian hàng")}
          </a>
        </details>
        <details>
          <summary>{ui("Gửi yêu cầu hỗ trợ")}</summary>
          <p>
            {ui("Nêu bước gặp lỗi, mã đơn hoặc SKU và ảnh minh họa đã che thông tin riêng tư.")}
          </p>
          {next("tickets", "Tạo phiếu")}
        </details>
        <a href="/help">{ui("Trung tâm trợ giúp")}</a>
      </>,
    );
  }
  if (panel === "language") return <section className={s.card}><LanguageSwitch placement="settings" /></section>;
  if (panel === "account")
    return (
      <>
        {card(
          <div className={s.tools}>
            <a href={link("helper")}>{ui("Quản lý ủy quyền")}</a>
            <a href={link("shop") + "&focus=payout"}>
              {ui("Cài đặt gian hàng và nhận tiền")}
            </a>
            <CloseShop shop={shop} />
          </div>,
        )}
        <div className={`checkout buyer-account ${s.settings}`}>
          <AccountSettings view="profile" go={go} />
        </div>
      </>
    );
  if (panel === "notification")
    return (
      <div className={`checkout buyer-account ${s.settings}`}>
        <AccountSettings view="preferences" go={go} />
      </div>
    );
  if (panel === "role")
    return (
      <>
        {card(
          <p>
            {user.displayName} {ui("· Người bán ·")} {ui(sellerSubject(shop.subjectType))}
          </p>,
        )}
        {table("permissions", "Quyền tại gian hàng")}
      </>
    );
  if (panel === "states")
    return card(
      <>
        <p>{ui("Chế độ hiện tại ·")} {simple ? ui("Đơn giản") : ui("Đầy đủ")}</p>
        <div className={s.tools}>
          {toggle}
          <button onClick={openAccess}>{ui("Cỡ chữ và tương phản")}</button>
        </div>
      </>,
    );
  if (panel === "reviewlab")
    return card(
      <>
        <p>
          {ui("Các quyết định phê duyệt được thực hiện bởi người có quyền xét duyệt.")}
        </p>
        <div className={s.tools}>
          <a href={link("onboarding", "decisions")}>{ui("Xét duyệt hồ sơ")}</a>
          <a href={link("claims")}>{ui("Xác minh nhãn")}</a>
          <a href={link("business", "review")}>{ui("Thẩm định B2B")}</a>
        </div>
      </>,
    );
  return card(
    <>
      <p>
        {ui(shop.name)} · {shop.paused ? ui("Đang tạm nghỉ") : ui("Đang hoạt động")}
      </p>
      <p>
        {caps.shops.length} {ui("gian hàng trong tài khoản ·")}{" "}
        {simple ? ui("Chế độ đơn giản") : ui("Chế độ đầy đủ")}
      </p>
      <a href={link("shop")}>{ui("Xem thông tin gian hàng")}</a>
    </>,
  );
}
