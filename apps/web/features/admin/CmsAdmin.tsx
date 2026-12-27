"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { cmsKinds, cmsChannels, type CmsRecord } from "@enab/shared/cms";
import { gateway, type Product } from "@/features/catalog/model";
import type { AdminScreen } from "@enab/shared/admin";
import { cmsRequest } from "./api";
import styles from "./admin.module.css";
const kinds: Record<string, string> = {
  banner: "Banner",
  story: "Câu chuyện",
  collection: "Bộ sưu tập",
  need: "Nội dung Business",
};
const statuses: Record<string, string> = {
  draft: "Bản nháp",
  submitted: "Chờ duyệt",
  needs_info: "Cần bổ sung",
  approved: "Đã duyệt",
  published: "Đã duyệt đăng",
  hidden: "Đang ẩn",
  rejected: "Từ chối",
};
const slots: Record<string, string> = {
  "homepage-hero": "Banner trang chủ",
  collection: "Bộ sưu tập",
  story: "Câu chuyện",
  "business-info": "Thông tin Business",
  "featured-shops": "Gian hàng nổi bật",
};
const source: Record<
  string,
  { kind?: string; channel?: string; slot?: string }
> = {
  banners: { kind: "banner" },
  stories: { kind: "story" },
  collections: { kind: "collection" },
  "b2b-cms": { kind: "need", channel: "business" },
  "featured-stores": { kind: "collection", slot: "featured-shops" },
};
const dateInput = (s: string | null | undefined) => {
  if (!s) return "";
  const d = new Date(s);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
export default function CmsAdmin({
  screen,
  canManage,
}: {
  screen: AdminScreen;
  canManage: boolean;
}) {
  const conf = source[screen.id] ?? {},
    [items, setItems] = useState<CmsRecord[]>([]),
    [total, setTotal] = useState(0),
    [isNewVersion, setIsNewVersion] = useState(false),
    [page, setPage] = useState(1),
    [q, setQ] = useState(""),
    [status, setStatus] = useState(""),
    [retry, setRetry] = useState(0),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [entry, setEntry] = useState<CmsRecord | null | undefined>(),
    [kind, setKind] = useState(conf.kind ?? "banner"),
    [channel, setChannel] = useState(conf.channel ?? "marketplace"),
    [slot, setSlot] = useState(conf.slot ?? "homepage-hero"),
    [subjectQuery, setSubjectQuery] = useState(""),
    [subjects, setSubjects] = useState<
      { id: string; name: string; email: string }[]
    >([]),
    [subjectId, setSubjectId] = useState(""),
    [skuIds, setSkuIds] = useState<string[]>([]),
    [shopIds, setShopIds] = useState<string[]>([]),
    [products, setProducts] = useState<Product[]>([]),
    [action, setAction] = useState(""),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [history, setHistory] = useState<
      { revision: number; reason: string; created_at: string }[]
    >([]);
  const dialog = useRef<HTMLDialogElement>(null),
    request = useRef({ input: "", key: "" });
  useEffect(() => {
    const ac = new AbortController();
    const t = setTimeout(() => {
      setLoading(true);
      setError("");
      void cmsRequest<{ items: CmsRecord[]; total: number }>(
        "/entries?" +
          new URLSearchParams({ q, status, page: String(page), ...conf }),
        { signal: ac.signal },
      )
        .then((v) => {
          if (!ac.signal.aborted) {
            setItems(v.items);
            setTotal(v.total);
          }
        })
        .catch((e) => {
          if (!ac.signal.aborted) {
            setItems([]);
            setError(e.message);
          }
        })
        .finally(() => {
          if (!ac.signal.aborted) setLoading(false);
        });
    }, q ? 250 : 0);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [screen.id, q, status, page, retry]);
  useEffect(() => {
    if (entry === undefined) {
      dialog.current?.close();
      return;
    }
    dialog.current?.showModal();
    const ac = new AbortController();
    void gateway
      .list()
      .then((v) => {
        if (!ac.signal.aborted) setProducts(v);
      })
      .catch(() => {});
    if (entry && !isNewVersion)
      void cmsRequest<typeof history>("/entries/" + entry.id + "/history", {
        signal: ac.signal,
      })
        .then((v) => {
          if (!ac.signal.aborted) setHistory(v);
        })
        .catch((e) => {
          if (!ac.signal.aborted) setError(e.message);
        });
    return () => ac.abort();
  }, [entry, isNewVersion]);
  useEffect(() => {
    if (entry === undefined || subjectQuery.trim().length < 3) return;
    const ac = new AbortController();
    const t = setTimeout(
      () =>
        void cmsRequest<typeof subjects>(
          "/subjects?" + new URLSearchParams({ q: subjectQuery }),
          { signal: ac.signal },
        )
          .then((v) => {
            if (!ac.signal.aborted) setSubjects(v);
          })
          .catch((e) => {
            if (!ac.signal.aborted) setError(e.message);
          }),
      300,
    );
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [subjectQuery, entry]);
  const editable =
    canManage &&
    (!entry || ["draft", "needs_info", "rejected"].includes(entry.status));
  const [mobile, setMobile] = useState(false);
  const [draft, setDraft] = useState({ title: "", summary: "", body: "" });

  function open(r: CmsRecord | null) {
    setMobile(false);
    setDraft({ title: r?.title ?? "", summary: r?.data.summary ?? "", body: r?.body ?? "" });
    request.current = { input: "", key: "" };
    setError("");
    setIsNewVersion(false);
    setEntry(r);
    setKind(r?.kind ?? conf.kind ?? "banner");
    setChannel(r?.channel ?? conf.channel ?? "marketplace");
    setSlot(
      r?.data.slot ??
        conf.slot ??
        (r?.kind === "story" ? "story" : "homepage-hero"),
    );
    setSubjectId(r?.subjectId ?? "");
    setSkuIds(r?.data.skuIds ?? []);
    setShopIds(r?.data.shopIds ?? []);
    setAction("");
    setReason("");
    setHistory([]);
    setSubjectQuery("");
    setSubjects([]);
  }
  function nonce(input: unknown) {
    const s = JSON.stringify(input);
    if (s !== request.current.input)
      request.current = { input: s, key: crypto.randomUUID() };
    return request.current.key;
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !editable) return;
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget),
      value = (key: string) => String(f.get(key) ?? "").trim(),
      at = (key: string) =>
        value(key) ? new Date(value(key)).toISOString() : null;
    const input = {
      kind,
      channel,
      slug: value("slug"),
      title: value("title"),
      body: value("body"),
      subjectId: kind === "story" ? subjectId || null : null,
      publishAt: at("publishAt"),
      endsAt: at("endsAt"),
      data: {
        summary: value("summary"),
        image: value("image"),
        alt: value("alt"),
        href: value("href"),
        buttonLabel: value("buttonLabel"),
        eyebrow: value("eyebrow"),
        slot,
        position: Number(value("position") || 0),
        skuIds,
        shopIds,
        sourceLabel: value("sourceLabel"),
        sourceUrl: value("sourceUrl"),
        imageCredit: value("imageCredit"),
      },
      ...(entry && !isNewVersion ? { revision: entry.revision } : {}),
    };
    try {
      await cmsRequest(
        "/entries" + (entry && !isNewVersion ? "/" + entry.id : ""),
        {
          method: entry && !isNewVersion ? "PATCH" : "POST",
          body: JSON.stringify({ ...input, requestKey: nonce(input) }),
        },
      );
      setEntry(undefined);
      setRetry((x) => x + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function decide(e: FormEvent) {
    e.preventDefault();
    if (!entry || busy) return;
    setBusy(true);
    setError("");
    const input = { action, reason, revision: entry.revision };
    try {
      await cmsRequest("/entries/" + entry.id + "/decision", {
        method: "POST",
        body: JSON.stringify({
          ...input,
          requestKey: nonce({ id: entry.id, ...input }),
        }),
      });
      window.dispatchEvent(new Event("enab:cms-published"));
      setEntry(undefined);
      setRetry((x) => x + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const selectedShops = new Map(
    products.filter((p) => p.shopId).map((p) => [p.shopId!, p.shop]),
  );
  const transitions: Record<string, string[]> = {
    draft: ["submit"],
    needs_info: ["submit"],
    submitted: ["approve", "supplement", "reject"],
    approved: ["publish"],
    published: ["hide"],
    hidden: ["publish"],
  };
  const actionLabels: Record<string, string> = {
    submit: "Gửi duyệt",
    approve: "Duyệt nội dung",
    supplement: "Yêu cầu bổ sung",
    reject: "Từ chối",
    publish: "Công bố theo lịch",
    hide: "Ẩn nội dung",
  };
  return (
    <>
      <section className={styles.card}>
        <div className={styles.filters}>
          <label className={styles.field}>
            Tìm nội dung
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label className={styles.field}>
            Trạng thái
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả</option>
              {Object.entries(statuses).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => {
              setQ("");
              setStatus("");
              setPage(1);
            }}
          >
            Xóa bộ lọc
          </button>
          {canManage && (
            <button onClick={() => open(null)}>Tạo phiên bản nội dung</button>
          )}
        </div>
      </section>
      {error && entry === undefined && (
        <p role="alert" className={styles.notice}>
          {error}
          <button onClick={() => setRetry((x) => x + 1)}>Thử lại</button>
        </p>
      )}
      <section className={styles.card} aria-busy={loading}>
        <div className={styles.tableTitle}>
          <h2>{screen.title}</h2>
          <span>{total} phiên bản</span>
        </div>
        {loading ? (
          <p role="status">Đang tải nội dung…</p>
        ) : items.length ? (
          <div
            className={styles.tableScroll}
            role="region"
            aria-label="Phiên bản nội dung"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">Nội dung</th>
                  <th scope="col">Kênh / vị trí</th>
                  <th scope="col">Phiên bản</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Lịch bắt đầu</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      {r.title}
                      <small>
                        <br />
                        {r.slug}
                      </small>
                    </td>
                    <td>
                      {r.channel}
                      <br />
                      {slots[r.data.slot]}
                    </td>
                    <td>{r.version}</td>
                    <td>
                      <span className={styles.badge} data-status={r.status}>
                        {r.status === "published" &&
                        r.publishedAt &&
                        Date.parse(r.publishedAt) > Date.now()
                          ? "Đã lập lịch"
                          : statuses[r.status]}
                      </span>
                    </td>
                    <td>
                      {r.publishedAt
                        ? new Date(r.publishedAt).toLocaleString("vi-VN")
                        : "Khi công bố"}
                    </td>
                    <td>
                      <button onClick={() => open(r)}>Chi tiết</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={styles.empty}>
            <h3>Chưa có phiên bản phù hợp</h3>
            <p>
              Nội dung mới được lưu ở nháp và chỉ hiển thị sau khi duyệt, đến
              lịch và đủ đồng thuận.
            </p>
          </div>
        )}
        <nav className={styles.pagination} aria-label="Phân trang nội dung">
          <span>
            Trang {page} / {Math.max(1, Math.ceil(total / 12))}
          </span>
          <button
            aria-label="Trang trước"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => p - 1)}
          >
            <ArrowLeft size={18} />
          </button>
          <button
            aria-label="Trang sau"
            disabled={page * 12 >= total || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            <ArrowRight size={18} />
          </button>
        </nav>
      </section>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="cms-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
          else setEntry(undefined);
        }}
        onClose={() => setEntry(undefined)}
      >
        <div className={styles.dialogHead}>
          <h2 id="cms-title">
            {entry ? "Phiên bản " + entry.version : "Soạn nội dung mới"}
          </h2>
          <button
            disabled={busy}
            aria-label="Đóng nội dung CMS"
            onClick={() => setEntry(undefined)}
          >
            <X />
          </button>
        </div>
        {error && (
          <p role="alert" className={styles.notice}>
            {error}
          </p>
        )}
        {entry !== undefined && (
          <>
            <form
              onInput={({ target }) => {
                if ((target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)
                  && ["title", "summary", "body"].includes(target.name)) {
                  const { name, value } = target;
                  setDraft(previous => ({ ...previous, [name]: value }));
                }
              }}
              onSubmit={(e) => void save(e)}
              key={(entry?.id ?? "new") + "-" + isNewVersion}
            >
              <fieldset
                disabled={!editable || busy}
                className={styles.editorFields}
              >
                <label className={styles.field}>
                  Loại nội dung
                  <select
                    value={kind}
                    disabled={!!entry || !!conf.kind}
                    onChange={(e) => {
                      setKind(e.target.value);
                      setSlot(
                        e.target.value === "story"
                          ? "story"
                          : e.target.value === "collection"
                            ? "collection"
                            : e.target.value === "need"
                              ? "business-info"
                              : "homepage-hero",
                      );
                    }}
                  >
                    {cmsKinds.map((k) => (
                      <option key={k} value={k}>
                        {kinds[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  Kênh hiển thị
                  <select
                    value={channel}
                    disabled={!!entry || !!conf.channel}
                    onChange={(e) => setChannel(e.target.value)}
                  >
                    {cmsChannels.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  Tiêu đề
                  <input
                    name="title"
                    required
                    maxLength={200}
                    defaultValue={entry?.title ?? ""}
                  />
                </label>
                <label className={styles.field}>
                  Mã đường dẫn
                  <input
                    name="slug"
                    required
                    pattern="[a-z0-9][a-z0-9-]{0,79}"
                    readOnly={!!entry}
                    defaultValue={entry?.slug ?? ""}
                  />
                </label>
                <label className={styles.field}>
                  Vị trí hiển thị
                  <select
                    value={slot}
                    onChange={(e) => setSlot(e.target.value)}
                  >
                    {Object.entries(slots).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.field}>
                  Thứ tự
                  <input
                    name="position"
                    type="number"
                    required
                    min={0}
                    max={10000}
                    defaultValue={entry?.data.position ?? 0}
                  />
                </label>
                <label className={styles.field}>
                  Mô tả ngắn
                  <textarea
                    name="summary"
                    maxLength={1000}
                    defaultValue={entry?.data.summary ?? ""}
                  />
                </label>
                <label className={styles.field}>
                  Nội dung
                  <textarea
                    name="body"
                    maxLength={30000}
                    defaultValue={entry?.body ?? ""}
                  />
                </label>
                <label className={styles.field}>
                  Tiêu đề nhấn mạnh
                  <input
                    name="eyebrow"
                    maxLength={120}
                    defaultValue={entry?.data.eyebrow ?? ""}
                  />
                </label>
                <label className={styles.field}>
                  Đường dẫn ảnh công khai
                  <input
                    name="image"
                    required={kind === "banner"}
                    defaultValue={entry?.data.image ?? ""}
                  />
                </label>
                <label className={styles.field}>
                  Mô tả thay thế ảnh
                  <input
                    name="alt"
                    maxLength={500}
                    defaultValue={entry?.data.alt ?? ""}
                  />
                </label>
                <label className={styles.field}>
                  Liên kết điều hướng
                  <input
                    name="href"
                    required={kind === "banner"}
                    defaultValue={entry?.data.href ?? ""}
                  />
                </label>
                <label className={styles.field}>
                  Nhãn nút điều hướng
                  <input
                    name="buttonLabel"
                    required={kind === "banner"}
                    maxLength={80}
                    defaultValue={entry?.data.buttonLabel ?? ""}
                  />
                </label>
                <label className={styles.field}>
                  Bắt đầu hiển thị
                  <input
                    name="publishAt"
                    type="datetime-local"
                    defaultValue={dateInput(entry?.publishedAt)}
                  />
                </label>
                <label className={styles.field}>
                  Kết thúc (để trống nếu không ấn định)
                  <input
                    name="endsAt"
                    type="datetime-local"
                    defaultValue={dateInput(entry?.endsAt)}
                  />
                </label>
                <label className={styles.field}>
                  Tên nguồn tham khảo
                  <input
                    name="sourceLabel"
                    defaultValue={entry?.data.sourceLabel ?? ""}
                  />
                </label>
                <label className={styles.field}>
                  Liên kết nguồn
                  <input
                    name="sourceUrl"
                    defaultValue={entry?.data.sourceUrl ?? ""}
                  />
                </label>
                <label className={styles.field}>
                  Chú thích / quyền sử dụng ảnh
                  <input
                    name="imageCredit"
                    defaultValue={entry?.data.imageCredit ?? ""}
                  />
                </label>
                {kind === "story" && (
                  <>
                    <label className={styles.field}>
                      Tìm chủ thể câu chuyện
                      <input
                        type="search"
                        value={subjectQuery}
                        onChange={(e) => setSubjectQuery(e.target.value)}
                        placeholder="Tên hoặc email (ít nhất 3 ký tự)"
                      />
                    </label>
                    <label className={styles.field}>
                      Chủ thể cần đồng thuận
                      <select
                        required
                        value={subjectId}
                        onChange={(e) => setSubjectId(e.target.value)}
                      >
                        <option value="">Chọn chủ thể</option>
                        {subjectId &&
                          !subjects.some((s) => s.id === subjectId) && (
                            <option value={subjectId}>
                              Chủ thể hiện tại · {subjectId}
                            </option>
                          )}
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} · {s.email}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                {kind === "collection" && (
                  <fieldset className={styles.attributeList}>
                    <legend>
                      {slot === "featured-shops"
                        ? "Gian hàng được chọn"
                        : "SKU trong bộ sưu tập"}
                    </legend>
                    {slot === "featured-shops"
                      ? [...selectedShops.entries()].map(([id, name]) => (
                          <label className={styles.checkbox} key={id}>
                            <input
                              type="checkbox"
                              checked={shopIds.includes(id)}
                              onChange={(e) =>
                                setShopIds((old) =>
                                  e.target.checked
                                    ? [...old, id]
                                    : old.filter((x) => x !== id),
                                )
                              }
                            />
                            {name}
                          </label>
                        ))
                      : products
                          .filter((p) => p.skuId)
                          .map((p) => (
                            <label className={styles.checkbox} key={p.skuId}>
                              <input
                                type="checkbox"
                                checked={skuIds.includes(p.skuId!)}
                                onChange={(e) =>
                                  setSkuIds((old) =>
                                    e.target.checked
                                      ? [...old, p.skuId!]
                                      : old.filter((x) => x !== p.skuId),
                                  )
                                }
                              />
                              {p.name} · {p.skuId ?? p.id}
                            </label>
                          ))}
                  </fieldset>
                )}
                {editable && (
                  <button className="cta" disabled={busy}>
                    {busy ? "Đang lưu…" : "Lưu bản nháp"}
                  </button>
                )}
              </fieldset>
            </form>
            <section className={styles.command}>
              <h3>Xem trước nội dung</h3>
              <button type="button" aria-pressed={mobile} onClick={() => setMobile(!mobile)}>
                Chế độ điện thoại
              </button>
              <p>Văn bản đang nhập và ảnh đã lưu. Đây là bản xem trước trong quản trị.</p>
              <article style={{ maxWidth: mobile ? 375 : "100%", overflowWrap: "anywhere" }}>
                  {entry?.data.image && (
                    <img
                      className={styles.previewImage}
                      src={entry.data.image}
                      alt={entry.data.alt}
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <h4>{draft.title}</h4>
                  <p>{draft.summary}</p>
                  <p style={{ whiteSpace: "pre-line" }}>{draft.body}</p>
              </article>
                  {entry?.kind === "story" && (
                    <a href={"/content/consent?id=" + entry.id}>
                      Trang đọc và quản lý đồng thuận của chủ thể
                    </a>
                  )}
                </section>
            {entry && (
              <>
                {canManage &&
                  !isNewVersion &&
                  ["published", "hidden", "approved", "rejected"].includes(
                    entry.status,
                  ) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        request.current = { input: "", key: "" };
                        setIsNewVersion(true);
                        setEntry({
                          ...entry,
                          status: "draft",
                          revision: 0,
                          publishedAt: null,
                          endsAt: null,
                        });
                        setHistory([]);
                      }}
                    >
                      Tạo bản sửa mới từ phiên bản này
                    </button>
                  )}
                {canManage &&
                  !isNewVersion &&
                  (transitions[entry.status] ?? []).length > 0 && (
                    <form
                      className={styles.command}
                      onSubmit={(e) => void decide(e)}
                    >
                      <h3>Xét duyệt và lịch công bố</h3>
                      <label className={styles.field}>
                        Thao tác
                        <select
                          required
                          value={action}
                          onChange={(e) => setAction(e.target.value)}
                        >
                          <option value="">Chọn thao tác</option>
                          {(transitions[entry.status] ?? []).map((a) => (
                            <option key={a} value={a}>
                              {actionLabels[a]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={styles.field}>
                        Lý do
                        <textarea
                          required
                          minLength={10}
                          maxLength={1000}
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                        />
                      </label>
                      <button className="cta" disabled={busy}>
                        {busy ? "Đang xử lý…" : "Xác nhận"}
                      </button>
                    </form>
                  )}
                <details className={styles.command}>
                  <summary>Lịch sử phiên bản này</summary>
                  {history.map((h) => (
                    <p key={h.revision}>
                      Lần {h.revision} ·{" "}
                      {new Date(h.created_at).toLocaleString("vi-VN")} ·{" "}
                      {h.reason}
                    </p>
                  ))}
                </details>
              </>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
