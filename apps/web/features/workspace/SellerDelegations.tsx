"use client";
import { useEffect, useRef, useState } from "react";
import type { z } from "zod";
import { delegationSave, delegationInvite } from "@enab/shared/seller-tools";
import { currentAccount, sessionChanged } from "@/lib/auth/session";
import { sellerToolsRequest as api, workspaceRequest } from "./api";
import WorkspaceImage from "./WorkspaceImage";
import "./workspace.css";
type Data = z.infer<typeof delegationSave>["data"];
type Grant = {
  id: string;
  draftId: string;
  title: string;
  shopName: string;
  email: string;
  permission: "view" | "edit";
  days: number;
  status: string;
  inviteUntil: string;
  expiresAt: string;
  helperId: string | null;
  ownerId: string;
};
type Draft = { id: string; revision: number; step: number; data: Data };
type Event = {
  id: string;
  kind: string;
  actor_id: string;
  created_at: string;
  details: unknown;
};
const time = (v: string) => new Date(v).toLocaleString("vi-VN");
const labels: Record<string, string> = {
  pending: "Chờ nhận",
  active: "Đang hoạt động",
  revoked: "Đã thu hồi",
  expired: "Đã hết hạn",
  completed: "Đã kết thúc",
};
export default function SellerDelegations({ shopId }: { shopId?: string }) {
  const [actor, setActor] = useState<string | null | undefined>(),
    [items, setItems] = useState<Grant[]>([]),
    [drafts, setDrafts] = useState<
      { id: string; data: { name: string }; status: string }[]
    >([]),
    [incoming, setIncoming] = useState(false),
    [selected, setSelected] = useState<Grant>(),
    [draft, setDraft] = useState<Draft>(),
    [categories, setCategories] = useState<
      {
        name: string;
        rules: { attributes?: { key: string; label: string }[] };
      }[]
    >([]),
    [events, setEvents] = useState<Event[]>([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [pending, setPending] = useState<z.infer<typeof delegationInvite>>(),
    [reason, setReason] = useState("");
  const dialog = useRef<HTMLDialogElement>(null),
    trigger = useRef<HTMLElement | null>(null),
    inviteKey = useRef(crypto.randomUUID()),
    requestPayload = useRef("");
  useEffect(() => {
    let prior: string | null | undefined;
    const refresh = () => {
      const next = currentAccount()?.id ?? null;
      if (prior !== next) {
        setItems([]);
        setSelected(undefined);
        setDraft(undefined);
        setEvents([]);
        setError("");
        setNotice("");
        prior = next;
      }
      setActor(next);
    };
    refresh();
    window.addEventListener(sessionChanged, refresh);
    return () => window.removeEventListener(sessionChanged, refresh);
  }, []);
  const qs = shopId ? "?shopId=" + shopId : "";
  const loadSeq = useRef(0),
    openSeq = useRef(0);
  async function load() {
    const seq = ++loadSeq.current;
    setLoading(true);
    try {
      const received = incoming || !shopId;
      const nextItems = await api<Grant[]>(
        "/delegations" + (received ? "?incoming=1" : qs),
      );
      if (seq !== loadSeq.current) return;
      setItems(nextItems);
      if (shopId && !received) {
        const nextDrafts = await workspaceRequest<
          { id: string; status: string; data: { name: string } }[]
        >("/drafts" + qs);
        if (seq !== loadSeq.current) return;
        setDrafts(nextDrafts);
      }
      setError("");
    } catch (e) {
      if (seq !== loadSeq.current) return;
      setError((e as Error).message);
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }
  async function open(g: Grant) {
    const seq = ++openSeq.current;
    setSelected(g);
    setDraft(undefined);
    setEvents([]);
    setError("");
    try {
      if (g.ownerId === actor) {
        const nextEvents = await api<Event[]>(`/delegations/${g.id}/events`);
        if (seq !== openSeq.current) return;
        setEvents(nextEvents);
      } else if (g.status === "active") {
        const v = await api<{ draft: Draft; categories: typeof categories }>(
          `/delegations/${g.id}/draft`,
        );
        if (seq !== openSeq.current) return;
        setDraft(v.draft);
        setCategories(v.categories);
      }
    } catch (e) {
      if (seq !== openSeq.current) return;
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    if (!actor) return;
    let activeEffect = true;
    void load();
    const id = new URLSearchParams(location.search).get("invite");
    if (id)
      void api<Grant>("/delegations/" + encodeURIComponent(id))
        .then((g) => {
          if (activeEffect) void open(g);
        })
        .catch((e) => {
          if (activeEffect) setError(e.message);
        });
    return () => {
      activeEffect = false;
    };
  }, [actor, incoming, shopId]);
  async function run(work: () => Promise<unknown>, success: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      setNotice(success);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function confirmInvite(form: HTMLFormElement) {
    const f = new FormData(form),
      raw = {
        requestKey: inviteKey.current,
        draftId: String(f.get("draft")),
        email: String(f.get("email")),
        permission: String(f.get("permission")),
        days: Number(f.get("days")),
      },
      parsed = delegationInvite.safeParse(raw);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      form.querySelector<HTMLInputElement>("input")?.focus();
      return;
    }
    const canonical = JSON.stringify({ ...parsed.data, requestKey: undefined });
    if (requestPayload.current && requestPayload.current !== canonical)
      inviteKey.current = crypto.randomUUID();
    requestPayload.current = canonical;
    setPending({ ...parsed.data, requestKey: inviteKey.current });
    trigger.current = document.activeElement as HTMLElement;
    dialog.current?.showModal();
  }
  if (actor === undefined) return <p role="status">Đang kiểm tra tài khoản…</p>;
  if (!actor)
    return (
      <section className="lam-workspace">
        <h1>Hỗ trợ nháp sản phẩm</h1>
        <p>Đăng nhập đúng email được mời để tiếp tục.</p>
        <a
          className="cta"
          href={
            "/account?view=signin&next=" +
            encodeURIComponent(location.pathname + location.search)
          }
        >
          Đăng nhập
        </a>
      </section>
    );
  const editable =
    selected?.permission === "edit" && selected.status === "active";
  return (
    <section className="lam-workspace cuong-tools" key={actor}>
      <header>
        <h1>Ủy quyền hỗ trợ nháp</h1>
        <p>
          Lời mời hết hạn sau 24 giờ. Quyền chỉ áp dụng cho một nháp, trong 1, 7
          hoặc 30 ngày từ khi nhận.
        </p>
        <p>
          Người hỗ trợ không được gửi duyệt, đăng bán, cấp lại quyền, xem đơn
          hàng hoặc tài chính.
        </p>
      </header>
      <nav className="review-actions">
        <button
          onClick={() => {
            setIncoming(false);
            setSelected(undefined);
            setDraft(undefined);
          }}
          disabled={!shopId}
          aria-pressed={!incoming && !!shopId}
        >
          Lời mời của gian hàng
        </button>
        <button
          onClick={() => {
            setIncoming(true);
            setSelected(undefined);
            setDraft(undefined);
          }}
          aria-pressed={incoming || !shopId}
        >
          Được mời hỗ trợ
        </button>
        <a href="/support">Phiếu hỗ trợ và tiến độ</a>
        <a href="/account?view=accessibility">Trung tâm trợ năng</a>
      </nav>
      {error && (
        <div role="alert" className="review-card">
          <p>{error}</p>
          <button onClick={() => void load()}>Tải lại danh sách</button>
          <p>
            Nội dung đang sửa được giữ nguyên. Nếu phiên bản thay đổi, mở lại
            nháp để đối chiếu trước khi lưu.
          </p>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      {shopId && !incoming && (
        <form
          className="review-card"
          onSubmit={(e) => {
            e.preventDefault();
            confirmInvite(e.currentTarget);
          }}
        >
          <h2>Mời người hỗ trợ</h2>
          <label>
            Nháp được giao
            <select name="draft" aria-label="Nháp được giao" required>
              <option value="">Chọn một nháp</option>
              {drafts
                .filter((d) => ["draft", "needs_info"].includes(d.status))
                .map((d) => (
                  <option value={d.id} key={d.id}>
                    {d.data.name || "Nháp chưa có tên"}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Email người nhận
            <input name="email" type="email" maxLength={254} required />
          </label>
          <label>
            Phạm vi
            <select name="permission" aria-label="Phạm vi">
              <option value="view">Chỉ xem nháp</option>
              <option value="edit">Xem và chỉnh sửa nháp</option>
            </select>
          </label>
          <label>
            Thời hạn sau khi nhận
            <select name="days" aria-label="Thời hạn sau khi nhận">
              <option value="1">1 ngày</option>
              <option value="7">7 ngày</option>
              <option value="30">30 ngày</option>
            </select>
          </label>
          <button disabled={busy}>Xem lại lời mời</button>
          <p>
            Thông báo trong enab và liên kết chia sẻ; chưa gửi email nghiệp vụ.
          </p>
        </form>
      )}
      <dialog
        ref={dialog}
        onClose={() => trigger.current?.focus()}
        aria-labelledby="delegation-confirm"
        className="review-card"
      >
        <h2 id="delegation-confirm">Xác nhận phạm vi hỗ trợ</h2>
        <p>{pending?.email}</p>
        <p>
          Nháp:{" "}
          {drafts.find((d) => d.id === pending?.draftId)?.data.name ||
            pending?.draftId}
        </p>
        <p>
          {pending?.permission === "edit" ? "Xem và sửa" : "Chỉ xem"} ·{" "}
          {pending?.days} ngày từ khi nhận · nhận trong 24 giờ
        </p>
        <div className="review-actions">
          <button autoFocus onClick={() => dialog.current?.close()}>
            Quay lại
          </button>
          <button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const g = await api<Grant>("/delegations", {
                  method: "POST",
                  body: JSON.stringify(pending),
                });
                inviteKey.current = crypto.randomUUID();
                requestPayload.current = "";
                dialog.current?.close();
                await open(g);
              }, "Đã tạo lời mời. Có thể sao chép liên kết bên dưới.")
            }
          >
            Tạo lời mời
          </button>
        </div>
      </dialog>
      {loading ? (
        <p role="status">Đang tải lời mời…</p>
      ) : !items.length ? (
        <div className="review-card">
          <h2>Chưa có lời mời</h2>
          <p>Lời mời đúng email tài khoản sẽ xuất hiện tại đây.</p>
        </div>
      ) : (
        <ul className="cuong-list">
          {items.map((g) => (
            <li key={g.id}>
              <button onClick={() => void open(g)}>
                {g.title || "Nháp chưa có tên"} · {g.shopName} ·{" "}
                {labels[g.status] ?? g.status}
              </button>
            </li>
          ))}
        </ul>
      )}
      {selected && (
        <section className="review-card">
          <h2>{selected.title || "Nháp sản phẩm"}</h2>
          <p>
            {selected.shopName} · {selected.email}
          </p>
          <p>
            {labels[selected.status]} ·{" "}
            {selected.permission === "edit" ? "Xem và sửa" : "Chỉ xem"}
          </p>
          <p>
            Nhận trước: {time(selected.inviteUntil)}
            {selected.status !== "pending" &&
              " · Hết quyền: " + time(selected.expiresAt)}
          </p>
          <div className="review-actions">
            {selected.ownerId === actor ? (
              <>
                <button
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(
                        location.origin +
                          "/seller?section=helper&incoming=1&invite=" +
                          selected.id,
                      )
                      .then(() => setNotice("Đã sao chép liên kết."))
                      .catch(() =>
                        setError(
                          "Không sao chép được. Hãy dùng liên kết bên dưới.",
                        ),
                      )
                  }
                >
                  Sao chép liên kết
                </button>
                <a
                  href={
                    "/seller?section=helper&incoming=1&invite=" + selected.id
                  }
                >
                  Liên kết lời mời
                </a>
              </>
            ) : selected.status === "pending" ? (
              <button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const g = await api<Grant>(
                      `/delegations/${selected.id}/accept`,
                      { method: "POST" },
                    );
                    await open(g);
                  }, "Đã nhận lời mời; thời hạn không gia hạn khi bấm lại.")
                }
              >
                Nhận lời mời bằng tài khoản này
              </button>
            ) : selected.status === "active" ? (
              <button onClick={() => void open(selected)}>
                Tải nháp mới nhất
              </button>
            ) : null}
          </div>
          {selected.ownerId === actor &&
            ["pending", "active"].includes(selected.status) && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    const g = await api<Grant>(
                      `/delegations/${selected.id}/revoke`,
                      { method: "POST", body: JSON.stringify({ reason }) },
                    );
                    await open(g);
                  }, "Đã thu hồi. Lần lưu tiếp theo ở tab đang mở cũng bị chặn.");
                }}
              >
                <label>
                  Lý do thu hồi
                  <input
                    required
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <button disabled={busy}>Thu hồi quyền</button>
              </form>
            )}
          {events.length > 0 && (
            <details>
              <summary>Nhật ký người thực hiện và thay đổi</summary>
              {events.map((e) => (
                <article key={e.id}>
                  <p>
                    {time(e.created_at)} · {e.kind} · {e.actor_id}
                  </p>
                  <pre>{JSON.stringify(e.details, null, 2)}</pre>
                </article>
              ))}
            </details>
          )}
        </section>
      )}
      <article className="review-card">
        <h2>Hỗ trợ đăng bán và đóng gói</h2>
        <p>Chưa có đối tác hoặc lịch phục vụ được công bố.</p>
        <a href="/support">Gửi yêu cầu tư vấn và theo dõi phản hồi</a>
      </article>
      {draft && selected && (
        <form
          className="review-card"
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = delegationSave.safeParse({
              revision: draft.revision,
              data: draft.data,
            });
            if (!parsed.success) {
              setError(parsed.error.issues[0].message);
              return;
            }
            void run(async () => {
              const v = await api<{ revision: number }>(
                `/delegations/${selected.id}/draft`,
                { method: "PATCH", body: JSON.stringify(parsed.data) },
              );
              setDraft({ ...draft, revision: v.revision });
            }, "Đã lưu nháp. Chủ shop phải rà soát lại trước khi gửi duyệt.");
          }}
        >
          <h2>
            {editable ? "Chỉnh sửa nháp được giao" : "Xem nháp được giao"}
          </h2>
          <p>
            Phiên bản {draft.revision}. Thay đổi ở đây không làm đổi sản phẩm
            đang bán.
          </p>
          <fieldset disabled={!editable || busy}>
            <legend>Thông tin sản phẩm</legend>
            {(["name", "description", "alt", "sku", "origin"] as const).map(
              (k) => (
                <label key={k}>
                  {
                    {
                      name: "Tên sản phẩm",
                      description: "Mô tả",
                      alt: "Mô tả ảnh",
                      sku: "Mã SKU",
                      origin: "Nguồn gốc",
                    }[k]
                  }
                  <textarea
                    aria-label={
                      {
                        name: "Tên sản phẩm",
                        description: "Mô tả",
                        alt: "Mô tả ảnh",
                        sku: "Mã SKU",
                        origin: "Nguồn gốc",
                      }[k]
                    }
                    value={draft.data[k]}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        data: { ...draft.data, [k]: e.target.value },
                      })
                    }
                  />
                </label>
              ),
            )}
            <label>
              Danh mục
              <select
                value={draft.data.category}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    data: { ...draft.data, category: e.target.value },
                  })
                }
              >
                <option value="">Chọn danh mục</option>
                {categories.map((g) => (
                  <option key={g.name}>{g.name}</option>
                ))}
              </select>
            </label>
            {(
              categories.find((c) => c.name === draft.data.category)?.rules
                .attributes ?? []
            ).map((a) => (
              <label key={a.key}>
                {a.label}
                <input
                  value={draft.data.attributes[a.key] ?? ""}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      data: {
                        ...draft.data,
                        attributes: {
                          ...draft.data.attributes,
                          [a.key]: e.target.value,
                        },
                      },
                    })
                  }
                />
              </label>
            ))}
            {(["price", "stock", "madeToOrderCapacity"] as const).map((k) => (
              <label key={k}>
                {
                  {
                    price: "Giá (VND)",
                    stock: "Tồn kho dự kiến",
                    madeToOrderCapacity: "Năng lực làm theo đơn",
                  }[k]
                }
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={draft.data[k]}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      data: { ...draft.data, [k]: Number(e.target.value) },
                    })
                  }
                />
              </label>
            ))}
            <label>
              Ảnh sản phẩm (JPEG/PNG/WebP tối đa 2 MB)
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  if (f.size > 2097152) {
                    setError("Ảnh tối đa 2 MB.");
                    return;
                  }
                  void run(async () => {
                    const content = await new Promise<string>((ok, bad) => {
                      const reader = new FileReader();
                      reader.onload = () => ok(String(reader.result));
                      reader.onerror = bad;
                      reader.readAsDataURL(f);
                    });
                    const v = await api<{ image: string }>(
                      `/delegations/${selected.id}/image`,
                      {
                        method: "POST",
                        body: JSON.stringify({ filename: f.name, content }),
                      },
                    );
                    setDraft({
                      ...draft,
                      data: { ...draft.data, image: v.image },
                    });
                  }, "Đã tải ảnh. Lưu nháp để gắn ảnh.");
                }}
              />
            </label>
          </fieldset>
          {draft.data.image && (
            <WorkspaceImage
              src={draft.data.image}
              alt={draft.data.alt || "Ảnh sản phẩm"}
              className="review-image"
            />
          )}
          {editable && <button disabled={busy}>Lưu nháp</button>}
        </form>
      )}
    </section>
  );
}
