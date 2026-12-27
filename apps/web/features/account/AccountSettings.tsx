"use client";
import { useLanguage } from "@/features/language/LanguageProvider";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import {
  profileSchema,
  addressSchema,
  accessibilitySchema,
  accessibilityDefaults,
  emailChangeSchema,
  passwordChangeSchema,
  type Accessibility,
} from "@enab/shared/account";
import { accountRequest, AccountError } from "./account-api";
import AvatarEditor from "./AvatarEditor";
import { authClient, clearAccount, syncAccount } from "@/lib/auth/session";
type Address = {
  id: string;
  recipient: string;
  phone: string;
  city: string;
  ward?: string;
  detail: string;
  label: string | null;
  deliveryNote: string | null;
  isDefault: boolean;
};
export type AccountSnapshot = {
  profile: {
    id: string;
    displayName: string;
    avatarUrl: string | null;
    email: string;
    pendingEmail: string | null;
    phone: string | null;
    emailVerifiedAt: string | null;
    phoneVerifiedAt: string | null;
    status: "active" | "locked" | "closed";
    locale: string;
    timeZone: string;
    createdAt: string;
    updatedAt: string;
    lastLoginAt: string | null;
  };
  addresses: Address[];
  paymentMethods: {
    id: string;
    provider: string;
    label: string;
    isDefault: boolean;
  }[];
  availablePayments: ("cod" | "online")[];
  paymentChoice: "cod" | "online";
  accessibility: Accessibility;
  notifications: { topic: string; channel: string; enabled: boolean }[];
  consent: {
    contentId: string;
    accepted: boolean;
    recordedAt: string;
    version: number;
  } | null;
  policy: { id: string; title: string; body: string; version: number } | null;
};
export default function AccountSettings({
  view,
  go,
}: {
  view: string;
  go: (url: string) => void;
}) {
  const { t: ui, language } = useLanguage();
  const [data, setData] = useState<AccountSnapshot>();
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({}),
    [editing, setEditing] = useState<Address>(),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    let live = true;
    accountRequest<AccountSnapshot>()
      .then((x) => {
        if (live) setData(x);
      })
      .catch((e) => {
        if (live) setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, []);
  async function reload() {
    setData(await accountRequest<AccountSnapshot>());
    setRevision((x) => x + 1);
  }
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    setFields({});
    try {
      await work();
      setNotice((previous) => previous || "Đã lưu thay đổi.");
    } catch (e) {
      if (e instanceof z.ZodError) {
        setError("Kiểm tra các trường được đánh dấu.");
        setFields(
          Object.fromEntries(
            e.issues.map((i) => [i.path.join("."), i.message]),
          ),
        );
      } else if (e instanceof AccountError) {
        setError(e.message);
        setFields(
          Object.fromEntries(e.fields.map((i) => [i.field, i.message])),
        );
      } else
        setError(
          e instanceof Error ? e.message : "Không thể lưu. Vui lòng thử lại.",
        );
    } finally {
      setBusy(false);
    }
  }
  function submit(work: (f: FormData, form: HTMLFormElement) => Promise<void>) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      void run(() => work(new FormData(form), form));
    };
  }
  const value = (f: FormData, k: string) => String(f.get(k) ?? "");
  const attrs = (name: string) => ({
    "aria-invalid": !!fields[name],
    "aria-describedby": fields[name] ? "error-" + name : undefined,
  });
  const fieldError = (name: string) =>
    fields[name] && (
      <small id={"error-" + name} role="alert">
        {fields[name]}
      </small>
    );
  const button = (label = "Lưu thay đổi") => (
    <button className="ck-button" disabled={busy}>
      {busy ? ui("Đang xử lý…") : label}
    </button>
  );
  const note = (
    <>
      <p role="status">{ui(notice)}</p>
      {error && (
        <p className="ck-alert ck-error" role="alert">
          {ui(error)}
        </p>
      )}
    </>
  );
  if (loading) return <p role="status">{ui("Đang tải cài đặt tài khoản…")}</p>;
  if (!data)
    return (
      <div className="ck-panel buyer-form">
        {note}
        <button className="ck-button" onClick={() => void run(reload)}>
          {ui("Thử tải lại")}
        </button>
      </div>
    );
  function profileDate(date: string | null) {
    if (!date || !Number.isFinite(Date.parse(date))) return "Chưa có thông tin";
    try {
      return new Intl.DateTimeFormat(data?.profile.locale || "vi-VN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: data?.profile.timeZone || "Asia/Ho_Chi_Minh",
      }).format(new Date(date));
    } catch {
      return new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Ho_Chi_Minh",
      }).format(new Date(date));
    }
  }
  function profileLanguage(locale: string) {
    try {
      return (
        new Intl.DisplayNames([language], { type: "language" }).of(locale) || locale
      );
    } catch {
      return locale;
    }
  }
  const consent =
    data.consent?.contentId === data.policy?.id &&
    (data.consent?.accepted ?? false);
  const notificationEnabled = (topic: string, channel: string) =>
    data.notifications.find((p) => p.topic === topic && p.channel === channel)
      ?.enabled ?? topic !== "marketing";
  return (
    <div className="ck-stack" aria-busy={busy}>
      {note}
      {view === "profile" && (
        <div className="buyer-profile-layout">
          <form
            key={"profile" + revision}
            className="ck-panel buyer-form buyer-profile-editor"
            onSubmit={submit(async (f) => {
              const v = profileSchema.parse({
                displayName: value(f, "displayName"),
              });
              await accountRequest("/profile", "PATCH", v);
              await syncAccount();
              await reload();
            })}
          >
            <h2>{ui("Hồ sơ và thông tin liên hệ")}</h2>
            <AvatarEditor
              ownerId={data.profile.id}
              avatarUrl={data.profile.avatarUrl ?? null}
              onSaved={(avatarUrl) =>
                setData((previous) =>
                  previous
                    ? {
                        ...previous,
                        profile: { ...previous.profile, avatarUrl },
                      }
                    : previous,
                )
              }
            />
            <label>
              {ui("Tên hiển thị")}
              <input
                name="displayName"
                defaultValue={data.profile.displayName}
                maxLength={64}
                autoComplete="name"
                required
                {...attrs("displayName")}
              />
              {fieldError("displayName")}
            </label>
            <dl className="buyer-profile-details">
              <div>
                <dt>{ui("Email hiện tại")}</dt>
                <dd>{data.profile.email}</dd>
              </div>
              <div>
                <dt>{ui("Xác minh email")}</dt>
                <dd>
                  {data.profile.emailVerifiedAt ? (
                    <>
                      <span className="buyer-profile-verified">
                        {ui("Đã xác minh")}
                      </span>
                      <span className="buyer-profile-date">
                        {profileDate(data.profile.emailVerifiedAt)}
                      </span>
                    </>
                  ) : (
                    ui("Chưa xác minh")
                  )}
                </dd>
              </div>
              <div>
                <dt>{ui("Số điện thoại")}</dt>
                <dd>{data.profile.phone || ui("Chưa có thông tin")}</dd>
              </div>
              <div>
                <dt>{ui("Xác minh số điện thoại")}</dt>
                <dd>
                  {data.profile.phone ? (
                    data.profile.phoneVerifiedAt ? (
                      <>
                        <span className="buyer-profile-verified">
                          {ui("Đã xác minh")}
                        </span>
                        <span className="buyer-profile-date">
                          {profileDate(data.profile.phoneVerifiedAt)}
                        </span>
                      </>
                    ) : (
                      ui("Chưa xác minh")
                    )
                  ) : (
                    ui("Chưa có thông tin")
                  )}
                </dd>
              </div>
            </dl>
            {button("Lưu tên hiển thị")}
          </form>
          <form
            className="ck-panel buyer-form buyer-profile-email"
            onSubmit={submit(async (f, form) => {
              const v = emailChangeSchema.parse({
                email: value(f, "email"),
                currentPassword: value(f, "currentPassword"),
              });
              const result = await accountRequest<{ message: string }>(
                "/email",
                "POST",
                v,
              );
              form.reset();
              await reload();
              setNotice(result.message);
            })}
          >
            <h2>{ui("Đổi email liên hệ")}</h2>
            {data.profile.pendingEmail && (
              <p role="status">
                {ui("Đang chờ xác nhận ·")} {data.profile.pendingEmail}
              </p>
            )}
            <label>
              {ui("Email mới")}
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                {...attrs("email")}
              />
              {fieldError("email")}
            </label>
            <label>
              {ui("Mật khẩu hiện tại")}
              <input
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                required
                maxLength={128}
                {...attrs("currentPassword")}
              />
              {fieldError("currentPassword")}
            </label>
            {button("Gửi xác nhận đổi email")}
          </form>
          <section
            className="ck-panel buyer-form buyer-profile-meta"
            aria-labelledby="buyer-account-details"
          >
            <h2 id="buyer-account-details">{ui("Thông tin tài khoản")}</h2>
            <dl className="buyer-profile-details">
              <div>
                <dt>{ui("Mã tài khoản")}</dt>
                <dd className="buyer-profile-id">{data.profile.id}</dd>
              </div>
              <div>
                <dt>{ui("Trạng thái tài khoản")}</dt>
                <dd>
                  {{
                    active: "Đang hoạt động",
                    locked: "Đã khóa",
                    closed: "Đã đóng",
                  }[data.profile.status] ?? ui("Chưa có thông tin")}
                </dd>
              </div>
              <div>
                <dt>{ui("Ngày tham gia")}</dt>
                <dd>{profileDate(data.profile.createdAt)}</dd>
              </div>
              <div>
                <dt>{ui("Đăng nhập gần nhất")}</dt>
                <dd>{profileDate(data.profile.lastLoginAt)}</dd>
              </div>
              <div>
                <dt>{ui("Cập nhật hồ sơ gần nhất")}</dt>
                <dd>{profileDate(data.profile.updatedAt)}</dd>
              </div>
              <div>
                <dt>{ui("Ngôn ngữ tài khoản")}</dt>
                <dd>{profileLanguage(data.profile.locale)}</dd>
              </div>
              <div>
                <dt>{ui("Múi giờ")}</dt>
                <dd>
                  {data.profile.timeZone === "Asia/Ho_Chi_Minh"
                    ? ui("Việt Nam (UTC+07:00)")
                    : data.profile.timeZone}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      )}
      {view === "addresses" && (
        <>
          {!data.addresses.length && <p>{ui("Bạn chưa lưu địa chỉ nhận hàng.")}</p>}
          {data.addresses.map((a) => (
            <article className="ck-panel ck-section buyer-row" key={a.id}>
              <div>
                <h2>{a.recipient}</h2>
                <p>{[a.detail, a.ward, a.city].filter(Boolean).join(", ")}</p>
                <p>{a.phone}</p>
                {a.isDefault && <strong>{ui("Địa chỉ mặc định")}</strong>}
              </div>
              <div className="ck-inline">
                <button
                  type="button"
                  className="ck-button ck-secondary"
                  onClick={() => {
                    setEditing(a);
                    setError("");
                    setFields({});
                  }}
                >
                  {ui("Sửa địa chỉ của")} {a.recipient}
                </button>
                {!a.isDefault && (
                  <button
                    className="ck-button ck-secondary"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        if (!a.ward) {
                          setEditing({ ...a, isDefault: true });
                          setNotice(
                            "Bổ sung phường/xã trước khi đặt địa chỉ này làm mặc định.",
                          );
                          return;
                        }
                        await accountRequest("/addresses/" + a.id, "PATCH", {
                          recipient: a.recipient,
                          phone: a.phone,
                          city: a.city,
                          ward: a.ward,
                          detail: a.detail,
                          label: a.label ?? "",
                          deliveryNote: a.deliveryNote ?? "",
                          isDefault: true,
                        });
                        await reload();
                      })
                    }
                  >
                    {ui("Chọn làm mặc định")}
                  </button>
                )}
                <button
                  className="ck-button ck-secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await accountRequest("/addresses/" + a.id, "DELETE");
                      if (editing?.id === a.id) setEditing(undefined);
                      await reload();
                    })
                  }
                >
                  {ui("Xóa địa chỉ của")} {a.recipient}
                </button>
              </div>
            </article>
          ))}
          <form
            key={(editing?.id ?? "new") + revision}
            className="ck-panel buyer-form"
            onSubmit={submit(async (f, form) => {
              const v = addressSchema.parse({
                recipient: value(f, "recipient"),
                phone: value(f, "phone"),
                city: value(f, "city"),
                ward: value(f, "ward"),
                detail: value(f, "detail"),
                label: value(f, "label"),
                deliveryNote: value(f, "deliveryNote"),
                isDefault: f.has("isDefault"),
              });
              await accountRequest(
                "/addresses" + (editing ? "/" + editing.id : ""),
                editing ? "PATCH" : "POST",
                v,
              );
              form.reset();
              setEditing(undefined);
              await reload();
            })}
          >
            <h2>{editing ? ui("Sửa địa chỉ") : ui("Thêm địa chỉ")}</h2>
            {(
              [
                "recipient",
                "phone",
                "city",
                "ward",
                "detail",
                "label",
                "deliveryNote",
              ] as const
            ).map((k) => (
              <label key={k}>
                {
                  {
                    recipient: "Người nhận",
                    phone: "Số điện thoại",
                    city: "Tỉnh / thành phố",
                    ward: "Phường/xã",
                    detail: "Địa chỉ chi tiết",
                    label: ui("Nhãn địa chỉ"),
                    deliveryNote: "Ghi chú giao hàng",
                  }[k]
                }
                <input
                  name={k}
                  type={k === "phone" ? "tel" : "text"}
                  defaultValue={editing?.[k] ?? ""}
                  maxLength={
                    k === "detail"
                      ? 500
                      : k === "deliveryNote"
                        ? 300
                        : k === "phone"
                          ? 18
                          : k === "label"
                            ? 50
                            : 100
                  }
                  required={!["label", "deliveryNote"].includes(k)}
                  autoComplete={
                    (
                      {
                        recipient: "name",
                        phone: "tel",
                        city: "address-level1",
                        ward: "address-level2",
                        detail: "street-address",
                      } as Record<string, string>
                    )[k] ?? "off"
                  }
                  {...attrs(k)}
                />
                {fieldError(k)}
              </label>
            ))}
            <label className="buyer-check">
              <input
                name="isDefault"
                type="checkbox"
                defaultChecked={
                  editing?.isDefault ?? data.addresses.length === 0
                }
              />
              {ui("Đặt làm địa chỉ mặc định")}
            </label>
            {button("Lưu địa chỉ")}
            {editing && (
              <button
                className="ck-button ck-secondary"
                type="button"
                onClick={() => setEditing(undefined)}
              >
                {ui("Hủy sửa")}
              </button>
            )}
          </form>
        </>
      )}
      {view === "payment" && (
        <>
          <form
            key={"payment" + revision}
            className="ck-panel buyer-form"
            onSubmit={submit(async (f) => {
              await accountRequest("/payment", "PATCH", {
                method: value(f, "method"),
              });
              await reload();
            })}
          >
            <label>
              {ui("Phương thức thanh toán ưu tiên")}
              <select name="method" defaultValue={data.paymentChoice}>
                {data.availablePayments.map((x) => (
                  <option key={x} value={x}>
                    {x === "cod"
                      ? ui("Thanh toán khi nhận hàng")
                      : ui("Thanh toán trực tuyến")}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Chỉ hiển thị phương thức hệ thống đang hỗ trợ. Không nhập số thẻ
              hoặc mã bảo mật tại đây.
            </p>
            {button()}
          </form>
          {!data.paymentMethods.length && (
            <p>Chưa có phương thức thanh toán liên kết.</p>
          )}
          {data.paymentMethods.map((m) => (
            <article className="ck-panel ck-section" key={m.id}>
              <p>
                {m.provider} · {m.label} {m.isDefault ? ui("· Mặc định") : ""}
              </p>
              <div className="ck-inline">
                <button
                  className="ck-button ck-secondary"
                  disabled={busy || m.isDefault}
                  onClick={() =>
                    void run(async () => {
                      await accountRequest("/payment/" + m.id, "PATCH");
                      await reload();
                    })
                  }
                >
                  {ui("Chọn làm mặc định")}
                </button>
                <button
                  className="ck-button ck-secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await accountRequest("/payment/" + m.id, "DELETE");
                      await reload();
                    })
                  }
                >
                  {ui("Gỡ phương thức")}
                </button>
              </div>
            </article>
          ))}
        </>
      )}
      {view === "privacy" && (
        <>
          <form
            className="ck-panel buyer-form"
            onSubmit={submit(async (f, form) => {
              const v = passwordChangeSchema.parse({
                currentPassword: value(f, "currentPassword"),
                password: value(f, "password"),
              });
              if (value(f, "confirm") !== v.password)
                throw new Error("Mật khẩu xác nhận chưa khớp.");
              await accountRequest("/password", "POST", v);
              form.reset();
              await authClient().auth.signOut({ scope: "local" });
              clearAccount();
              go("/account?view=signin");
            })}
          >
            <h2>{ui("Đổi mật khẩu")}</h2>
            {[
              ["currentPassword", "Mật khẩu hiện tại"],
              ["password", "Mật khẩu mới"],
              ["confirm", "Xác nhận mật khẩu mới"],
            ].map(([k, label]) => (
              <label key={k}>
                {label}
                <input
                  name={k}
                  type="password"
                  autoComplete={
                    k === "currentPassword"
                      ? "current-password"
                      : "new-password"
                  }
                  minLength={k === "currentPassword" ? 1 : 12}
                  maxLength={128}
                  required
                  {...attrs(k)}
                />
                {fieldError(k)}
              </label>
            ))}
            <p>
              Đổi mật khẩu cần xác thực lại và đăng nhập lại sau khi thành công.
            </p>
            {button("Đổi mật khẩu")}
          </form>
          <form
            key={"consent" + revision}
            className="ck-panel buyer-form"
            onSubmit={submit(async (f) => {
              if (!data.policy)
                throw Error("Chưa tải được nội dung đồng thuận.");
              await accountRequest("/consent", "POST", {
                contentId: data.policy.id,
                accepted: f.has("accepted"),
              });
              await reload();
            })}
          >
            <h2>{ui("Quyền riêng tư và đồng thuận")}</h2>
            {data.policy ? (
              <>
                <p>{data.policy.body}</p>
                <p>{ui("Phiên bản")} {data.policy.version}</p>
                <label className="buyer-check">
                  <input
                    type="checkbox"
                    name="accepted"
                    defaultChecked={consent}
                  />
                  Đồng ý nhận thông tin ưu đãi qua các kênh đã chọn
                </label>
                {button("Lưu lựa chọn")}
              </>
            ) : (
              <p role="status">Chưa có nội dung đồng thuận đang hiệu lực.</p>
            )}
            {data.consent && (
              <p>
                {ui("Lựa chọn gần nhất được ghi lúc")}{" "}
                {new Date(data.consent.recordedAt).toLocaleString("vi-VN")}{ui(", phiên bản")} {data.consent.version}.
              </p>
            )}
            <a href="/policy?id=privacy">{ui("Đọc chính sách quyền riêng tư")}</a>
          </form>
        </>
      )}
      {view === "preferences" && (
        <form
          key={"notifications" + revision}
          className="ck-panel buyer-form"
          onSubmit={submit(async (f) => {
            if (!data.policy) throw Error("Chưa tải được nội dung đồng thuận.");
            await accountRequest("/notifications", "PATCH", {
              contentId: data.policy.id,
              preferences: [
                ...["orders", "marketing"].flatMap((topic) =>
                  ["in_app", "email"].map((channel) => ({
                    topic,
                    channel,
                    enabled: f.has(topic + "-" + channel),
                  })),
                ),
                {
                  topic: "messages",
                  channel: "in_app",
                  enabled: f.has("messages-in_app"),
                },
              ],
            });
            await reload();
          })}
        >
          <h2>{ui("Tùy chọn thông báo")}</h2>
          <fieldset>
            <legend>{ui("Tin nhắn mới")}</legend>
            <label className="buyer-check">
              <input
                name="messages-in_app"
                type="checkbox"
                defaultChecked={notificationEnabled("messages", "in_app")}
              />
              {ui("Trong ứng dụng")}
            </label>
          </fieldset>
          {["orders", "marketing"].map((topic) => (
            <fieldset key={topic}>
              <legend>
                {topic === "orders"
                  ? ui("Cập nhật đơn hàng")
                  : ui("Ưu đãi và bộ sưu tập")}
              </legend>
              {["in_app", "email"].map((channel) => (
                <label className="buyer-check" key={channel}>
                  <input
                    name={topic + "-" + channel}
                    type="checkbox"
                    defaultChecked={
                      (topic !== "marketing" || consent) &&
                      notificationEnabled(topic, channel)
                    }
                  />
                  {channel === "email" ? "Email" : ui("Trong ứng dụng")}
                </label>
              ))}
            </fieldset>
          ))}
          <p>
            {ui("Thông báo bảo mật thiết yếu vẫn được gửi. Tắt ưu đãi sẽ chặn những lần gửi tiếp theo qua kênh đó.")}
          </p>
          {data.policy && (
            <p>
              {data.policy.body} {ui("Phiên bản")} {data.policy.version}.
            </p>
          )}
          {button("Lưu tùy chọn thông báo")}
        </form>
      )}
      {view === "accessibility" && (
        <form
          key={"accessibility" + revision}
          className="ck-panel buyer-form"
          onSubmit={submit(async (f) => {
            const accessibility = accessibilitySchema.parse({
              fontScale: Number(value(f, "fontScale")),
              contrast: f.has("contrast"),
              reducedMotion: f.has("reducedMotion"),
            });
            await accountRequest("/preferences", "PATCH", { accessibility });
            window.dispatchEvent(
              new CustomEvent("enab:accessibility-changed", {
                detail: accessibility,
              }),
            );
            await syncAccount();
            await reload();
          })}
        >
          <h2>{ui("Tùy chọn trợ năng")}</h2>
          <label>
            {ui("Cỡ chữ")}
            <select
              name="fontScale"
              defaultValue={data.accessibility.fontScale}
            >
              {[100, 125, 150, 200].map((n) => (
                <option value={n} key={n}>
                  {n}%
                </option>
              ))}
            </select>
          </label>
          <label className="buyer-check">
            <input
              name="contrast"
              type="checkbox"
              defaultChecked={data.accessibility.contrast}
            />
            {ui("Tăng tương phản")}
          </label>
          <label className="buyer-check">
            <input
              name="reducedMotion"
              type="checkbox"
              defaultChecked={data.accessibility.reducedMotion}
            />
            {ui("Giảm chuyển động")}
          </label>
          {button("Lưu tùy chọn trợ năng")}
          <button
            className="ck-button ck-secondary"
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await accountRequest("/preferences", "PATCH", {
                  accessibility: accessibilityDefaults,
                });
                window.dispatchEvent(
                  new CustomEvent("enab:accessibility-changed", {
                    detail: accessibilityDefaults,
                  }),
                );
                await syncAccount();
                await reload();
              })
            }
          >
            {ui("Đặt lại mặc định")}
          </button>
        </form>
      )}
    </div>
  );
}
