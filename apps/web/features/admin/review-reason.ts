// Preserve decision-specific context in the existing reason and audit contract.
export function reviewReason(data: FormData) {
  const lines: string[] = [];
  for (const [key, label] of [
    ["missing", "Mục cần bổ sung"],
    ["verified", "Kết quả"],
  ]) {
    if (!data.has(key)) continue;
    const value = String(data.get(key)).trim();
    if (!value) throw Error("Vui lòng nhập " + label.toLowerCase() + ".");
    if (key === "verified" && value !== "Đạt")
      throw Error("Chỉ có thể duyệt khi kết quả kiểm tra là Đạt.");
    lines.push(label + ": " + value);
  }
  const reason = String(data.get("reason") || "").trim();
  if (reason.length < 3) throw Error("Nhập ít nhất 3 ký tự cho lý do xử lý.");
  lines.push(lines.length ? "Lý do: " + reason : reason);
  const result = lines.join("\n");
  if (result.length > 500)
    throw Error(
      "Tổng nội dung quyết định vượt quá 500 ký tự. Vui lòng rút ngắn.",
    );
  return result;
}
