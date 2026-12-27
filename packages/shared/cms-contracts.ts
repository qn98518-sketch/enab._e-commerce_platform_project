import { z } from "zod";
export const cmsKinds = ["banner", "story", "collection", "need"] as const;
export const cmsChannels = [
  "marketplace",
  "business",
  "academy",
  "community",
] as const;
export const cmsLink = z
  .string()
  .trim()
  .max(2048)
  .refine((v) => {
    if (!v) return true;
    try {
      if (v.includes("\\") || /[\u0000-\u001f]/.test(v)) return false;
      if (!v.startsWith("/") && !/^https:\/\//i.test(v)) return false;
      if (v.startsWith("//")) return false;
      const internal = /^\/(?!\/)/.test(v),
        u = new URL(v, "https://enab.invalid");
      if (!internal && (u.protocol !== "https:" || u.username || u.password))
        return false;
      if (
        [...u.searchParams.keys()].some((k) =>
          /^(access_token|refresh_token|api_key|apikey|token|authorization|signature|x-amz-credential|x-amz-signature)$/i.test(
            k,
          ),
        )
      )
        return false;
      return internal || u.protocol === "https:";
    } catch {
      return false;
    }
  }, "Cần đường dẫn nội bộ hoặc HTTPS hợp lệ.");
export const cmsData = z
  .object({
    summary: z.string().trim().max(1000),
    image: cmsLink,
    alt: z.string().trim().max(500),
    href: cmsLink,
    buttonLabel: z.string().trim().max(80),
    eyebrow: z.string().trim().max(120),
    slot: z.enum([
      "homepage-hero",
      "collection",
      "story",
      "business-info",
      "featured-shops",
    ]),
    sourceLabel: z.string().trim().max(200).default(""),
    sourceUrl: cmsLink.default(""),
    imageCredit: z.string().trim().max(300).default(""),
    position: z.number().int().min(0).max(10000),
    skuIds: z
      .array(z.uuid())
      .max(100)
      .refine((a) => new Set(a).size === a.length, "Không chọn trùng SKU."),
    shopIds: z
      .array(z.uuid())
      .max(100)
      .refine(
        (a) => new Set(a).size === a.length,
        "Không chọn trùng gian hàng.",
      ),
  })
  .strict();
export const cmsEntry = z
  .object({
    kind: z.enum(cmsKinds),
    channel: z.enum(cmsChannels),
    slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
    title: z.string().trim().min(1).max(200),
    body: z.string().trim().max(30000),
    data: cmsData,
    subjectId: z.uuid().nullable(),
    publishAt: z.iso.datetime({ offset: true }).nullable(),
    endsAt: z.iso.datetime({ offset: true }).nullable(),
    revision: z.number().int().min(0).optional(),
    requestKey: z.uuid(),
  })
  .strict()
  .superRefine((v, c) => {
    if (v.data.image && !v.data.alt)
      c.addIssue({
        code: "custom",
        path: ["data", "alt"],
        message: "Ảnh cần mô tả thay thế.",
      });
    if (
      v.kind === "banner" &&
      (!v.data.image || !v.data.href || !v.data.buttonLabel)
    )
      c.addIssue({
        code: "custom",
        path: ["data"],
        message: "Banner cần ảnh, liên kết và nhãn nút.",
      });
    if (v.kind === "story" && (!v.subjectId || v.body.length < 10))
      c.addIssue({
        code: "custom",
        path: ["subjectId"],
        message: "Câu chuyện cần chủ thể đồng thuận và nội dung đầy đủ.",
      });
    if (
      v.kind === "collection" &&
      !v.data.skuIds.length &&
      !v.data.shopIds.length
    )
      c.addIssue({
        code: "custom",
        path: ["data"],
        message: "Bộ sưu tập cần chọn SKU hoặc gian hàng.",
      });
    if (
      v.endsAt &&
      (!v.publishAt || Date.parse(v.endsAt) <= Date.parse(v.publishAt))
    )
      c.addIssue({
        code: "custom",
        path: ["endsAt"],
        message: "Kết thúc phải sau thời điểm bắt đầu.",
      });
  });
export const cmsAction = z
  .object({
    action: z.enum([
      "submit",
      "approve",
      "supplement",
      "reject",
      "publish",
      "hide",
    ]),
    revision: z.number().int().min(0),
    reason: z.string().trim().min(10).max(1000),
    requestKey: z.uuid(),
  })
  .strict();
export const cmsConsent = z
  .object({
    accepted: z.literal(true),
    purpose: z.enum(["story", "impact"]),
    dataRevision: z.number().int().positive(),
    expiresAt: z.iso.datetime({ offset: true }),
    version: z.string().trim().min(1).max(80),
    requestKey: z.uuid(),
  })
  .strict();
export type PublicCms = {
  id: string;
  kind: (typeof cmsKinds)[number];
  slug: string;
  version: number;
  title: string;
  body: string;
  channel: (typeof cmsChannels)[number];
  data: z.infer<typeof cmsData>;
  publishedAt: string;
  endsAt: string | null;
};
export type CmsRecord = Omit<PublicCms, "publishedAt"> & {
  publishedAt: string | null;
  status: string;
  revision: number;
  dataRevision: number;
  subjectId: string | null;
  createdBy: string;
  updatedBy: string;
  submittedBy: string | null;
  reviewedBy: string | null;
  updatedAt: string;
};
