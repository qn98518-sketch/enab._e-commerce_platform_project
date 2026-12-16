"use client";

import { useEffect, useState, type FormEvent, type Ref } from "react";
import {
  ArrowUpRight,
  Check,
  ClipboardList,
  Package,
  ShieldCheck,
  Store,
  Wallet,
} from "lucide-react";
import { readLocal, tryWrite } from "@/lib/storage/demoStore";
import type { Product } from "@/features/catalog/model";
import { sellerApplicationKey } from "./sellerAccount";

export const sellerWorkspaces = [
  { id: "onboarding", label: "Hồ sơ bán hàng", icon: ClipboardList },
  { id: "claims", label: "Xác minh & đồng thuận", icon: ShieldCheck },
  { id: "shop", label: "Gian hàng", icon: Store },
  { id: "service", label: "Hậu mãi & thông báo", icon: Package },
  { id: "finance", label: "Tài chính", icon: Wallet },
] as const;
export type SellerWorkspaceId = (typeof sellerWorkspaces)[number]["id"];

const vnd = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});

type Field = {
  name: string;
  label: string;
  options?: readonly string[];
  type?: "long" | "number";
  optional?: boolean;
  defaultValue?: string;
};
type Entry = { fields: Record<string, string>; status: string };
type LocalFormProps = {
  storage: string;
  legacyStorage?: string;
  title: string;
  intro?: string;
  fields: Field[];
  button: string;
  status: string;
  followUp?: string;
  consent?: string;
  onSaved?: () => void;
  preview?: (fields: Entry["fields"]) => React.ReactNode;
};

