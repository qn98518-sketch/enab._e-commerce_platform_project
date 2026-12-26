import type { Screen } from "./transport";
export type RecordRow = {
  id: string;
  revision: number;
  review?: number;
  source: string;
  values: string[];
  details?: Record<string, string | null>;
};

function Grid({ items }: { items: [string, string][] }) {
  return (
    <div className="detail-grid">
      {items.map(([label, value], i) => (
        <div key={i} className="detail">
          <small>{label}</small>
          <strong>{value || "—"}</strong>
        </div>
      ))}
    </div>
  );
}

const types: Record<string, string> = {
  individual: "Cá nhân",
  representative: "Người đại diện",
  organization: "Tổ chức / doanh nghiệp",
};
function format(v: string) {
  if (
    /^\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\d/.test(v) &&
    Number.isFinite(Date.parse(v))
  )
    return new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(new Date(v));
  return v;
}

export function ReviewDetails({
  screen,
  row,
}: {
  screen: Screen;
  row: RecordRow;
}) {
  const seller = screen.id === "seller-app";
  const details = row.details || {};
  return (
    <>
      <Grid
        items={screen.labels.map((label, i) => [
          label,
          seller && i === 2
            ? types[row.values[i]] || row.values[i]
            : format(row.values[i] || "—"),
        ])}
      />
      {seller && (
        <>
          <section className="modal-section">
            <h3>Hồ sơ xác minh</h3>
            <Grid
              items={[
                [
                  "Định danh / tư cách",
                  details.evidence || "Minh chứng – giới hạn truy cập",
                ],
                [
                  "Đại diện / ủy quyền",
                  details.authority || "Kiểm tra theo loại chủ thể",
                ],
                [
                  "Khảo sát năng lực bán hàng",
                  "Hình thức bán, sản phẩm, nhu cầu hỗ trợ",
                ],
                ["Kết quả", "Duyệt Seller B2C không đồng nghĩa cấp B2B"],
              ]}
            />
          </section>
          <section className="modal-section">
            <h3>Thông tin nghiệp vụ</h3>
            <Grid
              items={[
                ["Tên pháp lý", row.values[1]],
                ["Mã tài khoản", row.values[3]],
                ["Tổ chức", details.organization || "—"],
                ["Hiệu lực ủy quyền", format(details.until || "—")],
                ["Hồ sơ trước", details.previous || "—"],
                ["Lý do / căn cứ xử lý", details.reason || "—"],
              ]}
            />
          </section>
        </>
      )}
    </>
  );
}

export function ReviewFields({
  screen,
  row,
  action,
}: {
  screen: Screen;
  row: RecordRow;
  action: string;
}) {
  const seller = screen.id === "seller-app";
  const evidence = screen.id === "seller-evidence";
  return (
    <>
      {action === "supplement" && (
        <label className="field">
          <span>Mục cần chỉnh sửa / giấy tờ cụ thể</span>
          <textarea name="missing" required maxLength={200} />
        </label>
      )}
      {action === "approve" && seller && (
        <label className="field">
          <span>Mã chủ thể định danh</span>
          <input name="subjectId" value={row.values[3]} readOnly />
        </label>
      )}
      {action === "approve" && (seller || evidence) && (
        <label className="field">
          <span>{seller ? "Kết quả kiểm tra hồ sơ" : "Kết quả đối chiếu"}</span>
          <select required name="verified" defaultValue="">
            <option value="">Chọn...</option>
            <option>Đạt</option>
            <option>Không đạt</option>
          </select>
        </label>
      )}
      {action === "assign-reviewer" && (
        <label className="field">
          <span>Người xét duyệt</span>
          <input name="reviewer" required maxLength={100} />
        </label>
      )}
      {action === "resubmit" && evidence && (
        <label className="field">
          <span>Mã tệp thay thế</span>
          <input name="replacement" required maxLength={100} />
        </label>
      )}
    </>
  );
}

// Preserve decision-specific context in the existing reason and audit contract.
export function reviewReason(data: FormData) {
  const lines: string[] = [];
  for (const [key, label] of [
    ["missing", "Mục cần bổ sung"],
    ["subjectId", "Mã chủ thể"],
    ["verified", "Kết quả"],
    ["reviewer", "Người xét duyệt"],
    ["replacement", "Mã tệp thay thế"],
  ]) {
    if (!data.has(key)) continue;
    const value = String(data.get(key)).trim();
    if (!value) throw Error("Vui lòng nhập " + label.toLowerCase() + ".");
    if (key === "verified" && value !== "Đạt")
      throw Error("Chỉ có thể duyệt khi kết quả kiểm tra là Đạt.");
    lines.push(label + ": " + value);
  }
  const reason = String(data.get("reason") || "").trim();
  if (!reason) throw Error("Vui lòng nhập lý do / căn cứ xử lý.");
  lines.push(lines.length ? "Lý do: " + reason : reason);
  const result = lines.join("\n");
  if (result.length > 500)
    throw Error(
      "Tổng nội dung quyết định vượt quá 500 ký tự. Vui lòng rút ngắn.",
    );
  return result;
}
