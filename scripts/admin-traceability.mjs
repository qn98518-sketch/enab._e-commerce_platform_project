import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const {
  caseSpecs,
  adminRequirements,
  adminScreens,
} = require("../packages/shared/dist/admin-contracts.js");
const counts = adminScreens.reduce(
  (out, s) => ((out[s.adapter] = (out[s.adapter] || 0) + 1), out),
  {},
);
const cell = (s) =>
  String(s ?? "—")
    .replaceAll("|", "\\|")
    .replaceAll("\n", "<br>");
const head = `# Đối chiếu 214 yêu cầu Admin V1.3

Sinh từ metadata đã trích đủ Excel, lúc ${new Date().toISOString()}. Chạy lại bằng \`pnpm --filter @enab/shared build\` rồi \`node scripts/admin-traceability.mjs\`.

**Không có dòng nào được đánh dấu nghiệm thu toàn bộ.** Adapter/link/form không chứng minh toàn bộ điều kiện được đáp ứng. Sáu migration và mười binding QA có hạn đã áp theo phê duyệt 25/12/2026; xem DATABASE_APPLIED.md. Kiểm service/RLS không thay UAT browser hai tài khoản thật. Luồng liên thông luôn cần đối chiếu cả portal nguồn và Admin.

150 màn theo adapter: ${Object.entries(counts)
  .map(([k, v]) => k + "=" + v)
  .join(", ")}.

- [33 màn bổ sung](WORKFLOWS.md) gồm 19 biểu mẫu nghiệp vụ, 5 bảng giám sát, 8 màn mô phỏng và một trang tra cứu liên thông. Đã áp migration 20261227033304 trên Supabase.
- “Đọc dữ liệu”: có projection/form chi tiết; các thao tác ghi và acceptance vẫn phải kiểm từng mục.
- “Mã local”: có adapter nghiệp vụ, còn kiểm DB/quyền/concurrency/luồng nguồn.
- “Luồng”: chưa nghiệm thu end-to-end, kể cả khi màn nhận đã có mã.

| Mã | Yêu cầu | Loại | Màn/adapter | Trạng thái thực tế | Điều kiện cần đối chiếu |
|---|---|---|---|---|---|
`;
const rows = adminRequirements.map((r) => {
  const first = r.screen.split(/[ /,→]+/)[0];
  const matches = adminScreens.filter(
    (s) => s.requirements.includes(r.id) || s.id === first,
  );
  const flow = r.kind.includes("Luồng");
  const status = flow
    ? "Luồng — chưa UAT end-to-end"
    : matches.some((s) => s.adapter === "planned")
      ? "Chưa triển khai"
      : matches.some((s) => s.adapter === "lab")
        ? "Mô phỏng riêng, không phát live hoặc chuyển tiền thật"
        : matches.some((s) => s.adapter === "preview")
          ? "Tra cứu liên thông và đồng hồ mô phỏng"
          : matches.some(
                (s) =>
                  caseSpecs[s.id] ||
                  ["community-accounts", "sessions"].includes(s.id),
              )
            ? "API và migration đã có, cần nghiệm thu theo vai trò"
            : matches.length && matches.every((s) => s.adapter === "table")
              ? "Đọc dữ liệu local; chưa nghiệm thu đủ thao tác"
              : matches.length
                ? "Mã local; chưa nghiệm thu DB/UAT"
                : "Shell/dùng chung local; chưa nghiệm thu toàn bộ";
  return [
    r.id,
    r.title,
    r.kind,
    matches.map((s) => s.id + " / " + s.adapter).join("; ") || r.screen,
    status,
    r.rules,
  ]
    .map(cell)
    .join(" | ");
});
writeFileSync(
  new URL("../docs/admin/TRACEABILITY.md", import.meta.url),
  head + rows.map((x) => "| " + x + " |").join("\n") + "\n",
);
console.log(
  JSON.stringify({
    requirements: adminRequirements.length,
    screens: adminScreens.length,
    adapters: counts,
  }),
);
