"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useRef, useState, type ReactNode, type FormEvent } from "react";
import {
  Eye,
  Settings,
  ImagePlus,
  Store,
  Check,
  Monitor,
  Smartphone,
} from "lucide-react";
import { storeUrl, hasValidClaim } from "@/features/catalog/shops";
import { money } from "@/features/catalog/model";
import { useMarket } from "@/features/marketplace/MarketplacePrimitives";
import { workspaceRequest } from "@/features/workspace/api";
import WorkspaceImage from "@/features/workspace/WorkspaceImage";
import { sellerHref, sellerSubject, type SellerShop } from "./sellerHubModel";
import s from "./StoreManagement.module.css";

const tabs = {
  profile: "Hồ sơ gian hàng",
  stores: "Danh sách gian hàng",
  contact: "Liên hệ & chính sách",
  preview: "Xem trước gian hàng",
  settings: "Thiết lập vận hành",
  rights: "Chủ thể & quyền Store",
};
type Tab = keyof typeof tabs;
const policies = {
  contact: "Kênh liên hệ",
  shippingPolicy: "Chính sách giao nhận",
  returnPolicy: "Chính sách đổi trả",
};
export type StoreFields = {
  name: string;
  introduction: string;
  story?: string;
  logo: string;
  banner: string;
  phone?: string;
  email?: string;
  pickupAddress?: string;
  returnAddress?: string;
  policy?: string;
  publishContact?: boolean;
  publishStory?: boolean;
} & Record<keyof typeof policies, string>;
export type StoreProfile = {
  shopId: string;
  revision: number;
  hasDraft: boolean;
  reviewStatus: "submitted" | "approved" | "rejected" | null;
  draft: StoreFields;
  published: StoreFields;
  pending: StoreFields | null;
  pending_revision: number | null;
  decision_reason: string | null;
  limits: Record<keyof typeof policies, string[]>;
  paused: boolean;
  rights: {
    verification: string;
    authorityUntil: string | null;
    business: string | null;
  };
};
async function readPhoto(file: File, kind: "logo" | "banner") {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 2097152
  )
    throw Error();
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(
      1,
      (kind === "logo" ? 480 : 1440) / Math.max(bitmap.width, bitmap.height),
    );
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw Error();
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.88, 0.72, 0.5]) {
      const data = canvas.toDataURL("image/webp", quality);
      if (data.length <= 780000 && data.startsWith("data:image/")) return data;
    }
    throw Error();
  } finally {
    bitmap.close();
  }
}
function Info({ rows }: { rows: [string, ReactNode][] }) {
  const ui = useTranslation();
  return (
    <dl className={s.info}>
      {rows.map(([title, value]) => (
        <div key={title}>
          <dt>{ui(title)}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export default function StoreManagement({
  shop,
  shops,
  initial,
  payout,
  focus,
}: {
  shop: SellerShop;
  shops: SellerShop[];
  initial: StoreProfile;
  payout: ReactNode;
  focus?: string | null;
}) {
  const ui = useTranslation();
  const { products, go } = useMarket();
  const [tab, setTab] = useState<Tab>(
    focus === "payout" ? "settings" : "profile",
  );
  const [profile, setProfile] = useState(initial),
    [data, setData] = useState(initial.draft);
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [mobile, setMobile] = useState(false),
    [reason, setReason] = useState("");
  const pending = !!profile.pending,
    dirty = JSON.stringify(data) !== JSON.stringify(profile.draft);
  const locked = pending || !!busy;
  const query = "?shopId=" + encodeURIComponent(shop.id);
  const items = products.filter((p) => p.shopId === shop.id && !p.discontinued);
  const status = (
    <span className={s.status} data-paused={profile.paused}>
      {profile.paused ? ui("Tạm nghỉ") : ui("Đang hoạt động")}
    </span>
  );
  const subject = sellerSubject(shop.subjectType);
  const code = shop.id;
  const feedback = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error || notice) feedback.current?.scrollIntoView({ block: "nearest" });
  }, [error, notice]);
  const set = (patch: Partial<StoreFields>) => {
    setData((prev) => ({ ...prev, ...patch }));
    setNotice("");
    setError("");
  };
  function change(next: Tab) {
    setTab(next);
    setError("");
    setNotice("");
  }
  function leave() {
    return (
      !(dirty || reason.trim()) ||
      window.confirm("Rời trang và bỏ các thay đổi chưa lưu?")
    );
  }
  async function photo(kind: "logo" | "banner", file?: File) {
    if (!file || locked) return;
    setBusy(kind);
    setError("");
    setNotice("");
    try {
      set({ [kind]: await readPhoto(file, kind) });
    } catch {
      setError("Không đọc được ảnh. Chọn ảnh JPG, PNG hoặc WebP tối đa 2 MB.");
    } finally {
      setBusy("");
    }
  }
  async function perform(action: "save" | "submit" | "pause") {
    if (busy || profile.shopId !== shop.id) return;
    setNotice("");
    setError("");
    if (action !== "pause") {
      if (!data.name.trim() || !data.introduction.trim()) {
        setTab("profile");
        setError("Nhập tên và giới thiệu gian hàng trước khi lưu.");
        return;
      }
      const contact = [
        data.phone,
        data.email,
        data.pickupAddress,
        data.returnAddress,
        data.policy,
      ];
      if (
        (tab === "contact" ||
          data.publishContact ||
          contact.some((x) => x?.trim())) &&
        contact.some((x) => !x?.trim())
      ) {
        setTab("contact");
        setError("Vui lòng điền đủ thông tin liên hệ, địa chỉ và chính sách.");
        return;
      }
      if (
        data.phone &&
        !/^\+?[0-9][0-9 .()-]{6,18}[0-9]$/.test(data.phone.trim())
      ) {
        setTab("contact");
        setError("Số điện thoại chưa hợp lệ.");
        return;
      }
    }
    setBusy(action);
    try {
      if (action === "save") {
        const saved = await workspaceRequest<StoreProfile>(
          "/shops/profile" + query,
          {
            method: "PATCH",
            body: JSON.stringify({
              revision: profile.revision,
              data: { ...data, email: data.email?.trim() },
            }),
          },
        );
        if (saved.shopId !== shop.id)
          throw Error("Gian hàng đã thay đổi. Vui lòng tải lại.");
        setProfile(saved);
        setData(saved.draft);
        setNotice(
          "Đã lưu hồ sơ ở dạng nháp. Gửi duyệt để công khai các thay đổi.",
        );
      } else if (action === "submit") {
        if (dirty || pending || !profile.hasDraft) return;
        await workspaceRequest("/shops/profile/submit" + query, {
          method: "POST",
          body: JSON.stringify({ revision: profile.revision }),
        });
        setProfile({
          ...profile,
          pending: data,
          pending_revision: profile.revision,
          decision_reason: null,
        });
        setNotice(
          "Đã gửi hồ sơ. Thông tin hiện tại vẫn hiển thị cho đến khi được duyệt.",
        );
      } else {
        if (!reason.trim()) {
          setError("Nhập lý do cập nhật trạng thái.");
          return;
        }
        const result = await workspaceRequest<{ paused: boolean }>(
          "/shops/operations" + query,
          {
            method: "POST",
            body: JSON.stringify({ paused: !profile.paused, reason }),
          },
        );
        setProfile({ ...profile, paused: result.paused });
        setReason("");
        setNotice(
          result.paused ? "Đã tạm ngừng nhận đơn mới." : "Đã mở lại gian hàng.",
        );
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Không lưu được thay đổi. Vui lòng thử lại.",
      );
    } finally {
      setBusy("");
    }
  }
  const save = (event: FormEvent) => {
    event.preventDefault();
    void perform("save");
  };
  const actions = (
    <div className={s.actions}>
      <span>{ui("Chỉ công khai sau khi duyệt.")}</span>
      {profile.hasDraft && profile.reviewStatus !== "approved" && !pending && (
        <button
          className={s.secondary}
          type="button"
          disabled={locked || dirty}
          onClick={() => void perform("submit")}
        >
          {busy === "submit" ? ui("Đang gửi…") : ui("Gửi duyệt")}
        </button>
      )}
      <button className={s.primary} type="submit" disabled={locked}>
        {pending
          ? ui("Đang chờ duyệt")
          : busy === "save"
            ? ui("Đang lưu…")
            : ui("Lưu hồ sơ")}
      </button>
    </div>
  );
  const cover = data.banner ? (
    <WorkspaceImage
      src={data.banner}
      alt={ui("Ảnh bìa gian hàng")}
      className={s.cover}
    />
  ) : (
    <div className={s.empty}>
      <Store size={34} />
      <span>{ui("Chưa có ảnh bìa")}</span>
    </div>
  );
  const consent = (
    <label className={s.check}>
      <input
        type="checkbox"
        checked={!!data.publishContact}
        onChange={(e) => set({ publishContact: e.target.checked })}
      />
      {ui("Công khai số điện thoại và email sau khi duyệt")}
    </label>
  );
  const business =
    profile.rights.business === "active"
      ? "Đã mở"
      : profile.rights.business === "pilot"
        ? "Thử nghiệm"
        : "Chưa mở";
  return (
    <section
      className={s.root}
      data-seller-unsaved={dirty || !!busy || !!reason.trim() || undefined}
    >
      <header className={s.head}>
        <div>
          <h1>{ui("Quản lý gian hàng")}</h1>
          <p>{ui("Hồ sơ, thiết lập và dữ liệu theo Store ID.")}</p>
        </div>
        <a
          className={s.secondary}
          href={storeUrl(shop.id)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Eye size={18} />
          {ui("Xem gian hàng")}
        </a>
      </header>
      <nav className={s.tabs} aria-label={ui("Quản lý gian hàng")}>
        {(Object.keys(tabs) as Tab[]).map((t) => (
          <button
            type="button"
            key={t}
            aria-current={tab === t ? "page" : undefined}
            onClick={() => change(t)}
          >
            {ui(tabs[t])}
          </button>
        ))}
      </nav>
      {pending && (
        <p className={s.message}>
          {ui("Hồ sơ đang chờ duyệt. Bạn có thể xem lại nội dung đã gửi.")}
        </p>
      )}
      {profile.decision_reason && (
        <p className={s.message}>
          {ui("Phản hồi kiểm duyệt ·")} {profile.decision_reason}
        </p>
      )}
      {error && (
        <p ref={feedback} className={s.error} role="alert">
          {ui(error)}
        </p>
      )}
      {notice && (
        <p ref={feedback} className={s.message} role="status">
          {ui(notice)}
        </p>
      )}
      {tab === "profile" && (
        <div className={s.grid}>
          <form className={s.panel} onSubmit={save}>
            <h2>{ui("Hồ sơ gian hàng")}</h2>
            <fieldset disabled={locked} className={s.fields}>
              <label>
                {ui("Tên gian hàng *")}
                <input
                  required
                  maxLength={200}
                  value={data.name}
                  onChange={(e) => set({ name: e.target.value })}
                />
              </label>
              <label>
                {ui("Mã Store (cố định)")}
                <input readOnly value={code} title={code} />
                <small>{ui("Hệ thống cấp tự động, không thể thay đổi.")}</small>
              </label>
              <label className={s.full}>
                {ui("Giới thiệu *")}
                <textarea
                  rows={3}
                  required
                  maxLength={2000}
                  value={data.introduction}
                  onChange={(e) => set({ introduction: e.target.value })}
                />
              </label>
              <label className={s.full}>
                {ui("Câu chuyện gian hàng")}
                <textarea
                  rows={4}
                  maxLength={4000}
                  value={data.story ?? ""}
                  onChange={(e) => set({ story: e.target.value })}
                />
              </label>
              {(["logo", "banner"] as const).map((kind) => (
                <div key={kind} className={s.upload}>
                  <strong>{kind === "logo" ? ui("Ảnh logo") : ui("Ảnh bìa")}</strong>
                  <label>
                    {data[kind] ? (
                      <WorkspaceImage
                        src={data[kind]}
                        alt={kind === "logo" ? "Logo" : ui("Ảnh bìa")}
                      />
                    ) : (
                      <ImagePlus size={22} />
                    )}
                    <span>
                      {busy === kind
                        ? ui("Đang xử lý…")
                        : data[kind]
                          ? ui("Thay ảnh")
                          : ui("Chọn ảnh")}
                    </span>
                    <input
                      type="file"
                      aria-label={kind === "logo" ? ui("Ảnh logo") : ui("Ảnh bìa")}
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        void photo(kind, e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              ))}
            </fieldset>
            <small>{ui("JPG, PNG hoặc WebP · Tối đa 2 MB mỗi ảnh.")}</small>
            {actions}
          </form>
          <aside className={s.panel}>
            <h2>{ui("Gian hàng")}</h2>
            {cover}
            <Info
              rows={[
                ["Tên", data.name || shop.name],
                ["Trạng thái", status],
                ["Chủ thể", subject],
              ]}
            />
            <button
              type="button"
              className={s.secondary}
              onClick={() => change("settings")}
            >
              <Settings size={17} />
              {ui("Thiết lập vận hành")}
            </button>
          </aside>
        </div>
      )}
      {tab === "stores" && (
        <div className={s.two}>
          {shops.map((item) => (
            <article key={item.id} className={s.panel}>
              <h2>{ui(item.name)}</h2>
              {item.banner && (
                <WorkspaceImage className={s.cover} src={item.banner} alt="" />
              )}
              {item.introduction && <p>{item.introduction}</p>}
              <Info
                rows={[
                  ["Mã Store", item.id],
                  [
                    "Trạng thái",
                    item.id === shop.id
                      ? status
                      : item.paused
                        ? "Tạm nghỉ"
                        : "Đang hoạt động",
                  ],
                  ["Chủ thể", sellerSubject(item.subjectType)],
                ]}
              />
              {item.id === shop.id ? (
                <span className={s.status}>
                  <Check size={16} />
                  {ui("Gian hàng hiện tại")}
                </span>
              ) : (
                <button
                  className={s.primary}
                  disabled={!!busy}
                  onClick={() => {
                    if (leave()) go(sellerHref(item.id, "shop"));
                  }}
                >
                  {ui("Chuyển gian hàng")}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
      {tab === "contact" && (
        <form className={s.panel} onSubmit={save}>
          <h2>{ui("Liên hệ & chính sách")}</h2>
          <fieldset className={s.fields} disabled={locked}>
            <label>
              {ui("Điện thoại *")}
              <input
                type="tel"
                required
                value={data.phone ?? ""}
                maxLength={20}
                onChange={(e) => set({ phone: e.target.value })}
              />
            </label>
            <label>
              Email *
              <input
                type="email"
                required
                value={data.email ?? ""}
                maxLength={254}
                onChange={(e) => set({ email: e.target.value })}
              />
            </label>
            <label>
              {ui("Địa chỉ lấy hàng *")}
              <textarea
                required
                rows={2}
                maxLength={500}
                value={data.pickupAddress ?? ""}
                onChange={(e) => set({ pickupAddress: e.target.value })}
              />
            </label>
            <label>
              {ui("Địa chỉ hoàn hàng *")}
              <textarea
                required
                rows={2}
                maxLength={500}
                value={data.returnAddress ?? ""}
                onChange={(e) => set({ returnAddress: e.target.value })}
              />
            </label>
            <small className={s.full}>
              {ui("Địa chỉ lấy và hoàn hàng không hiển thị trên Marketplace.")}
            </small>
            {(Object.keys(policies) as (keyof typeof policies)[]).map((k) => (
              <label key={k}>
                {ui(policies[k])}
                <select
                  value={data[k]}
                  onChange={(e) => set({ [k]: e.target.value })}
                >
                  {profile.limits[k].map((opt) => (
                    <option key={opt}>{opt}</option>
                  ))}
                </select>
              </label>
            ))}
            <label className={s.full}>
              {ui("Chi tiết giao nhận và đổi trả *")}
              <textarea
                required
                rows={3}
                maxLength={2000}
                value={data.policy ?? ""}
                onChange={(e) => set({ policy: e.target.value })}
              />
              <small>{ui("Nội dung cần phù hợp với chính sách của sàn.")}</small>
            </label>
            <div className={s.full}>{consent}</div>
          </fieldset>
          {actions}
        </form>
      )}
      {tab === "preview" && (
        <section className={s.panel}>
          <div className={s.head}>
            <div>
              <h2>{ui("Xem trước gian hàng")}</h2>
              <p>{ui("Bản xem trước riêng tư, bao gồm cả thay đổi chưa lưu.")}</p>
            </div>
            <button className={s.secondary} onClick={() => setMobile(!mobile)}>
              {mobile ? <Monitor size={18} /> : <Smartphone size={18} />}
              {mobile ? ui("Máy tính") : ui("Điện thoại")}
            </button>
          </div>
          <div className={s.preview} data-mobile={mobile}>
            {cover}
            <div className={s.identity}>
              {data.logo && <WorkspaceImage src={data.logo} alt="Logo" />}
              <h2>{ui(data.name)}</h2>
              {status}
            </div>
            <p>{data.introduction}</p>
            {data.publishStory !== false && data.story && (
              <>
                <h3>{ui("Câu chuyện gian hàng")}</h3>
                <p>{data.story}</p>
              </>
            )}
            {items.some((p) => hasValidClaim(p, "verified")) && (
              <span className={s.status}>{ui("Gian hàng đã xác minh")}</span>
            )}
            <h3>{ui("Liên hệ & chính sách")}</h3>
            <p>
              {data.contact}
              {data.publishContact &&
                " · " + [data.phone, data.email].filter(Boolean).join(" · ")}
            </p>
            <p>
              {data.shippingPolicy} · {data.returnPolicy}
            </p>
            <p>{data.policy}</p>
            <h3>{ui("Sản phẩm đang bán")}</h3>
            {items.length ? (
              <div className={s.products}>
                {items.map((p) => (
                  <article key={p.id}>
                    <img loading="lazy" src={p.image} alt="" />
                    <strong>{ui(p.name)}</strong>
                    <span>{money(p.price)}</span>
                  </article>
                ))}
              </div>
            ) : (
              <p>{ui("Chưa có sản phẩm công khai.")}</p>
            )}
          </div>
        </section>
      )}
      {tab === "settings" && (
        <div className={s.two}>
          <form
            className={s.panel}
            onSubmit={(event) => {
              event.preventDefault();
              void perform("pause");
            }}
          >
            <h2>{ui("Thiết lập vận hành")}</h2>
            <Info
              rows={[
                ["Trạng thái", status],
                ["Chủ thể", subject],
                ["Store ID", shop.id],
                ["Kênh B2B", business],
              ]}
            />
            <p>
              {ui("Tạm nghỉ sẽ dừng nhận đơn mới trên Marketplace. Bạn vẫn cần xử lý các đơn đã xác nhận.")}
            </p>
            <label>
              {ui("Lý do cập nhật trạng thái *")}
              <textarea
                required
                rows={2}
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <button disabled={!!busy} className={s.secondary}>
              {profile.paused ? ui("Mở lại gian hàng") : ui("Tạm nghỉ")}
            </button>
          </form>
          <form className={s.panel} onSubmit={save}>
            <h2>{ui("Hiển thị công khai")}</h2>
            <Info
              rows={[
                ["Tên đang hiển thị", profile.published.name],
                [
                  "Liên hệ công khai",
                  profile.published.publishContact ? "Có" : "Không",
                ],
                [
                  "Nhãn xác minh",
                  items.some((p) => hasValidClaim(p, "verified"))
                    ? "Đã xác minh"
                    : "Chưa có nhãn",
                ],
              ]}
            />
            <fieldset disabled={locked}>
              {consent}
              <label className={s.check}>
                <input
                  type="checkbox"
                  checked={data.publishStory !== false}
                  onChange={(e) => set({ publishStory: e.target.checked })}
                />
                {ui("Công khai câu chuyện gian hàng")}
              </label>
            </fieldset>
            {actions}
          </form>
          {payout}
        </div>
      )}
      {tab === "rights" && (
        <section className={s.panel}>
          <h2>{ui("Chủ thể & quyền Store")}</h2>
          <Info
            rows={[
              ["Store ID", shop.id],
              ["Chủ thể", subject],
              [
                "Hồ sơ bán hàng",
                profile.rights.verification === "approved"
                  ? "Đã phê duyệt"
                  : "Chưa phê duyệt",
              ],
              [
                "Thời hạn đại diện",
                profile.rights.authorityUntil
                  ? profile.rights.authorityUntil.split("-").reverse().join("/")
                  : "Không áp dụng",
              ],
              ["Quyền hiện tại", "Chủ gian hàng · Quản lý hồ sơ và vận hành"],
              [
                "Trạng thái hồ sơ",
                pending
                  ? "Chờ duyệt"
                  : dirty
                    ? "Chưa lưu"
                    : profile.reviewStatus === "rejected"
                      ? "Bị từ chối"
                      : profile.hasDraft && profile.reviewStatus !== "approved"
                        ? "Bản nháp"
                        : "Đã duyệt",
              ],
            ]}
          />
          <a className={s.secondary} href={sellerHref(shop.id, "helper")}>
            {ui("Quản lý ủy quyền")}
          </a>
        </section>
      )}
    </section>
  );
}
