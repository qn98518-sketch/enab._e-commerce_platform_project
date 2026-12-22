import { z } from "zod";
export {
  businessNeedOptions,
  businessNeedsSchema,
  type BusinessNeed,
} from "./business-contracts";
import { businessNeedsSchema } from "./business-contracts";
export const workspaceId = z.uuid();
const text = (n: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(n)
    .refine(
      (s) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s),
      "Nội dung có ký tự không hợp lệ.",
    );
export const evidenceFile = z
  .object({ filename: text(200), content: z.string().max(2800000) })
  .strict();
export const applicationFields = z
  .object({
    sellerType: z.enum(["individual", "representative", "organization"]),
    name: text(200),
    description: z.string().trim().max(2000).default(""),
    representative: z.string().trim().max(150).default(""),
    registration: z.string().trim().max(100).default(""),
    scope: z.enum(["", "sell", "view"]).default(""),
    expires: z.union([z.literal(""), z.iso.date()]).default(""),
    priority: z.boolean().default(false),
  })
  .strict();
export const categoryRule = z
  .object({
    revision: z.number().int().nonnegative(),
    origin_evidence_required: z.boolean(),
    attributes: z
      .array(
        z
          .object({ key: text(50), label: text(120), required: z.boolean() })
          .strict(),
      )
      .max(30),
  })
  .strict();
export const productFields = z
  .object({
    name: z.string().trim().max(200),
    category: z.string().trim().max(120),
    businessNeeds: businessNeedsSchema.optional(),
    description: z.string().trim().max(10000),
    image: z.string().max(1000),
    alt: z.string().trim().max(500),
    sku: z.string().trim().max(80),
    price: z.number().int().min(0).max(1000000000),
    stock: z.number().int().min(0).max(1000000),
    madeToOrderCapacity: z.number().int().min(0).max(1000000),
    origin: z.string().trim().max(2000).default(""),
    attributes: z
      .record(z.string().max(50), z.string().trim().max(2000))
      .default({}),
    originEvidenceIds: z.array(z.uuid()).max(10).default([]),
  })
  .strict();
export const shopFields = z
  .object({
    name: text(200),
    introduction: z.string().trim().max(2000),
    contact: z.string().trim().max(300),
    shippingPolicy: z.string().trim().max(100),
    returnPolicy: z.string().trim().max(100),
    logo: z.string().max(800000),
    banner: z.string().max(800000),
  })
  .strict();
export const revision = z.number().int().positive();
export const workspaceDecision = z
  .object({
    revision,
    action: z.enum(["approved", "rejected", "needs_info"]),
    reason: z.string().trim().max(2000).default(""),
  })
  .strict()
  .refine((d) => d.action === "approved" || d.reason.length >= 3, {
    message: "Nhập lý do ít nhất 3 ký tự.",
  });
export const ticketInput = z
  .object({
    requestKey: z.uuid(),
    topic: text(200),
    body: text(5000),
    context: z
      .object({
        type: z.enum(["order", "draft"]),
        id: z.uuid(),
        step: z.string().max(20).optional(),
      })
      .strict()
      .optional(),
    attachment: evidenceFile.optional(),
  })
  .strict();
export const ticketReply = z
  .object({ requestKey: z.uuid(), body: text(5000) })
  .strict();
export const policyInput = z
  .object({
    key: z.enum([
      "purchase",
      "shipping",
      "returns",
      "protection",
      "terms",
      "privacy",
      "accessibility",
    ]),
    title: text(200),
    body: text(20000),
    owner: text(200),
    effectiveAt: z.iso.datetime(),
  })
  .strict();
export const helpInput = z
  .object({
    kind: z.enum(["faq", "guide"]),
    category: text(100),
    title: text(200),
    body: text(10000),
    links: z
      .array(
        z
          .object({
            title: text(150),
            href: z.string().regex(/^\/(?!\/)[a-zA-Z0-9/?=&%._-]*$/),
          })
          .strict(),
      )
      .max(10)
      .default([]),
  })
  .strict();
export const payoutInput = z
  .object({
    bankName: text(120),
    accountNumber: z.string().regex(/^[0-9]{6,30}$/),
    password: z.string().min(1).max(256),
  })
  .strict();
export type WorkspaceCapabilities = {
  applicationReview: boolean;
  listingReview: boolean;
  contentManage: boolean;
  supportManage: boolean;
  shops: {
    id: string;
    name: string;
    status?: string;
    subjectType?: "individual" | "representative" | "organization";
    applicationId?: string;
  }[];
};
