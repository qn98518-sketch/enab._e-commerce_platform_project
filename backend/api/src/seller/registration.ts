import { createHash } from "node:crypto";
import { z } from "zod";
import type { PoolClient } from "pg";
import { ConflictException } from "@nestjs/common";

export const application = z.object({
  sellerType: z.enum(["individual", "representative", "organization"]),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).default(""),
  representative: z.string().trim().max(150).default(""),
  registration: z.string().trim().max(100).default(""),
  scope: z.enum(["", "sell", "view"]).default(""),
  expires: z.union([z.literal(""), z.iso.date()]).default(""),
  priority: z.boolean().default(false),
});
export function details(input: z.infer<typeof application>) {
  const {
    sellerType,
    name,
    description,
    representative,
    registration,
    scope,
    expires,
    priority,
  } = input;
  return {
    name,
    description,
    ...(sellerType !== "individual" ? { representative, scope, expires } : {}),
    ...(sellerType === "organization" ? { registration, priority } : {}),
  };
}
type RecordData = {
  id: string;
  seller_id: string;
  seller_type: string;
  details: ReturnType<typeof details>;
};
export function binding(row: RecordData) {
  const { name, representative, registration, scope, expires } = row.details;
  return createHash("sha256")
    .update(
      JSON.stringify([
        row.seller_id,
        row.seller_type,
        name,
        representative,
        registration,
        scope,
        expires,
      ]),
    )
    .digest("hex");
}
export async function checkSubmission(db: PoolClient, row: RecordData) {
  const d = row.details;
  const files = await db.query(
    "SELECT id,purpose FROM seller_application_evidence WHERE application_id=$1 AND uploaded_by=$2 AND binding=$3",
    [row.id, row.seller_id, binding(row)],
  );
  const has = (purpose: string) =>
    files.rows.some((f) => f.purpose === purpose);
  const issues: string[] = [];
  if (!has("identity"))
    issues.push(
      "Bổ sung bằng chứng danh tính và quyền bán cho thông tin đã lưu.",
    );
  if (row.seller_type !== "individual") {
    if (!d.representative || d.scope !== "sell")
      issues.push("Cần người đại diện có quyền bán.");
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(new Date());
    if (!d.expires || d.expires < today || !has("authority"))
      issues.push("Bổ sung giấy ủy quyền còn hiệu lực.");
  }
  if (row.seller_type === "organization" && !d.registration)
    issues.push("Thiếu mã tổ chức.");
  if (d.priority && !has("priority"))
    issues.push("Bổ sung tài liệu ưu tiên hoặc bỏ yêu cầu ưu tiên.");
  if (issues.length) throw new ConflictException(issues.join(" "));
  return files.rows.map((f) => f.id);
}