function LocalForm({
  storage,
  legacyStorage,
  title,
  intro,
  fields,
  button,
  status,
  followUp,
  consent,
  onSaved,
  preview,
}: LocalFormProps) {
  const [saved, setSaved] = useState<Entry>();
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  useEffect(() => {
    const previous = legacyStorage
      ? readLocal<Entry | undefined>(legacyStorage, undefined)
      : undefined;
    setSaved(readLocal(storage, previous));
    setReady(true);
  }, [storage, legacyStorage]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(
      Array.from(new FormData(event.currentTarget)).map(([name, value]) => [
        name,
        String(value).trim(),
      ]),
    );
    const missing = fields.find(
      (field) => !field.optional && !values[field.name],
    );
    if (missing) {
      setError(true);
      setMessage(`Vui lòng nhập ${missing.label.toLowerCase()}.`);
      const control = event.currentTarget.elements.namedItem(missing.name);
      if (control instanceof HTMLElement) control.focus();
      return;
    }
    const entry = {
      fields: values,
      status: saved && followUp ? followUp : status,
    };
    if (!tryWrite(storage, entry)) {
      setError(true);
      setMessage("Không thể lưu trên trình duyệt này. Hãy thử lại.");
      return;
    }
    setSaved(entry);
    setError(false);
    setMessage("Đã lưu thay đổi trên thiết bị này.");
    onSaved?.();
  }

  return (
    <section className="seller-panel seller-workspace-panel">
      <div className="seller-panel-heading">
        <h2>{title}</h2>
      </div>
      {intro && <p>{intro}</p>}
      {saved && (
        <p className="seller-workspace-status">
          <Check size={17} /> {saved.status}
        </p>
      )}
      <form onSubmit={submit} hidden={!ready} key={ready ? "ready" : "loading"}>
        <div className="seller-fields">
          {fields.map((field) => {
            const props = {
              id: `${storage}-${field.name}`,
              name: field.name,
              defaultValue:
                saved?.fields[field.name] ?? field.defaultValue ?? "",
              required: !field.optional,
            };
            return (
              <div
                className="seller-workspace-field"
                data-wide={field.type === "long" || undefined}
                key={field.name}
              >
                <label htmlFor={props.id}>{field.label}</label>
                {field.options ? (
                  <select {...props}>
                    <option value="">Chọn một mục</option>
                    {field.options.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                ) : field.type === "long" ? (
                  <textarea {...props} maxLength={600} rows={3} />
                ) : (
                  <input
                    {...props}
                    type={field.type ?? "text"}
                    min={field.type === "number" ? 0 : undefined}
                    maxLength={180}
                  />
                )}
              </div>
            );
          })}
          {consent && (
            <label className="seller-check">
              <input
                type="checkbox"
                name="consent"
                required
                defaultChecked={saved?.fields.consent === "on"}
              />
              {consent}
            </label>
          )}
        </div>
        <button className="seller-button seller-primary" type="submit">
          {saved && followUp ? "Gửi bổ sung / kháng nghị" : button}
        </button>
      </form>
      {message && (
        <p
          className={error ? "seller-form-error" : "seller-workspace-status"}
          role={error ? "alert" : "status"}
        >
          {message}
        </p>
      )}
      {saved && preview?.(saved.fields)}
    </section>
  );
}

export function SellerApplication({
  email,
  onSaved,
}: {
  email: string;
  onSaved: () => void;
}) {
  return (
    <LocalForm
      storage={sellerApplicationKey(email)}
      title="Đăng ký bán hàng"
      intro="Dùng thông tin mẫu để trải nghiệm quy trình gửi hồ sơ trên thiết bị này."
      fields={[
        {
          name: "subject",
          label: "Chủ thể đăng ký",
          options: [
            "Người bán trực tiếp",
            "Người đại diện hợp pháp",
            "Tổ chức",
          ],
        },
        {
          name: "displayName",
          label: "Tên người đăng ký hoặc tổ chức (mẫu)",
        },
        {
          name: "authority",
          label: "Căn cứ quyền bán hoặc đại diện",
          type: "long",
        },
        {
          name: "organization",
          label: "Hồ sơ tổ chức hoặc điều kiện ưu tiên",
          type: "long",
          optional: true,
        },
        {
          name: "payout",
          label: "Tên phương thức nhận tiền (mẫu)",
          optional: true,
        },
      ]}
      button="Gửi hồ sơ mẫu"
      status="Chờ xét duyệt"
      onSaved={onSaved}
    />
  );
}

type OrderSummary = { id: string; price: number; status: string };

export function SellerDelivery({ id, status }: { id: string; status: string }) {
  return (
    <LocalForm
      storage={`enab:seller:delivery:${id}`}
      title="Đóng gói & vận chuyển"
      intro={
        status === "Chờ xác nhận"
          ? "Xác nhận đơn trước khi bàn giao. Bạn có thể chuẩn bị thông tin vận chuyển tại đây."
          : "Lưu thông tin vận đơn, bàn giao hoặc ngoại lệ cho đơn này."
      }
      fields={[
        { name: "carrier", label: "Đơn vị vận chuyển", optional: true },
        { name: "tracking", label: "Mã vận đơn", optional: true },
        {
          name: "state",
          label: "Tiến độ vận chuyển",
          options: [
            "Chờ đóng gói",
            "Đã đóng gói",
            "Đã bàn giao",
            "Đang giao",
            "Đã giao",
            "Giao thất bại",
            "Đã hủy",
          ],
        },
        {
          name: "pickup",
          label: "Địa điểm lấy hàng thử nghiệm",
          optional: true,
        },
      ]}
      button="Lưu tiến độ"
      status="Đã lưu thông tin vận chuyển"
    />
  );
}

export function SellerHelpRequest({ draftName }: { draftName?: string }) {
  return (
    <LocalForm
      storage="enab:seller:support"
      title="Yêu cầu hỗ trợ"
      intro="Theo dõi yêu cầu mẫu ngay tại đây sau khi gửi."
      fields={[
        {
          name: "topic",
          label: "Tác vụ cần hỗ trợ",
          options: [
            "Đăng sản phẩm",
            "Đóng gói",
            "Trợ năng",
            "Học tập & cố vấn",
          ],
        },
        {
          name: "details",
          label: "Bạn cần hỗ trợ điều gì?",
          type: "long",
          defaultValue: draftName ? `Hỗ trợ đăng sản phẩm ${draftName}` : "",
        },
      ]}
      button="Gửi yêu cầu mẫu"
      status="Đã ghi nhận · Chờ tiếp nhận"
    />
  );
}

export default function SellerWorkspace({
  section,
  heading,
  products,
  orders,
  go,
  shopId,
  shopName,
}: {
  section: SellerWorkspaceId;
  heading: Ref<HTMLHeadingElement>;
  products: Product[];
  orders: OrderSummary[];
  go: (url: string) => void;
  shopId: string;
  shopName: string;
}) {
  const name = sellerWorkspaces.find((item) => item.id === section)?.label;
  const complete = orders.filter((order) => order.status === "Hoàn tất");
  const gross = complete.reduce((sum, order) => sum + order.price, 0);
  const fee = complete.reduce(
    (sum, order) => sum + Math.round(order.price * 0.03),
    0,
  );
  return (
    <div className="seller-workspace">
      <div className="seller-heading">
        <div>
          <h1 ref={heading} tabIndex={-1}>
            {name}
          </h1>
          <p>
            Bản minh họa · Dùng thông tin mẫu. Thay đổi lưu trên thiết bị này.
          </p>
        </div>
      </div>
      {section === "onboarding" && (
        <section className="seller-panel seller-workspace-panel">
          <div className="seller-panel-heading">
            <h2>Quyền bán hàng</h2>
          </div>
          <p className="seller-workspace-status">
            <Check size={17} aria-hidden="true" /> Đã duyệt
          </p>
          <p>Gian hàng được quản lý · {shopName}</p>
          <a
            className="seller-button seller-secondary"
            href={"/store?shopId=" + encodeURIComponent(shopId)}
          >
            Xem gian hàng công khai <ArrowUpRight size={18} aria-hidden="true" />
          </a>
        </section>
      )}
      {section === "claims" && (
        <LocalForm
          storage="enab:seller:claims"
          title="Đề nghị xác minh nhãn hòa nhập"
          intro="Nhãn theo sản phẩm gắn với một mã hàng. Nhãn doanh nghiệp gắn với gian hàng. Hồ sơ mẫu chỉ hiển thị trong Seller Hub."
          fields={[
            {
              name: "label",
              label: "Nhãn cần xác minh",
              options: [
                "Doanh nghiệp hòa nhập",
                "Gian hàng do người khuyết tật làm chủ (PWD-owned)",
                "Doanh nghiệp tạo lợi ích cho người khuyết tật (PWD benefit)",
                "Sản phẩm do người khuyết tật làm (PWD-made)",
              ],
            },
            { name: "scope", label: "Tên gian hàng hoặc mã sản phẩm (SKU)" },
            { name: "evidence", label: "Mô tả chứng từ mẫu", type: "long" },
            {
              name: "reason",
              label: "Lý do tái xác minh hoặc kháng nghị",
              optional: true,
            },
          ]}
          consent="Tôi đồng ý công khai nhãn và phạm vi nếu hồ sơ được duyệt."
          button="Gửi đề nghị mẫu"
          status="Chờ xác minh · Nhãn chưa công khai"
          followUp="Đã gửi bổ sung · Nhãn chưa công khai"
        />
      )}
      {section === "shop" && (
        <LocalForm
          storage={`enab:seller:shop:${shopId}`}
          legacyStorage={shopId === "nha-may" ? "enab:seller:shop" : undefined}
          title="Hồ sơ & chính sách gian hàng"
          intro="Người mua trên trình duyệt này có thể xem các thông tin bạn lưu tại đây từ hồ sơ gian hàng."
          fields={[
            { name: "name", label: "Tên gian hàng", defaultValue: shopName },
            {
              name: "description",
              label: "Giới thiệu gian hàng",
              type: "long",
            },
            { name: "banner", label: "Tiêu đề ảnh bìa", optional: true },
            {
              name: "cover",
              label: "Ảnh bìa từ sản phẩm của gian hàng",
              options: products.map((item) => item.name),
              optional: true,
            },
            {
              name: "policy",
              label: "Chính sách giao hàng và đổi trả",
              type: "long",
            },
          ]}
          button="Lưu hồ sơ công khai mẫu"
          status="Đã lưu hồ sơ công khai mẫu"
          onSaved={() => window.dispatchEvent(new Event("enab:shop-updated"))}
          preview={(fields) => (
            <section
              className="seller-store-preview"
              aria-label="Bản xem trước gian hàng"
            >
              {products.find((item) => item.name === fields.cover) && (
                <img
                  src={
                    products.find((item) => item.name === fields.cover)?.image
                  }
                  alt=""
                />
              )}
              {fields.banner && <p>{fields.banner}</p>}
              <h3>{fields.name}</h3>
              <p>{fields.description}</p>
              <details>
                <summary>Chính sách gian hàng</summary>
                <p>{fields.policy}</p>
              </details>
            </section>
          )}
        />
      )}
      {section === "service" && (
        <>
          <section className="seller-panel seller-workspace-panel">
            <div className="seller-panel-heading">
              <h2>Thông báo đơn hàng</h2>
            </div>
            {orders
              .filter((order) => order.status === "Chờ xác nhận")
              .map((order) => (
                <p key={order.id}>
                  Đơn {order.id} cần xác nhận · {vnd.format(order.price)}
                </p>
              ))}
            {orders.every((order) => order.status !== "Chờ xác nhận") && (
              <p>Không có đơn chờ xác nhận.</p>
            )}
            <button
              className="seller-button seller-secondary"
              onClick={() => go("/messages")}
            >
              Mở tin nhắn <ArrowUpRight size={18} />
            </button>
          </section>
          <LocalForm
            storage="enab:seller:case"
            title="Đổi trả, hoàn tiền & phản hồi"
            fields={[
              {
                name: "order",
                label: "Đơn hàng",
                options: orders.map((order) => order.id),
              },
              {
                name: "case",
                label: "Loại xử lý",
                options: [
                  "Đổi trả",
                  "Hoàn tiền",
                  "Khiếu nại",
                  "Phản hồi đánh giá",
                ],
              },
              { name: "details", label: "Phản hồi", type: "long" },
            ]}
            button="Lưu phản hồi"
            status="Đã lưu phản hồi mẫu"
          />
        </>
      )}
      {section === "finance" && (
        <>
          <div className="seller-metrics">
            <article>
              <p>Doanh thu đơn hoàn tất</p>
              <strong>{vnd.format(gross)}</strong>
            </article>
            <article>
              <p>Phí mẫu (3%)</p>
              <strong>{vnd.format(fee)}</strong>
            </article>
            <article>
              <p>Thực nhận dự kiến</p>
              <strong>{vnd.format(gross - fee)}</strong>
            </article>
          </div>
          <section className="seller-panel seller-workspace-panel">
            <div className="seller-panel-heading">
              <h2>Đối soát theo đơn</h2>
            </div>
            {complete.map((order) => (
              <details key={order.id}>
                <summary>
                  {order.id} ·{" "}
                  {vnd.format(order.price - Math.round(order.price * 0.03))} dự
                  kiến
                </summary>
                <p>
                  Giá trị đơn {vnd.format(order.price)} · Phí mẫu{" "}
                  {vnd.format(Math.round(order.price * 0.03))} · Chờ đối soát
                </p>
              </details>
            ))}
            {!complete.length && <p>Chưa có đơn hoàn tất để đối soát.</p>}
          </section>
          <LocalForm
            storage="enab:seller:expense"
            title="Chi phí & lợi nhuận ước tính"
            fields={[
              {
                name: "cost",
                label: "Tổng chi phí tự nhập (₫)",
                type: "number",
              },
            ]}
            button="Tính lợi nhuận"
            status="Đã lưu chi phí"
            preview={(fields) => (
              <p>
                Lợi nhuận ước tính{" "}
                <strong>{vnd.format(gross - fee - Number(fields.cost))}</strong>
              </p>
            )}
          />
          <section className="seller-panel seller-workspace-panel">
            <div className="seller-panel-heading">
              <h2>Thống kê sản phẩm</h2>
            </div>
            {products.map((product) => (
              <p key={product.id}>
                {product.name} · Đã bán {product.sold} · Còn {product.stock}
              </p>
            ))}
          </section>
          <LocalForm
            storage="enab:seller:promotion"
            title="Khuyến mại mẫu"
            fields={[
              { name: "code", label: "Tên chương trình" },
              { name: "rules", label: "Mức giảm và điều kiện", type: "long" },
            ]}
            button="Lưu chương trình"
            status="Bản nháp khuyến mại"
          />
        </>
      )}
    </div>
  );
}
