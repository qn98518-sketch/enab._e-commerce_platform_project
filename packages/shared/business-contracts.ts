import { z } from "zod";

// Buying needs are independent of Marketplace industries. A product can serve several.
export const businessNeedOptions = [
  { key: "gift", title: "Quà tặng" },
  { key: "office", title: "Văn phòng phẩm" },
  { key: "event", title: "Sự kiện & hội nghị" },
  { key: "equipment", title: "Thiết bị & vật tư" },
  { key: "wholesale", title: "Hàng bán lại" },
] as const;
export const businessNeedSchema = z.enum([
  "gift",
  "office",
  "event",
  "equipment",
  "wholesale",
]);
export type BusinessNeed = z.infer<typeof businessNeedSchema>;
export const businessNeedsSchema = z
  .array(businessNeedSchema)
  .max(5)
  .refine(
    (values) => new Set(values).size === values.length,
    "Mỗi nhu cầu mua hàng chỉ được chọn một lần.",
  );
