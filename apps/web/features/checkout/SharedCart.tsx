"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Package,
  ShieldCheck,
  Trash2,
  UsersRound,
} from "lucide-react";
import {
  commerceId,
  quantitySchema,
  type CartLine,
} from "@enab/shared/checkout";
import {
  sharedInviteInput,
  type SharedCartList,
  type SharedCartSnapshot,
  type SharedStatus,
} from "@enab/shared/shared-cart";
import type { Product } from "@/features/catalog/model";
import { currentAccount } from "@/lib/auth/session";
import { commerceRequest, CommerceError } from "./commerce-api";
import "./checkout.css";
import "./shared-cart.css";
const money = (v: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    v,
  );
const names: Record<SharedStatus, string> = {
  pending: "Chờ chấp nhận",
  active: "Đang soạn giỏ",
  review: "Chờ chủ giỏ duyệt",
  approved: "Đã duyệt phiên bản",
  revoked: "Đã thu hồi",
  expired: "Đã hết hạn",
  completed: "Đã kết thúc hỗ trợ",
};
const date = (v: string) => new Date(v).toLocaleString("vi-VN");
function SharedLine({
  line,
  busy,
  editable,
  change,
  remove,
}: {
  line: CartLine;
  busy: boolean;
  editable: boolean;
  change: (n: number) => void;
  remove: () => void;
}) {
  const ui = useTranslation();
  const [quantity, setQuantity] = useState(String(line.quantity));
  return (
    <li className="sc-line">
      <div className="sc-line-name">
        <strong>{line.name}</strong>
        <span>
          {line.shopName}
          {line.variant ? " · " + line.variant : ""}
        </span>
        <span>{money(line.unitPrice)} {ui("/ sản phẩm")}</span>
        {!line.purchasable && (
          <span className="ck-error">
            Sản phẩm không còn được bán. Hãy xóa khỏi giỏ.
          </span>
        )}
      </div>
      <div className="sc-line-controls">
        {editable ? (
          <>
            <label>
              {ui("Số lượng")}{" "}
              <input
                aria-label={ui("Số lượng") + " " + line.name}
                type="number"
                min={1}
                max={999}
                step={1}
                value={quantity}
                disabled={busy}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="ck-button ck-secondary"
              disabled={busy}
              onClick={() => change(Number(quantity))}
            >
              {ui("Cập nhật")}
            </button>
            <button
              type="button"
              className="ck-button ck-secondary"
              aria-label={ui("Xóa") + " " + line.name}
              disabled={busy}
              onClick={remove}
            >
              <Trash2 size={18} />
            </button>
          </>
        ) : (
          <span>Số lượng: {line.quantity}</span>
        )}
        <strong>{money(line.unitPrice * line.quantity)}</strong>
      </div>
    </li>
  );
}
export default function SharedCart({
  params,
  products,
  go,
}: {
  params: URLSearchParams;
  products: Product[];
  go: (url: string) => void;
}) {
  const ui = useTranslation();
  const owner = currentAccount()?.id ?? "",
    id = params.get("invite"),
    draftKey = "enab.shared.invite." + owner;
  const [list, setList] = useState<SharedCartList>(),
    [share, setShare] = useState<SharedCartSnapshot>();
  const [email, setEmail] = useState(""),
    [sku, setSku] = useState(""),
    [quantity, setQuantity] = useState("1");
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [clock, setClock] = useState(Date.now()),
    [offset, setOffset] = useState(0);
  const working = useRef(false),
    epoch = useRef(0),
    live = useRef(true);
  async function refresh() {
    const ticket = ++epoch.current;
    if (id) {
      if (!commerceId.safeParse(id).success)
        throw new CommerceError("Liên kết lời mời không hợp lệ.", 404);
      const result = await commerceRequest<SharedCartSnapshot>("/shared/" + id);
      if (live.current && ticket === epoch.current) {
        setShare(result);
        setOffset(Date.parse(result.serverNow) - Date.now());
      }
    } else {
      const result = await commerceRequest<SharedCartList>("/shared");
      if (live.current && ticket === epoch.current) setList(result);
    }
  }
  useEffect(() => {
    live.current = true;
    void refresh()
      .catch((e) => {
        if (live.current) setError(e.message);
      })
      .finally(() => {
        if (live.current) setLoading(false);
      });
    const update = () => {
      if (!document.hidden && !working.current)
        void refresh().catch((e) => {
          if (live.current) setError(e.message);
        });
    };
    const poll = setInterval(update, 10000),
      tick = setInterval(() => setClock(Date.now()), 1000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      live.current = false;
      epoch.current++;
      clearInterval(poll);
      clearInterval(tick);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [id]);
  async function run(work: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    epoch.current++;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể hoàn tất yêu cầu.");
      if (
        e instanceof CommerceError &&
        [
          "SHARED_CHANGED",
          "SHARED_CLOSED",
          "SHARED_REVIEW_REQUIRED",
          "DATA_CHANGED",
        ].includes(e.code)
      )
        await refresh().catch(() => {});
    } finally {
      working.current = false;
      if (live.current) setBusy(false);
    }
  }
  async function invite(e: FormEvent) {
    e.preventDefault();
    await run(async () => {
      let requestKey = crypto.randomUUID();
      const normalized = email.trim().toLowerCase();
      try {
        const saved = JSON.parse(sessionStorage.getItem(draftKey) ?? "null");
        if (
          saved?.email === normalized &&
          commerceId.safeParse(saved.requestKey).success
        )
          requestKey = saved.requestKey;
      } catch {}
      const parsed = sharedInviteInput.safeParse({
        email: normalized,
        requestKey,
      });
      if (!parsed.success)
        throw new Error("Nhập email hợp lệ của người hỗ trợ.");
      sessionStorage.setItem(draftKey, JSON.stringify(parsed.data));
      const result = await commerceRequest<SharedCartSnapshot>(
        "/shared",
        "POST",
        parsed.data,
      );
      sessionStorage.removeItem(draftKey);
      go(
        "/shared?invite=" +
          result.id +
          (result.noticeFailed ? "&notice=retry" : ""),
      );
    });
  }
  async function action(
    name: "accept" | "handoff" | "approve" | "resume" | "revoke",
  ) {
    if (!share) return;
    await run(async () => {
      const result = await commerceRequest<SharedCartSnapshot>(
        "/shared/" + share.id + "/" + name,
        "POST",
        ["handoff", "approve", "resume"].includes(name)
          ? { revision: share.revision }
          : {},
      );
      setShare(result);
      setOffset(Date.parse(result.serverNow) - Date.now());
      setNotice(
        {
          accept: "Đã nhận quyền soạn giỏ.",
          handoff: "Đã bàn giao và khóa quyền chỉnh sửa.",
          approve: "Đã duyệt đúng phiên bản hiện tại.",
          resume: "Đã mở lại giỏ. Cần bàn giao và duyệt lại trước khi đặt.",
          revoke: "Đã thu hồi quyền hỗ trợ.",
        }[name],
      );
    });
  }
  async function mutate(
    kind: "add" | "change" | "remove",
    skuId: string,
    n?: number,
  ) {
    if (!share) return;
    await run(async () => {
      if (kind !== "remove" && !quantitySchema.safeParse(n).success)
        throw new Error("Số lượng phải là số nguyên từ 1 đến 999.");
      const result = await commerceRequest<SharedCartSnapshot>(
        "/shared/" + share.id + "/items" + (kind === "add" ? "" : "/" + skuId),
        kind === "add" ? "POST" : kind === "change" ? "PATCH" : "DELETE",
        {
          revision: share.revision,
          ...(kind === "add" ? { skuId } : {}),
          ...(kind === "remove" ? {} : { quantity: n }),
        },
      );
      setShare(result);
      setOffset(Date.parse(result.serverNow) - Date.now());
      setNotice("Đã cập nhật giỏ chia sẻ.");
    });
  }
  const timedOut =
    !!share &&
    (clock + offset >= Date.parse(share.expiresAt) ||
      (share.status === "pending" &&
        clock + offset >= Date.parse(share.inviteUntil)));
  const status =
    timedOut && !["revoked", "completed"].includes(share?.status ?? "")
      ? "expired"
      : share?.status;
  const editable = !!share && status === "active" && share.role !== "invitee";
  const link =
    typeof window === "undefined" || !share
      ? ""
      : window.location.origin + "/shared?invite=" + share.id;
  const safeProducts = products.filter((p) => p.skuId);
  return (
    <main className="checkout ck-container sc-page" aria-busy={busy}>
      <a className="ck-back" href={id ? "/shared" : "/cart"}>
        <ArrowLeft size={18} />
        {id ? "Các lượt chia sẻ" : "Giỏ cá nhân"}
      </a>
      <header className="sc-heading">
        <span className="sc-hero-icon">
          <UsersRound size={30} />
        </span>
        <div>
          <p className="sc-eyebrow">CÙNG NHAU CHỌN MUA</p>
          <h1>{ui("Giỏ hàng chia sẻ")}</h1>
          <p>
            Nhờ người bạn tin tưởng chọn hàng. Bạn luôn là người duyệt và đặt
            mua.
          </p>
        </div>
      </header>
      <aside className="sc-privacy">
        <ShieldCheck size={24} />
        <p>
          Người hỗ trợ chỉ xem sản phẩm và tạm tính trong giỏ được giao. Địa
          chỉ, phương thức trả tiền và lịch sử mua hàng của bạn được giữ riêng.
          Giỏ cá nhân của hai bên không thay đổi.
        </p>
      </aside>
      {error && (
        <div className="ck-alert ck-error" role="alert">
          {error}{" "}
          <button
            type="button"
            className="ck-button ck-secondary"
            disabled={busy}
            onClick={() => void run(refresh)}
          >
            Tải trạng thái mới
          </button>
        </div>
      )}
      <p className="sc-notice" role="status">
        {notice || (params.get("notice") === "sent" ? "Đã xử lý lại thông báo trên cùng lời mời. Bạn có thể chia sẻ liên kết trực tiếp." : "")}
      </p>
      {loading ? (
        <section className="ck-panel sc-skeleton" role="status">
          Đang tải giỏ chia sẻ…
        </section>
      ) : !id ? (
        <>
          <form
            className="ck-panel sc-invite-form"
            onSubmit={(e) => void invite(e)}
          >
            <div>
              <h2>{ui("Mời người hỗ trợ")}</h2>
              <p>
                Lời mời chờ chấp nhận trong 24 giờ. Quyền soạn giỏ kết thúc sau
                30 ngày kể từ lúc mời, hoặc ngay khi bạn thu hồi/đặt hàng thành
                công.
              </p>
            </div>
            <label>
              {ui("Email người hỗ trợ")}
              <input
                type="email"
                value={email}
                autoComplete="off"
                maxLength={254}
                required
                disabled={busy}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <button className="ck-button" disabled={busy}>
              {busy ? "Đang tạo lời mời…" : ui("Tạo lời mời")}
              <ArrowRight size={18} />
            </button>
            <p>
              Nhận qua thông báo trong enab và liên kết chia sẻ; chưa gửi email
              nghiệp vụ.
            </p>
          </form>
          <section className="sc-sessions">
            <h2>Các lượt chia sẻ của bạn</h2>
            {!list?.items.length ? (
              <div className="ck-panel sc-empty">
                <Package size={32} />
                <h3>Chưa có giỏ hàng chia sẻ</h3>
                <p>
                  Tạo lời mời mới hoặc đăng nhập đúng email được mời để bắt đầu.
                </p>
              </div>
            ) : (
              list.items.map((v) => (
                <a
                  className="ck-panel sc-session"
                  href={"/shared?invite=" + v.id}
                  key={v.id}
                >
                  <div>
                    <span className="ck-chip">{names[v.status]}</span>
                    <h3>
                      {v.role === "owner"
                        ? "Bạn mời " + v.email
                        : "Giỏ của " + v.ownerName}
                    </h3>
                    <p>
                      {v.role === "owner"
                        ? "Bạn là chủ giỏ"
                        : v.role === "invitee"
                          ? "Đang chờ bạn chấp nhận"
                          : "Bạn là người hỗ trợ"}{" "}
                      · Mời lúc {date(v.invitedAt)}
                    </p>
                  </div>
                  <ArrowRight size={20} />
                </a>
              ))
            )}
            {list?.hasMore && (
              <p>
                Đang hiển thị 100 lượt gần nhất. Các lượt cũ vẫn mở được qua
                liên kết của lời mời.
              </p>
            )}
          </section>
        </>
      ) : share ? (
        <>
          <section className="ck-panel sc-detail">
            <div className="ck-heading">
              <div>
                <span className="ck-chip">{names[status ?? share.status]}</span>
                <h2>
                  {share.role === "owner"
                    ? "Bạn là chủ giỏ"
                    : "Giỏ của " + share.ownerName}
                </h2>
              </div>
              <strong>{ui("Phiên bản")} {share.revision}</strong>
            </div>
            <dl className="sc-meta">
              <div>
                <dt>Người được mời</dt>
                <dd>{share.email}</dd>
              </div>
              <div>
                <dt>Chấp nhận trước</dt>
                <dd>{date(share.inviteUntil)}</dd>
              </div>
              <div>
                <dt>Quyền kết thúc</dt>
                <dd>{date(share.expiresAt)}</dd>
              </div>
            </dl>
            {share.role === "owner" && (
              <div className="sc-link">
                <label>
                  {ui("Liên kết lời mời")}
                  <input
                    readOnly
                    value={link}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
                <button
                  type="button"
                  className="ck-button ck-secondary"
                  onClick={() =>
                    void (
                      navigator.clipboard?.writeText(link) ?? Promise.reject()
                    )
                      .then(() => setNotice("Đã sao chép liên kết."))
                      .catch(() =>
                        setError(
                          "Chưa sao chép được. Chọn liên kết để sao chép thủ công.",
                        ),
                      )
                  }
                >
                  <Copy size={17} />
                  {ui("Sao chép")}
                </button>
              </div>
            )}
            {params.get("notice") === "retry" &&
              share.role === "owner" &&
              status === "pending" && (
                <p className="ck-alert">
                  Lời mời đã được tạo nhưng chưa xác nhận được thông báo. Thử
                  lại trên cùng lời mời, thời hạn không thay đổi.
                </p>
              )}
            <div className="sc-actions">
              {share.role === "invitee" && status === "pending" && (
                <button
                  className="ck-button"
                  disabled={busy}
                  onClick={() => void action("accept")}
                >
                  Chấp nhận lời mời
                </button>
              )}
              {share.role === "owner" && status === "pending" && (
                <button
                  className="ck-button ck-secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await commerceRequest(
                        "/shared/" + share.id + "/notify",
                        "POST",
                        {},
                      );
                      go("/shared?invite=" + share.id + "&notice=sent");
                    })
                  }
                >
                  Thử lại thông báo
                </button>
              )}
              {share.role === "owner" &&
                !["revoked", "completed"].includes(status ?? "") && (
                  <button
                    className="ck-button ck-secondary"
                    disabled={busy}
                    onClick={() => void action("revoke")}
                  >
                    Thu hồi quyền hỗ trợ
                  </button>
                )}
            </div>
          </section>
          {["expired", "revoked"].includes(status ?? "") ? (
            <section className="ck-panel sc-empty">
              <ShieldCheck size={32} />
              <h2>
                {status === "expired"
                  ? "Lượt hỗ trợ đã hết hạn"
                  : "Quyền hỗ trợ đã được thu hồi"}
              </h2>
              <p>
                Không thể chỉnh sửa, duyệt hoặc đặt hàng từ lượt chia sẻ này.
                Giỏ cá nhân vẫn được giữ nguyên.
              </p>
              <a className="ck-button" href="/shared">
                Về các lượt chia sẻ
              </a>
            </section>
          ) : status === "pending" ? (
            <section className="ck-panel sc-empty">
              <UsersRound size={32} />
              <h2>Chờ đúng người nhận chấp nhận</h2>
              <p>
                Đăng nhập bằng email được mời và xác minh email trước khi nhận
                quyền. Liên kết không tự cấp quyền sửa giỏ.
              </p>
            </section>
          ) : (
            <>
              {status === "completed" && (
                <section className="ck-panel sc-empty">
                  <ShieldCheck size={32} />
                  <h2>Đã kết thúc lượt hỗ trợ</h2>
                  <p>
                    Giỏ đã được chủ giỏ xác nhận đặt hàng. Quyền hỗ trợ đã đóng.
                  </p>
                  {share.role === "owner" && share.completion && (
                    <>
                      <p>
                        Mã đơn:{" "}
                        {share.completion.orderNumbers
                          .map((n) => "EN-" + n)
                          .join(", ")}{" "}
                        · Người xác nhận: bạn.
                      </p>
                      <a
                        className="ck-button"
                        href={
                          "/success?checkout=" + share.completion.checkoutId
                        }
                      >
                        Xem đơn đã tạo
                      </a>
                    </>
                  )}
                </section>
              )}
              {status !== "completed" && (
                <div className="sc-workspace">
                  <section className="ck-panel sc-items">
                    <h2>{ui("Sản phẩm trong giỏ chia sẻ")}</h2>
                    {!share.lines.length ? (
                      <div className="sc-empty">
                        <Package size={32} />
                        <h3>Giỏ chia sẻ đang trống</h3>
                        <p>
                          Thêm sản phẩm bên dưới để bắt đầu chọn mua cùng nhau.
                        </p>
                      </div>
                    ) : (
                      <ul>
                        {share.lines.map((l) => (
                          <SharedLine
                            key={l.skuId + ":" + share.revision}
                            line={l}
                            busy={busy}
                            editable={editable}
                            change={(n) => void mutate("change", l.skuId, n)}
                            remove={() => void mutate("remove", l.skuId)}
                          />
                        ))}
                      </ul>
                    )}
                    {editable && (
                      <form
                        className="sc-add"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (sku) void mutate("add", sku, Number(quantity));
                        }}
                      >
                        <h3>{ui("Thêm sản phẩm")}</h3>
                        <label>
                          {ui("Sản phẩm")}
                          <select
                            aria-label="Sản phẩm thêm vào giỏ chia sẻ"
                            value={sku}
                            required
                            disabled={busy || !safeProducts.length}
                            onChange={(e) => setSku(e.target.value)}
                          >
                            <option value="">{ui("Chọn sản phẩm")}</option>
                            {safeProducts.map((p) => (
                              <option key={p.skuId} value={p.skuId}>
                                {p.name} · {money(p.price)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          {ui("Số lượng")}
                          <input
                            aria-label="Số lượng thêm"
                            type="number"
                            min={1}
                            max={999}
                            step={1}
                            required
                            value={quantity}
                            disabled={busy}
                            onChange={(e) => setQuantity(e.target.value)}
                          />
                        </label>
                        <button className="ck-button" disabled={busy || !sku}>
                          Thêm vào giỏ chia sẻ
                        </button>
                        {!safeProducts.length && (
                          <p>
                            Chưa có sản phẩm khả dụng. Bạn có thể tải lại trang
                            để kiểm tra catalog.
                          </p>
                        )}
                      </form>
                    )}
                  </section>
                  <aside className="ck-panel sc-summary">
                    <h2>Tạm tính sản phẩm</h2>
                    <strong className="sc-total">
                      {money(share.subtotal)}
                    </strong>
                    <p>
                      Chưa gồm ưu đãi và phí giao hàng. Chủ giỏ sẽ chọn và xác
                      nhận ở bước đặt mua.
                    </p>
                    {editable && (
                      <button
                        className="ck-button"
                        disabled={busy || !share.lines.length}
                        onClick={() => void action("handoff")}
                      >
                        Bàn giao cho chủ giỏ
                      </button>
                    )}
                    {status === "review" && share.role === "owner" && (
                      <>
                        <p>
                          Kiểm tra toàn bộ sản phẩm, biến thể và số lượng ở
                          phiên bản {share.revision} trước khi duyệt.
                        </p>
                        <button
                          className="ck-button"
                          disabled={busy || !share.lines.length}
                          onClick={() => void action("approve")}
                        >
                          Duyệt phiên bản {share.revision}
                        </button>
                      </>
                    )}
                    {["review", "approved"].includes(status ?? "") &&
                      share.role === "owner" && (
                        <button
                          className="ck-button ck-secondary"
                          disabled={busy}
                          onClick={() => void action("resume")}
                        >
                          Mở lại chỉnh sửa
                        </button>
                      )}
                    {status === "approved" && share.role === "owner" && (
                      <button
                        className="ck-button"
                        disabled={busy}
                        onClick={() => go("/checkout?shared=" + share.id)}
                      >
                        {ui("Tiếp tục đặt hàng")}
                        <ArrowRight size={18} />
                      </button>
                    )}
                    {["review", "approved"].includes(status ?? "") &&
                      share.role === "helper" && (
                        <p role="status">
                          Đã bàn giao. Chỉ chủ giỏ được rà soát, nhập thông tin
                          nhận hàng và đặt mua.
                        </p>
                      )}
                  </aside>
                </div>
              )}
            </>
          )}
        </>
      ) : (
        <section className="ck-panel sc-empty">
          <h2>Không thể mở giỏ chia sẻ</h2>
          <p>Kiểm tra liên kết và tài khoản đang đăng nhập.</p>
          <a className="ck-button" href="/shared">
            Các lượt chia sẻ
          </a>
        </section>
      )}
    </main>
  );
}
