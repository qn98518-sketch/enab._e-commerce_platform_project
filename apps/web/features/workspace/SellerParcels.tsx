"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import FilePicker from "@/features/seller/FilePicker";
import { useEffect, useRef, useState } from "react";
import { parcelInput, parcelProofInput } from "@enab/shared/seller-tools";
import { sellerToolsRequest as api } from "./api";
import "./workspace.css";
type Proof = {
  id: string;
  order_id: string;
  shipment_id: string | null;
  event: string;
  restock: boolean;
  reference: string;
  note: string;
  occurred_at: string;
  status: string;
  applied: boolean;
  decision_reason: string | null;
  file_name: string;
  order_no?: string;
  shop_name?: string;
  tracking?: string;
};
type Parcel = {
  id: string;
  carrier: string;
  tracking: string;
  status: string;
  failure_reason: string | null;
  handover_ref: string | null;
  handed_over_at: string | null;
  estimated_at: string | null;
  items: { itemId: string; quantity: number }[];
};
type Data = {
  order: { id: string; status: string };
  lines: {
    id: string;
    name: string;
    sku: string;
    quantity: number;
    packed: number;
  }[];
  parcels: Parcel[];
  events: {
    id: string;
    shipment_id: string;
    status: string;
    reason: string;
    occurred_at: string;
  }[];
  proofs: Proof[];
  canPack: boolean;
  canHandover: boolean;
  pickup: { available: boolean; reason: string };
};
const status: Record<string, string> = {
  packed: "Đã đóng gói",
  shipping: "Đang giao",
  delivered: "Đã giao",
  failed: "Giao thất bại",
  returned: "Đã hoàn kiện",
  handover: "Bàn giao vận chuyển",
  submitted: "Chờ đối soát",
  recorded: "Đã ghi nhận bàn giao",
  approved: "Đã duyệt",
  rejected: "Từ chối",
};
const time = (s: string) => new Date(s).toLocaleString("vi-VN");
async function download(f: Proof) {
  const b = await api<Blob>(`/shipments/proofs/${f.id}/file`),
    u = URL.createObjectURL(b),
    a = document.createElement("a");
  a.href = u;
  a.download = f.file_name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 3000);
}
export function SellerParcels({
  orderId,
  reload,
}: {
  orderId: string;
  reload: () => void;
}) {
  const ui = useTranslation();
  const [data, setData] = useState<Data>(),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [pulse, setPulse] = useState(0),
    [event, setEvent] = useState("delivered");
  const key = useRef(crypto.randomUUID()),
    proofKey = useRef(crypto.randomUUID()),
    lastPack = useRef(""),
    lastProof = useRef("");
  useEffect(() => {
    let live = true;
    void api<Data>(`/orders/${orderId}/logistics`)
      .then((v) => {
        if (live) {
          setData(v);
          setError("");
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [orderId, pulse]);
  async function run(work: () => Promise<unknown>, msg: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
      setNotice(msg);
      setPulse((x) => x + 1);
      reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="lam-workspace cuong-tools">
      <h3>Kiện hàng và tiến độ vận chuyển</h3>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!data ? (
        <p role="status">Đang tải kiện hàng…</p>
      ) : (
        <>
          <p>
            {data.pickup.reason} Bạn có thể ghi nhận vận đơn và bàn giao thủ
            công có chứng từ.
          </p>
          {!data.parcels.length ? (
            <p>
              Chưa đóng gói. Tạo kiện sau khi xác nhận và chuyển đơn sang Đang
              chuẩn bị.
            </p>
          ) : (
            data.parcels.map((p) => (
              <article className="review-card" key={p.id}>
                <h4>
                  {p.carrier} · {p.tracking}
                </h4>
                <p>{status[p.status] ?? p.status}</p>
                {p.handover_ref && (
                  <p>
                    Bàn giao: {p.handover_ref} ·{" "}
                    {p.handed_over_at && time(p.handed_over_at)}
                  </p>
                )}
                <p>
                  {ui("Dự kiến:")}{" "}
                  {p.estimated_at
                    ? time(p.estimated_at)
                    : "Chưa có cập nhật từ vận hành"}
                </p>
                {p.failure_reason && <p>Ngoại lệ: {p.failure_reason}</p>}
                {p.items.map((i) => (
                  <p key={i.itemId}>
                    {data.lines.find((l) => l.id === i.itemId)?.name ??
                      i.itemId}{" "}
                    × {i.quantity}
                  </p>
                ))}
                <details>
                  <summary>Lịch sử kiện</summary>
                  {data.events
                    .filter((e) => e.shipment_id === p.id)
                    .map((e) => (
                      <p key={e.id}>
                        {time(e.occurred_at)} · {status[e.status] ?? e.status} ·{" "}
                        {e.reason}
                      </p>
                    ))}
                </details>
              </article>
            ))
          )}
          {data.canPack && (
            <form
              className="review-card"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  raw = {
                    carrier: String(f.get("carrier")),
                    tracking: String(f.get("tracking")),
                    items: data.lines
                      .map((l) => ({
                        itemId: l.id,
                        quantity: Number(f.get(l.id)),
                      }))
                      .filter((l) => l.quantity > 0),
                  };
                const fingerprint = JSON.stringify(raw);
                if (lastPack.current && lastPack.current !== fingerprint)
                  key.current = crypto.randomUUID();
                lastPack.current = fingerprint;
                const v = parcelInput.safeParse({
                  ...raw,
                  requestKey: key.current,
                });
                if (!v.success) {
                  setError(v.error.issues[0].message);
                  return;
                }
                void run(async () => {
                  await api(`/orders/${orderId}/parcels`, {
                    method: "POST",
                    body: JSON.stringify(v.data),
                  });
                  key.current = crypto.randomUUID();
                  lastPack.current = "";
                }, "Đã ghi kiện; chưa trừ tồn cho đến khi bàn giao đủ đơn.");
              }}
            >
              <h4>Đóng gói một kiện</h4>
              <label>
                Đơn vị vận chuyển thực tế
                <input name="carrier" maxLength={100} required />
              </label>
              <label>
                Mã vận đơn / mã kiện
                <input name="tracking" maxLength={100} required />
              </label>
              {data.lines.map((l) => (
                <label key={l.id}>
                  {l.sku} · {l.name} · Còn {l.quantity - l.packed} để đóng gói
                  <input
                    name={l.id}
                    type="number"
                    step="1"
                    min="0"
                    max={l.quantity - l.packed}
                    defaultValue={0}
                  />
                </label>
              ))}
              <button disabled={busy}>Ghi kiện hàng</button>
            </form>
          )}
          {["processing", "shipping", "failed_delivery"].includes(
            data.order.status,
          ) && (
            <form
              className="review-card"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  file = f.get("file") as File;
                if (!file?.size || file.size > 2097152) {
                  setError("Chọn chứng từ ảnh/PDF tối đa 2 MB.");
                  return;
                }
                void run(
                  async () => {
                    const content = await new Promise<string>((ok, bad) => {
                        const r = new FileReader();
                        r.onload = () => ok(String(r.result));
                        r.onerror = bad;
                        r.readAsDataURL(file);
                      }),
                      selectedEvent = data.canHandover ? "handover" : event,
                      raw = {
                        event: selectedEvent,
                        ...(selectedEvent === "handover"
                          ? {}
                          : { shipmentId: String(f.get("shipment")) }),
                        restock:
                          selectedEvent === "returned" &&
                          f.get("restock") === "on",
                        reference: String(f.get("reference")),
                        note: String(f.get("note")),
                        occurredAt: new Date(
                          String(f.get("occurredAt")),
                        ).toISOString(),
                        attachment: { filename: file.name, content },
                      };
                    const fingerprint = JSON.stringify(raw);
                    if (lastProof.current && lastProof.current !== fingerprint)
                      proofKey.current = crypto.randomUUID();
                    lastProof.current = fingerprint;
                    const v = parcelProofInput.safeParse({
                      ...raw,
                      requestKey: proofKey.current,
                    });
                    if (!v.success) throw Error(v.error.issues[0].message);
                    await api(`/orders/${orderId}/parcel-proofs`, {
                      method: "POST",
                      body: JSON.stringify(v.data),
                    });
                    proofKey.current = crypto.randomUUID();
                    lastProof.current = "";
                  },
                  data.canHandover
                    ? "Đã ghi bàn giao đủ các kiện của đơn."
                    : "Đã gửi chứng từ để đối soát độc lập.",
                );
              }}
            >
              <h4>
                {data.canHandover
                  ? "Bàn giao toàn bộ kiện của đơn"
                  : "Gửi sự kiện giao / hoàn có chứng từ"}
              </h4>
              {data.order.status === "processing" && !data.canHandover ? (
                <p>
                  Đóng gói đủ số lượng mọi dòng trước khi ghi nhận bàn giao.
                </p>
              ) : (
                <>
                  {!data.canHandover && (
                    <>
                      <label>
                        Kiện hàng
                        <select name="shipment" required>
                          <option value="">Chọn kiện</option>
                          {data.parcels.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.tracking} · {status[p.status]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Sự kiện
                        <select
                          value={event}
                          onChange={(e) => setEvent(e.target.value)}
                        >
                          <option value="delivered">Đã giao kiện</option>
                          <option value="failed">{ui("Giao thất bại")}</option>
                          <option value="shipping">Đang giao lại</option>
                          <option value="returned">Đã hoàn kiện về kho</option>
                        </select>
                      </label>
                      {event === "returned" && (
                        <label>
                          <input name="restock" type="checkbox" />
                          Đã kiểm đủ hàng, đủ điều kiện bán lại; đề nghị nhập
                          lại tồn theo chứng từ
                        </label>
                      )}
                    </>
                  )}
                  <label>
                    Tham chiếu biên bản
                    <input name="reference" required maxLength={150} />
                  </label>
                  <label>
                    Thời điểm thực tế trên biên bản
                    <input name="occurredAt" type="datetime-local" required />
                  </label>
                  <label>
                    Nội dung / nguyên nhân / kết quả kiểm hàng
                    <textarea
                      name="note"
                      required
                      minLength={3}
                      maxLength={2000}
                    />
                  </label>
                  <label>
                    Chứng từ riêng tư
                    <FilePicker
                      name="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      required
                    />
                  </label>
                  <button disabled={busy}>
                    {data.canHandover
                      ? "Ghi nhận bàn giao các kiện"
                      : ui("Gửi chứng từ để đối soát")}
                  </button>
                </>
              )}
            </form>
          )}
          <details>
            <summary>Chứng từ và kết quả xử lý ({data.proofs.length})</summary>
            {data.proofs.map((f) => (
              <article className="review-card" key={f.id}>
                <p>
                  {status[f.event]} · {f.reference} · {status[f.status]}
                </p>
                <p>
                  {f.note} · {f.decision_reason}
                </p>
                {f.status === "approved" && !f.applied && (
                  <p>Sự kiện đến muộn, không làm lùi trạng thái.</p>
                )}
                <button
                  onClick={() =>
                    void download(f).catch((e) => setError(e.message))
                  }
                >
                  {ui("Tải chứng từ")}
                </button>
              </article>
            ))}
          </details>
          <p>
            Giao hàng không đồng nghĩa đã thu COD. Kiện hoàn chỉ nhập lại tồn
            sau khi chứng từ kiểm hàng được người độc lập duyệt.
          </p>
        </>
      )}
    </section>
  );
}
export function ShipmentReview() {
  const ui = useTranslation();
  const [offset, setOffset] = useState(0),
    [pulse, setPulse] = useState(0),
    [data, setData] = useState<{
      items: (Proof & {
        order_no: string;
        shop_name: string;
        tracking: string;
      })[];
      hasMore: boolean;
    }>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void api<typeof data>("/shipments/review?offset=" + offset)
      .then((v) => {
        if (live) setData(v);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [offset, pulse]);
  return (
    <section className="lam-workspace cuong-tools">
      <h2>Đối soát sự kiện theo từng kiện</h2>
      {error && <p role="alert">{error}</p>}
      {!data && !error ? (
        <p role="status">Đang tải chứng từ…</p>
      ) : data && !data.items.length ? (
        <p>Không có chứng từ kiện hàng cần bạn đối soát.</p>
      ) : (
        data?.items.map((f) => (
          <form
            className="review-card"
            key={f.id}
            onSubmit={(e) => {
              e.preventDefault();
              if (busy) return;
              const v = new FormData(e.currentTarget);
              setBusy(true);
              setError("");
              void api("/shipments/proofs/" + f.id + "/decision", {
                method: "POST",
                body: JSON.stringify({
                  decision: String(v.get("decision")),
                  reason: String(v.get("reason")),
                }),
              })
                .then(() => setPulse((x) => x + 1))
                .catch((e) => setError(e.message))
                .finally(() => setBusy(false));
            }}
          >
            <h3>
              {f.shop_name} · EN-{f.order_no} · {f.tracking}
            </h3>
            <p>
              {status[f.event]} · {time(f.occurred_at)} · {f.reference}
            </p>
            <p>{f.note}</p>
            {f.restock && (
              <p>
                Đề nghị nhập lại tồn. Cần xác nhận chứng từ kiểm hàng đủ điều
                kiện bán lại.
              </p>
            )}
            <button
              type="button"
              onClick={() => void download(f).catch((e) => setError(e.message))}
            >
              {ui("Tải chứng từ riêng tư")}
            </button>
            <label>
              {ui("Quyết định")}
              <select name="decision">
                <option value="rejected">Từ chối / cần bổ sung</option>
                <option value="approved">Duyệt sau khi đối chiếu</option>
              </select>
            </label>
            <label>
              {ui("Căn cứ quyết định")}
              <textarea required minLength={3} maxLength={2000} name="reason" />
            </label>
            <button disabled={busy}>{ui("Ghi quyết định")}</button>
          </form>
        ))
      )}
      <div className="review-actions">
        <button
          disabled={!offset}
          onClick={() => setOffset(Math.max(0, offset - 25))}
        >
          {ui("Trang trước")}
        </button>
        <button
          disabled={!data?.hasMore}
          onClick={() => setOffset(offset + 25)}
        >
          {ui("Trang sau")}
        </button>
        <button
          onClick={() => {
            setError("");
            setPulse((x) => x + 1);
          }}
        >
          {ui("Tải lại")}
        </button>
      </div>
    </section>
  );
}
