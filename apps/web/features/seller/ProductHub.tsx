"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import FilePicker from "./FilePicker";
import { useState, useRef, type ReactNode } from "react";
import {
  Boxes,
  Box,
  Clock3,
  FilePenLine,
  Plus,
  Search,
  X,
  ImagePlus,
  ArrowUp,
  Trash2,
} from "lucide-react";
import { money, normalize } from "@/features/catalog/model";
import { sellerHref } from "./sellerHubModel";
import { useMarket } from "@/features/marketplace/MarketplacePrimitives";
import WorkspaceImage from "@/features/workspace/WorkspaceImage";
import type {
  ServerDraft,
  ProductData,
  Submission,
  SellerProduct,
} from "@/features/workspace/SellerManagement";
import s from "./ProductHub.module.css";

export type Photo = { image: string; alt: string };
export type Variant = {
  sku: string;
  variant: string;
  unit?: string;
  price: number;
  stock: number;
  madeToOrderCapacity: number;
};
export type LiveSku = {
  sku: string;
  stock: number;
  held: number;
  price: number;
  variant?: string;
  active: boolean;
  productId: string;
  capacity: number;
  offer?: { status: string; price: number; moq: number; enabled: boolean };
};
const tabs = {
  list: "Tất cả sản phẩm",
  draft: "Bản nháp & xét duyệt",
  offers: "Sản phẩm đa kênh",
  masters: "Sản phẩm & biến thể",
  images: "Ảnh sản phẩm",
  history: "Lịch sử duyệt",
  preview: "Xem trước công khai",
};
type Tab = keyof typeof tabs;
const labels: Record<string, string> = {
  draft: "Bản nháp",
  pending: "Chờ duyệt",
  submitted: "Chờ duyệt",
  approved: "Đã duyệt",
  archived: "Đã lưu trữ",
  rejected: "Từ chối",
  needs_info: "Cần sửa",
  live: "Đang bán",
  off: "Ngừng bán",
  hidden: "Đã ẩn",
};
function pill(status: string) {
  return <StatusPill status={status} />;
}
function StatusPill({status}:{status:string}) {
  const ui = useTranslation();
  return (
    <span className={s.pill} data-state={status}>
      {ui(labels[status] ?? status)}
    </span>
  );
}
function photos(data: Partial<ProductData>) {
  return data.image
    ? [{ image: data.image, alt: data.alt ?? "" }, ...(data.gallery ?? [])]
    : [];
}
function variants(d: ProductData) {
  return [d, ...(d.variants ?? [])];
}
function title(d: Partial<ProductData>, code = d.sku) {
  return <ProductTitle d={d} code={code}/>;
}
function ProductTitle({d,code}:{d:Partial<ProductData>;code?:string}){
  const ui=useTranslation();
  return (
    <div className={s.item}>
      {d.image ? (
        <WorkspaceImage src={d.image} alt={d.alt ?? ""} />
      ) : (
        <Box size={24} />
      )}
      <div>
        <strong>{ui(d.name || "Chưa đặt tên")}</strong>
        <small>{code || ui("Chưa có SKU")}</small>
      </div>
    </div>
  );
}
function table(headers: string[], rows: ReactNode[][]) {
  return <ProductTable headers={headers} rows={rows}/>;
}
function ProductTable({headers,rows}:{headers:string[];rows:ReactNode[][]}) {
  const ui = useTranslation();
  return rows.length ? (
    <div
      className={s.scroll}
      tabIndex={0}
      role="region"
      aria-label={headers.map(ui).join(", ")}
    >
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{ui(h)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td data-label={ui(headers[j])} key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className={s.empty}>{ui("Không có sản phẩm phù hợp.")}</p>
  );
}
export function ProductSummary({ data }: { data: Partial<ProductData> }) {
  const ui = useTranslation();
  return (
    <>
      {data.variant && (
        <p>
          {ui("Biến thể chính ·")} {data.variant} {data.unit}
        </p>
      )}
      {data.variants?.length
        ? table(
            ["SKU", "Biến thể", "Giá B2C", "Tồn khai báo", "Công suất/tháng"],
            data.variants.map((v) => [
              v.sku,
              v.variant,
              money(v.price),
              v.stock,
              v.madeToOrderCapacity + " " + (v.unit || ""),
            ]),
          )
        : null}
      {data.gallery?.length ? (
        <div className={s.gallery}>
          {data.gallery.map((p) => (
            <figure key={p.image}>
              <WorkspaceImage src={p.image} alt={p.alt} />
              <figcaption>{p.alt}</figcaption>
            </figure>
          ))}
        </div>
      ) : null}
    </>
  );
}
type Detail = { name: string; content: ReactNode };
export default function ProductHub({
  shopId,
  drafts,
  submissions,
  published,
  add,
  edit,
  toggle,
  notice,
  paused,
}: {
  shopId: string;
  drafts: ServerDraft[];
  submissions: Submission[];
  published: SellerProduct[];
  add: () => void;
  edit: (d: ServerDraft, step?: number) => void;
  toggle: (id: string, on: boolean) => Promise<void>;
  notice: string;
  paused: boolean;
}) {
  const ui = useTranslation();
  const [tab, setTab] = useState<Tab>("list"),
    [q, search] = useState(""),
    [filter, select] = useState(""),
    [detail, setDetail] = useState<Detail>(),
    [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { products } = useMarket();
  const activeIds=new Set(published.filter(row=>row.active).map(x=>x.draft_id));
  const publicItems = products.filter(
    (p) =>
      p.shopId === shopId &&
      !drafts.some(d=>!activeIds.has(d.id)&&d.skus?.some(k=>k.productId===p.id)) &&
      !p.discontinued &&
      p.shopStatus !== "suspended" &&
      !paused,
  );
  const live = (d: ServerDraft) => published.find((x) => x.draft_id === d.id);
  const stage = (d: ServerDraft) =>
    d.status === "approved"
      ? live(d)?.active
        ? "live"
        : "off"
      : d.status || "draft";
  const match = (...values: (string | undefined)[]) =>
    normalize(values.join(" ")).includes(normalize(q.trim()));
  const rows = drafts.flatMap((d) =>
    variants(d.data).map((v) => ({
      d,
      v,
      k: d.skus?.find((k) => k.sku === v.sku),
    })),
  );
  const visible = rows.filter(
    ({ d, v }) =>
      (!filter || filter === stage(d)) &&
      match(d.data.name, v.sku, v.variant, live(d)?.product.name) &&
      (tab !== "draft" ||
        ["draft", "needs_info", "submitted", "rejected"].includes(stage(d))),
  );
  const groups = drafts.filter((d) => visible.some((x) => x.d.id === d.id));
  function show(name: string, content: ReactNode) {
    setDetail({ name, content });
    dialog.current?.showModal();
  }
  function view(
    d: ServerDraft,
    data: Partial<ProductData> = d.data,
    reason = d.reason,
  ) {
    show(
      data.name || "Chi tiết sản phẩm",
      <>
        <small>Product ID · {d.id}</small>
        {title(data)}
        <p>
          {ui(data.category ?? "")} · {data.price==null?ui("Chưa ghi nhận giá"):money(data.price)}
        </p>
        <p>{ui(data.description ?? "")}</p>
        {data.origin && <p>{ui("Nguồn gốc ·")} {ui(data.origin)}</p>}
        <p>
          {ui("Tồn khai báo ·")} {data.stock ?? "—"} {ui("· Công suất/tháng ·")}{" "}
          {data.madeToOrderCapacity ?? "—"}
        </p>
        {reason && <p>{ui("Phản hồi duyệt ·")} {reason}</p>}
        <ProductSummary data={data} />
      </>,
    );
  }
  function manage(d: ServerDraft) {
    show(
      "Biến thể · " + (d.data.name || "Bản nháp"),
      <>
        <small>Product ID · {d.id}</small>
        {table(
          ["SKU", "Biến thể", "Giá", "Khả dụng", "Đã giữ"],
          variants(d.data).map((v) => {
            const k = d.skus?.find((x) => x.sku === v.sku);
            return [
              v.sku,
              v.variant || "Mặc định",
              money(v.price),
              k ? k.stock - k.held : v.stock,
              k?.held ?? 0,
            ];
          }),
        )}
        <button
          className={s.primary}
          disabled={d.status === "submitted"}
          onClick={() => edit(d, 3)}
        >
          {ui("Thêm hoặc sửa SKU")}
        </button>
      </>,
    );
  }
  const history = [
    ...drafts
      .filter((d) => d.status === "draft")
      .map((d) => ({
        id: d.id,
        draft_id: d.id,
        snapshot: d.data,
        version: d.version,
        status: "draft",
        updated_at: d.updated_at,
        decision_reason: d.reason,
      })),
    ...submissions.map(h=>{
      const current=drafts.find(d=>d.id===h.draft_id);
      if(h.status!=="approved"||!current)return h;
      const old=published.find(row=>row.draft_id===h.draft_id);
      return {...h,snapshot:{...(current.status==="approved"?current.data:old?.product),...h.snapshot}};
    }),
  ]
    .filter(
      (h) =>
        drafts.some((d) => d.id === h.draft_id) &&
        match(h.snapshot.name, h.snapshot.sku, h.decision_reason) &&
        (!filter || h.status === filter),
    )
    .sort(
      (a, b) => Date.parse(b.updated_at || "") - Date.parse(a.updated_at || ""),
    );
  const stats = [
    [Boxes, "Sản phẩm chung", drafts.length],
    [Box, "SKU", rows.filter((r) => r.v.sku).length],
    [
      Clock3,
      "Chờ duyệt",
      drafts.filter((d) => d.status === "submitted").length,
    ],
    [
      FilePenLine,
      "Bản nháp",
      drafts.filter((d) => d.status === "draft").length,
    ],
  ] as const;
  const options =
    tab === "history"
      ? ["draft", "pending", "needs_info", "rejected", "approved", "archived"]
      : [
          "draft",
          "submitted",
          "needs_info",
          "rejected",
          ...(tab === "draft" ? [] : ["live", "off"]),
        ];
  return (
    <section className={s.root}>
      <header>
        <div>
          <h1>{ui("Quản lý sản phẩm")}</h1>
          <p>{ui("Quản lý thông tin chung, biến thể SKU và trạng thái xét duyệt.")}</p>
        </div>
        <button className={s.primary} onClick={add}>
          <Plus size={18} />
          {ui("Thêm sản phẩm")}
        </button>
      </header>
      <nav aria-label={ui("Quản lý sản phẩm")}>
        {(Object.keys(tabs) as Tab[]).map((t) => (
          <button
            key={t}
            aria-current={t === tab ? "page" : undefined}
            onClick={() => {
              setTab(t);
              select("");
              search("");
            }}
          >
            {ui(tabs[t])}
          </button>
        ))}
      </nav>
      {notice && <p role="status">{ui(notice)}</p>}
      {(tab === "list" || tab === "draft") && (
        <div className={s.stats}>
          {stats.map(([Icon, name, count]) => (
            <article key={name}>
              <div>
                <span>{ui(name)}</span>
                <strong>{count}</strong>
              </div>
              <Icon size={23} />
            </article>
          ))}
        </div>
      )}
      <section className={s.panel}>
        <header>
          <h2>{tab === "list" ? ui("Danh sách sản phẩm / SKU") : ui(tabs[tab])}</h2>
          <div className={s.actions}>
            <label className={s.search}>
              <Search size={17} />
              <input
                type="search"
                aria-label={ui("Tìm theo tên hoặc SKU")}
                placeholder={ui("Tìm theo tên hoặc SKU")}
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            {tab !== "preview" && (
              <select
                aria-label={ui("Lọc trạng thái")}
                value={filter}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">{ui("Tất cả trạng thái")}</option>
                {options.map((o) => (
                  <option key={o} value={o}>
                    {ui(labels[o])}
                  </option>
                ))}
              </select>
            )}
          </div>
        </header>
        {(tab === "list" || tab === "draft") &&
          table(
            [
              "Sản phẩm / SKU",
              "Biến thể",
              "Giá B2C",
              "Khả dụng",
              "Trạng thái",
              "Thao tác",
            ],
            visible.map(({ d, v, k }) => [
              title(d.data, v.sku),
              v.variant || "Mặc định",
              money(v.price),
              k ? k.stock - k.held : v.stock,
              <>
                {pill(stage(d))}
                {live(d) && d.status !== "approved" && (
                  <small>
                    {live(d)?.active ? ui("Bản cũ đang bán") : ui("Bản cũ ngừng bán")}
                  </small>
                )}
              </>,
              <div className={s.actions}>
                <button onClick={() => view(d)}>{ui("Chi tiết")}</button>
                <button
                  disabled={d.status === "submitted"}
                  onClick={() => edit(d, 1)}
                >
                  {ui("Sửa")}
                </button>
                <button onClick={() => manage(d)}>{ui("Biến thể")}</button>
              </div>,
            ]),
          )}
        {tab === "masters" &&
          table(
            [
              "Sản phẩm chung",
              "Product ID",
              "Số SKU",
              "Tồn khả dụng",
              "Thao tác",
            ],
            groups.map((d) => [
              title(d.data),
              <small>{d.id}</small>,
              variants(d.data).filter((v) => v.sku).length,
              d.skus?.reduce((n, k) => n + k.stock - k.held, 0) ?? 0,
              <button onClick={() => manage(d)}>{ui("Quản lý biến thể")}</button>,
            ]),
          )}
        {tab === "offers" && (
          <>
            <p>{ui("B2C và B2B dùng chung mã SKU, có giá và điều kiện bán riêng.")}</p>
            {table(
              [
                "Sản phẩm / SKU",
                "Marketplace · B2C",
                "Business · B2B",
                "Thao tác",
              ],
              visible.map(({ d, v, k }) => {
                const liveRow = live(d),
                  o = k?.offer;
                return [
                  title(d.data, v.sku),
                  k && liveRow ? (
                    <>
                      {money(k.price)}{" "}
                      {pill(
                        liveRow.active && k.active && !paused ? "live" : "off",
                      )}
                    </>
                  ) : (
                    pill(stage(d))
                  ),
                  o ? (
                    <>
                      {pill(
                        o.status === "approved"
                          ? o.enabled
                            ? "live"
                            : "off"
                          : o.status,
                      )}
                      <small>
                        {money(o.price)} {ui("· Tối thiểu")} {o.moq}
                      </small>
                    </>
                  ) : (
                    "Chưa mở B2B"
                  ),
                  <div className={s.actions}>
                    <button onClick={() => view(d)}>{ui("Chi tiết")}</button>
                    {liveRow && (
                      <button
                        disabled={busy}
                        onClick={async () => {
                          if (
                            !confirm(
                              (liveRow.active ? "Ngừng bán" : "Mở bán lại") +
                                " tất cả SKU của sản phẩm này?",
                            )
                          )
                            return;
                          setBusy(true);
                          try {
                            await toggle(d.id, !liveRow.active);
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        {liveRow.active ? ui("Ngừng bán") : ui("Mở bán lại")}
                      </button>
                    )}
                  </div>,
                ];
              }),
            )}
            <a href={sellerHref(shopId, "business")}>{ui("Quản lý Business B2B →")}</a>
          </>
        )}
        {tab === "history" &&
          table(
            [
              "Sản phẩm / SKU",
              "Phiên bản",
              "Trạng thái",
              "Ngày cập nhật",
              "Lý do",
              "Chi tiết",
            ],
            history.map((h) => [
              title(h.snapshot),
              h.version ?? "—",
              pill(h.status),
              h.updated_at
                ? new Date(h.updated_at).toLocaleString("vi-VN")
                : "—",
              h.decision_reason || "—",
              <button
                onClick={() =>
                  view(
                    drafts.find((d) => d.id === h.draft_id)!,
                    h.snapshot,
                    h.decision_reason,
                  )
                }
              >
                {ui("Xem phiên bản")}
              </button>,
            ]),
          )}
        {tab === "images" && (
          <div className={s.cards}>
            {groups.map((d) => (
              <article key={d.id}>
                {d.data.image ? (
                  <WorkspaceImage src={d.data.image} alt={d.data.alt} />
                ) : (
                  <ImagePlus />
                )}
                <strong>{d.data.name || ui("Chưa đặt tên")}</strong>
                <small>
                  {d.data.sku} · {photos(d.data).length} {ui("ảnh")}
                </small>
                <p>{ui("Ảnh chính ·")} {d.data.alt || ui("Chưa có mô tả")}</p>
                <button
                  disabled={d.status === "submitted"}
                  onClick={() => edit(d, 2)}
                >
                  {ui("Quản lý ảnh")}
                </button>
              </article>
            ))}
            {!groups.length && <p>{ui("Không có sản phẩm phù hợp.")}</p>}
          </div>
        )}
        {tab === "preview" && (
          <>
            <p>
              {ui("Chỉ hiển thị phiên bản đã duyệt và đang mở bán trên Marketplace.")}
            </p>
            <div className={s.cards}>
              {publicItems
                .filter((p) => match(p.name, p.code, p.variant))
                .map((p) => (
                  <article key={p.id}>
                    <img src={p.image} alt={p.alt || p.name} />
                    <strong>{ui(p.name)}</strong>
                    <small>
                      {p.code} · {p.variant}
                    </small>
                    <b>{money(p.price)}</b>
                    <a
                      target="_blank"
                      rel="noopener noreferrer"
                      href={"/product/" + encodeURIComponent(p.id)}
                    >
                      {ui("Xem phiên bản ↗")}
                    </a>
                  </article>
                ))}
              {!publicItems.some((p) => match(p.name, p.code, p.variant)) && (
                <p>{ui("Chưa có sản phẩm phù hợp đang bán.")}</p>
              )}
            </div>
          </>
        )}
      </section>
      <dialog onClose={()=>setDetail(undefined)} ref={dialog} aria-labelledby="product-info">
        <header>
          <h2 id="product-info">{ui(detail?.name ?? "")}</h2>
          <button aria-label={ui("Đóng")} onClick={() => dialog.current?.close()}>
            <X size={18} />
          </button>
        </header>
        {detail?.content}
      </dialog>
    </section>
  );
}
type Props = {
  data: ProductData;
  update: (patch: Partial<ProductData>) => void;
  busy: boolean;
};
export function GalleryEditor({
  data,
  update,
  busy,
  upload,
}: Props & { upload: (file?: File) => void }) {
  const ui = useTranslation();
  const all = photos(data);
  function change(list: Photo[]) {
    const [main, ...gallery] = list;
    update({ image: main?.image ?? "", alt: main?.alt ?? "", gallery });
  }
  function move(i: number, j: number) {
    const list = [...all];
    list.splice(j, 0, ...list.splice(i, 1));
    change(list);
  }
  return (
    <div className={s.gallery}>
      {all.map((p, i) => (
        <figure key={p.image}>
          <WorkspaceImage src={p.image} alt={p.alt || ui("Ảnh sản phẩm")} />
          <label>
            {i ? ui("Ảnh") + " " + (i + 1) : ui("Ảnh chính")} {ui("· Mô tả ảnh")}
            <input
              required
              maxLength={500}
              value={p.alt}
              onChange={(e) =>
                change(
                  all.map((x, j) =>
                    j === i ? { ...x, alt: e.target.value } : x,
                  ),
                )
              }
            />
          </label>
          <div className={s.actions}>
            {i > 0 && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => move(i, 0)}
                >
                  {ui("Đặt ảnh chính")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp size={15} />
                  {ui("Lên trước")}
                </button>
              </>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => change(all.filter((_, j) => i !== j))}
            >
              <Trash2 size={15} />
              {ui("Xóa")}
            </button>
          </div>
        </figure>
      ))}
      <label>
        {ui("Thêm ảnh · JPG, PNG hoặc WebP, tối đa 2 MB mỗi ảnh")}
        <FilePicker
          accept="image/jpeg,image/png,image/webp"
          disabled={busy || all.length >= 12}
          onChange={(e) => {
            upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <small>{all.length}{ui("/12 ảnh · Ảnh đầu tiên là ảnh chính.")}</small>
      </label>
    </div>
  );
}
export function VariantEditor({
  data,
  update,
  busy,
  skus,
  stock,
}: Props & { skus: LiveSku[]; stock: (sku: string, qty: number) => void }) {
  const ui = useTranslation();
  const extra = data.variants ?? [];
  const set = (i: number, patch: Partial<Variant>) =>
    update({
      variants: extra.map((x, j) => (i === j ? { ...x, ...patch } : x)),
    });
  return (
    <div className={s.variants}>
      <label>
        {ui("Biến thể chính")}
        <input
          maxLength={120}
          placeholder={ui("VD: Màu nâu, cỡ M")}
          value={data.variant ?? ""}
          onChange={(e) => update({ variant: e.target.value })}
        />
      </label>
      <label>
        {ui("Đơn vị tính")}
        <input
          maxLength={40}
          placeholder={ui("Chiếc")}
          value={data.unit ?? ""}
          onChange={(e) => update({ unit: e.target.value })}
        />
      </label>
      {extra.map((v, i) => {
        const existing = skus.find((k) => k.sku === v.sku && k.sku!==data.sku && extra.findIndex(x=>x.sku===v.sku)===i);
        return (
          <fieldset key={i}>
            <legend>{ui("Biến thể")} {i + 2}</legend>
            <label>
              {ui("Mã SKU")}
              <input
                required
                readOnly={!!existing}
                maxLength={80}
                value={v.sku}
                onChange={(e) => set(i, { sku: e.target.value })}
              />
            </label>
            <label>
              {ui("Màu / kích cỡ")}
              <input
                required
                maxLength={120}
                value={v.variant}
                onChange={(e) => set(i, { variant: e.target.value })}
              />
            </label>
            <label>
              {ui("Đơn vị tính")}
              <input
                maxLength={40}
                value={v.unit ?? ""}
                onChange={(e) => set(i, { unit: e.target.value })}
              />
            </label>
            {(
              [
                ["price", "Giá B2C"],
                ["stock", "Tồn thực tế"],
                ["madeToOrderCapacity", "Công suất / tháng"],
              ] as const
            ).map(([field, name]) => (
              <label key={field}>
                {ui(name)}
                <input
                  type="number"
                  min={field === "price" ? 1000 : 0}
                  value={v[field]}
                  onChange={(e) => set(i, { [field]: Number(e.target.value) })}
                />
              </label>
            ))}
            {existing ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => stock(v.sku, v.stock)}
              >
                {ui("Cập nhật tồn · Đang giữ")} {existing.held}
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  update({ variants: extra.filter((_, j) => i !== j) })
                }
              >
                {ui("Bỏ biến thể nháp")}
              </button>
            )}
          </fieldset>
        );
      })}
      <button
        type="button"
        className="cta outline"
        disabled={extra.length >= 49 || busy}
        onClick={() =>
          update({
            variants: [
              ...extra,
              {
                sku: "",
                variant: "",
                unit: data.unit ?? "",
                price: data.price,
                stock: 0,
                madeToOrderCapacity: 0,
              },
            ],
          })
        }
      >
        {ui("+ Thêm SKU")}
      </button>
      <small>
        {ui("SKU đã duyệt không thể đổi mã. Cập nhật tồn riêng cho từng SKU đang bán.")}
      </small>
    </div>
  );
}
