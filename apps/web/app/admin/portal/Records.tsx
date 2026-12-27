import { showRelatedScreens } from "@/features/admin/presentation";
import { useState, useEffect, useRef } from "react";
import { request, type Screen } from "./transport";
import {
  ReviewDetails,
  ReviewFields,
  reviewReason,
  type RecordRow as Row,
} from "./ReviewDetails";
const tone = (v: string) =>
  /Từ chối|thu hồi|Revoked|Suspended|Tạm khóa|vi phạm/.test(v)
    ? "danger"
    : /Chờ|Cần|Mới|Cảnh báo|Restricted/.test(v)
      ? "warn"
      : /Đang xử lý|Đang học|Đang phát|Pilot|Đang giao|Đã lên lịch/.test(v)
        ? "info"
        : /Bản nháp|Đang ẩn|Đã đóng|Tạm dừng/.test(v)
          ? "neutral"
          : "";
const pending = (r: Row) =>
  /Chờ|Cần|submitted|pending/i.test(r.values.at(-1) || "");
function download(s: Screen, rows: Row[]) {
  const csv = [s.labels, ...rows.map((r) => r.values)]
    .map((row) =>
      row
        .map(
          (v) =>
            '"' + v.replace(/^(\s*[=+@-])/, "'$1").replaceAll('"', '""') + '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = s.id + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export default function Records({
  screen: s,
  group,
  screens,
  refresh,
}: {
  screen: Screen;
  group?: string;
  screens: Screen[];
  refresh: () => Promise<void>;
}) {
  const [rows, setRows] = useState<Row[]>([]),
    [search, find] = useState(""),
    [status, filter] = useState(""),
    [page, move] = useState(0),
    [selected, select] = useState<Row>(),
    [action, choose] = useState(""),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const path = "rows/" + s.id;
  useEffect(() => {
    request(path)
      .then(setRows)
      .catch(() => fail("Không thể tải dữ liệu. Kiểm tra phiên đăng nhập."));
  }, [path]);
  const filtered = rows.filter(
    (r) =>
      (!status ||
        (status === "*pending*" ? pending(r) : r.values.at(-1) === status)) &&
      r.values.join(" ").toLowerCase().includes(search.toLowerCase()),
  );
  const related = screens.filter((other) => s.related.includes(other.id));
  const count = rows.filter(pending).length;
  function open(row?: Row) {
    select(row);
    choose(row ? "" : "create");
    fail("");
    dialog.current?.querySelector("form")?.reset();
    dialog.current?.querySelector(".modal-body")?.scrollTo(0, 0);
    dialog.current?.showModal();
  }

  const currentStatus = selected?.values.at(-1) || "";
  const actions = s.actions.filter((a) => a.from.includes(currentStatus));
  const decision = actions.find((a) => a.key === action);
  const details = !!selected && !action;
  const title = details
    ? s.title + " · " + selected.values[0]
    : decision?.label || "Tạo mới · " + s.title;
  const close = () => {
    if (!busy) dialog.current?.close();
  };
  function step(next: string) {
    fail("");
    choose(next);
    requestAnimationFrame(() => {
      const box = dialog.current;
      if (!box?.open) return;
      box.querySelector(".modal-body")?.scrollTo(0, 0);
      box
        .querySelector<HTMLButtonElement>(".icon-btn")
        ?.focus({ preventScroll: true });
    });
  }
  return (
    <>
      <div className="crumb">
        <a href="#dashboard">Tổng quan</a> › {group} › {s.title}
      </div>
      <div className="page-head">
        <div>
          <h1>{s.title}</h1>
          <p>{s.desc}</p>
        </div>
        <div className="actions">
          {s.id !== "permissions" && (
            <button className="btn secondary" onClick={() => download(s, filtered)}>
              Xuất CSV
            </button>
          )}
          {s.create && (
            <button className="btn" onClick={() => open()}>
              + Tạo mới
            </button>
          )}
        </div>
      </div>
      {s.warning && <p className="notice warning">{s.warning}</p>}
      <div className="grid g3" style={{ marginBottom: 16 }}>
        {[
          ["Tổng bản ghi", rows.length, "Tất cả trạng thái"],
          ["Cần xử lý", count, "Chờ duyệt / bổ sung / xử lý"],
          [
            "Trạng thái khác",
            rows.length - count,
            "Đã xử lý, đang hoạt động...",
          ],
        ].map(([l, n, t]) => (
          <div key={l} className="card kpi" style={{ minHeight: 100 }}>
            <div className="kpi-label">{l}</div>
            <div className="kpi-value">{n}</div>
            <div className="kpi-sub">{t}</div>
          </div>
        ))}
      </div>
      {error && !dialog.current?.open && <p role="alert">{error}</p>}
      <section className="card">
        <div className="toolbar">
          <input
            className="search-field"
            aria-label="Tìm kiếm"
            placeholder="⌕  Tìm theo mã, tên hoặc thông tin..."
            value={search}
            onChange={(e) => {
              find(e.target.value);
              move(0);
            }}
          />
          <select
            aria-label="Trạng thái"
            value={status}
            onChange={(e) => {
              filter(e.target.value);
              move(0);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="*pending*">Cần xử lý (tất cả)</option>
            {Array.from(new Set(rows.map((r) => r.values.at(-1)))).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <button
            className="btn ghost"
            onClick={() => {
              filter("");
              find("");
              move(0);
            }}
          >
            Đặt lại
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {s.labels.map((l) => (
                  <th key={l}>{l}</th>
                ))}
                <th className="right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(page * 10, page * 10 + 10).map((r) => (
                <tr key={r.source + r.id}>
                  {r.values.map((v, i) => (
                    <td key={i} className={i === 0 ? "id-cell" : ""}>
                      {i === r.values.length - 1 ? (
                        <span className={"pill " + tone(v)}>{v}</span>
                      ) : i === 1 ? (
                        <strong>{v}</strong>
                      ) : (
                        v
                      )}
                    </td>
                  ))}
                  <td className="right">
                    <button
                      className="btn secondary tiny"
                      onClick={() => open(r)}
                    >
                      Chi tiết
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && <p className="card-pad">Không có dữ liệu.</p>}
        <div className="table-foot">
          <span>
            {filtered.length} kết quả · Trang {page + 1}/
            {Math.max(1, Math.ceil(filtered.length / 10))}
          </span>
          <div className="actions">
            <button
              className="btn secondary tiny"
              aria-label="Trang trước"
              disabled={!page}
              onClick={() => move(page - 1)}
            >
              ‹
            </button>
            <button
              className="btn secondary tiny"
              aria-label="Trang sau"
              disabled={(page + 1) * 10 >= filtered.length}
              onClick={() => move(page + 1)}
            >
              ›
            </button>
          </div>
        </div>
      </section>
      {showRelatedScreens && related.length > 0 && (
        <div className="card card-pad section-gap">
          <h3>Màn liên quan</h3>
          <div className="actions" style={{ marginTop: 10 }}>
            {related.map((r) => (
              <a className="btn secondary tiny" key={r.id} href={"#" + r.id}>
                {r.title}
              </a>
            ))}
          </div>
        </div>
      )}

      <dialog
        ref={dialog}
        className={"review-dialog" + (details ? " wide" : "")}
        aria-labelledby="review-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
          else if (decision) {
            e.preventDefault();
            step("");
          }
        }}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <section className={"modal" + (details ? " wide" : "")}>
          <div className="modal-head">
            <h2 id="review-title">{title}</h2>
            <button
              className="icon-btn"
              aria-label="Đóng"
              disabled={busy}
              onClick={close}
            >
              ×
            </button>
          </div>
          <div className="modal-body" key={action || selected?.id}>
            {selected && details && <ReviewDetails screen={s} row={selected} />}
            {selected && decision && (
              <div className="notice">
                Đối tượng: <strong>{selected.values[0]}</strong> ·{" "}
                <span className={"pill " + tone(currentStatus)}>
                  {currentStatus}
                </span>{" "}
                →{" "}
                <span className={"pill " + tone(decision.next)}>
                  {decision.next}
                </span>
              </div>
            )}
            {action && (
              <form
                id="review-form"
                key={action}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  let reason: string;
                  try {
                    reason = reviewReason(data);
                  } catch (err) {
                    fail((err as Error).message);
                    return;
                  }
                  setBusy(true);
                  try {
                    const saved = await request(path, {
                      action,
                      id: selected?.id,
                      revision: selected?.revision || 0,
                      review: selected?.review,
                      fields: selected ? undefined : data.getAll("field"),
                      reason,
                      until: action === "renew" ? data.get("until") : undefined,
                      delta:
                        action === "adjust-stock"
                          ? Number(data.get("delta"))
                          : undefined,
                    });
                    if (saved.accessKey)
                      window.prompt(
                        "Mã truy cập nhân sự · chỉ hiển thị một lần",
                        saved.accessKey,
                      );
                    dialog.current?.close();
                    fail("");
                    setRows(await request(path));
                    await refresh();
                  } catch {
                    fail("Không thể lưu. Kiểm tra quyền và tải lại dữ liệu.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {selected && (
                  <ReviewFields screen={s} row={selected} action={action} />
                )}
                {!selected &&
                  (s.createFields ?? s.labels.slice(1, -1)).map((l, i) => (
                    <label className="field" key={i}>
                      {l}
                      <input
                        placeholder={
                          s.id === "staff"
                            ? ["Tên nhân sự", "verification", "identity"][i]
                            : undefined
                        }
                        name="field"
                        required
                        maxLength={1200}
                      />
                    </label>
                  ))}
                {action === "renew" && (
                  <label className="field">
                    Hiệu lực đến
                    <input type="date" name="until" required />
                  </label>
                )}
                {action === "adjust-stock" && (
                  <label className="field">
                    Điều chỉnh tồn kho (+/-)
                    <input
                      type="number"
                      required
                      name="delta"
                      min={-1000000}
                      max={1000000}
                    />
                  </label>
                )}

                <label className="field">
                  <span>Lý do / căn cứ xử lý</span>
                  <textarea name="reason" required maxLength={500} />
                </label>
                {error && <p role="alert">{error}</p>}
              </form>
            )}
          </div>
          <div className="modal-footer">
            {details && selected ? (
              <>
                <button className="btn secondary" onClick={close}>
                  Đóng
                </button>
                {(selected.source !== "system" || s.id === "sessions") &&
                  actions.map((a) => (
                    <button
                      key={a.key}
                      className={
                        ["reject", "lock", "revoke", "cancel", "hide"].includes(
                          a.key,
                        )
                          ? "btn danger"
                          : "btn"
                      }
                      onClick={() => step(a.key)}
                    >
                      {a.label}
                    </button>
                  ))}
              </>
            ) : (
              <>
                <button
                  className="btn secondary"
                  disabled={busy}
                  onClick={selected ? () => step("") : close}
                >
                  {selected ? "Quay lại" : "Đóng"}
                </button>
                <button
                  className="btn"
                  form="review-form"
                  type="submit"
                  disabled={busy}
                >
                  Xác nhận thao tác
                </button>
              </>
            )}
          </div>
        </section>
      </dialog>
    </>
  );
}
