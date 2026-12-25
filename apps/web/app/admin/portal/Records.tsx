import { useState, useEffect, useRef } from "react";
import { request, type Screen } from "./transport";
type Row = { id: string; revision: number; source: string; values: string[] };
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
  refresh,
}: {
  screen: Screen;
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
      (!status || r.values.at(-1) === status) &&
      r.values.join(" ").toLowerCase().includes(search.toLowerCase()),
  );
  const count = rows.filter(pending).length;
  function open(row?: Row) {
    select(row);
    choose(row ? "" : "create");
    fail("");
    dialog.current?.showModal();
  }
  return (
    <>
      <div className="crumb">
        <a href="#dashboard">Tổng quan</a> › {s.title}
      </div>
      <div className="page-head">
        <div>
          <h1>{s.title}</h1>
          <p>{s.desc}</p>
        </div>
        <div className="actions">
          <button
            className="btn secondary"
            onClick={() => download(s, filtered)}
          >
            Xuất CSV
          </button>
          {s.create && (
            <button className="btn" onClick={() => open()}>
              + Tạo mới
            </button>
          )}
        </div>
      </div>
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
            aria-label="Tìm kiếm"
            placeholder="Tìm kiếm..."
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
            {Array.from(new Set(rows.map((r) => r.values.at(-1)))).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {s.labels.map((l) => (
                  <th key={l}>{l}</th>
                ))}
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(page * 10, page * 10 + 10).map((r) => (
                <tr key={r.source + r.id}>
                  {r.values.map((v, i) => (
                    <td key={i} className={i === 0 ? "id-cell" : ""}>
                      {i === r.values.length - 1 ? (
                        <span className="pill">{v}</span>
                      ) : (
                        v
                      )}
                    </td>
                  ))}
                  <td>
                    <button className="btn secondary" onClick={() => open(r)}>
                      Chi tiết
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && <p className="card-pad">Không có dữ liệu.</p>}
        <div className="toolbar">
          <button disabled={!page} onClick={() => move(page - 1)}>
            Trước
          </button>{" "}
          Trang {page + 1} / {Math.max(1, Math.ceil(filtered.length / 10))}
          <button
            disabled={(page + 1) * 10 >= filtered.length}
            onClick={() => move(page + 1)}
          >
            Sau
          </button>
        </div>
      </section>
      <dialog
        ref={dialog}
        className="card card-pad"
        style={{
          width: "min(650px,94vw)",
          maxHeight: "85vh",
          overflow: "auto",
        }}
      >
        <div className="page-head">
          <h2>{s.title}</h2>
          <button aria-label="Đóng" onClick={() => dialog.current?.close()}>
            ×
          </button>
        </div>
        {selected && (
          <>
            {selected.values.map((v, i) => (
              <p key={i}>
                <strong>{s.labels[i]}</strong> · {v}
              </p>
            ))}
            {selected.source === "operations" &&
              s.actions
                .filter((a) => a.from.includes(selected.values.at(-1) || ""))
                .map((a) => (
                  <button
                    key={a.key}
                    className="btn"
                    onClick={() => choose(a.key)}
                  >
                    {a.label}
                  </button>
                ))}
          </>
        )}
        {action && (
          <form
            key={action}
            onSubmit={async (e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              setBusy(true);
              try {
                await request(path, {
                  action,
                  id: selected?.id,
                  revision: selected?.revision || 0,
                  fields: selected ? undefined : data.getAll("field"),
                  reason: data.get("reason"),
                });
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
            {!selected &&
              s.labels.slice(1, -1).map((l, i) => (
                <label className="field" key={i}>
                  {l}
                  <input name="field" required maxLength={1200} />
                </label>
              ))}
            <label className="field">
              Lý do / căn cứ xử lý
              <textarea name="reason" required maxLength={500} />
            </label>
            <button disabled={busy} className="btn">
              Xác nhận thao tác
            </button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </>
  );
}
