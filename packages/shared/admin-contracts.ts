export * from "./admin-cases";
export * from "./admin-trial";
import { z } from "zod";
export {
  adminScreens,
  adminGroups,
  adminRequirements,
  type AdminScreen,
} from "./admin-manifest";
export const adminQuery = z
  .object({
    ref: z.uuid().optional(),
    productId: z.uuid().optional(),
    q: z.string().trim().max(120).default(""),
    status: z.string().trim().max(40).default(""),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    size: z.coerce.number().int().min(1).max(100).default(12),
  })
  .strict();
export const adminDecision = z
  .object({
    action: z.enum(["activate", "lock"]),
    expectedStatus: z.enum(["active", "locked", "closed"]),
    reason: z.string().trim().min(10).max(1000),
    requestKey: z.uuid(),
  })
  .strict();
export const adminRoleGrant = z
  .object({
    userId: z.uuid(),
    roleCode: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
    expiresAt: z.iso.datetime({ offset: true }),
    reason: z.string().trim().min(10).max(1000),
    requestKey: z.uuid(),
  })
  .strict();
export const adminRoleRevoke = z
  .object({ reason: z.string().trim().min(10).max(1000), requestKey: z.uuid() })
  .strict();
export type AdminAccess = {
  actor: { id: string; displayName: string; email: string };
  permissions: string[];
  screens: string[];
};
export type AdminList = {
  columns: { key: string; label: string }[];
  items: Record<string, unknown>[];
  total: number;
  page: number;
  size: number;
  statuses: string[];
};
export type AdminSummary = {
  queues: { screen: string; label: string; pending: number; total: number }[];
  at: string;
};

const catalogReason = z.string().trim().min(10).max(1000);
export const adminCatalogState = z
  .object({
    action: z.enum(["activate", "lock", "hide", "restore"]),
    revision: z.number().int().min(0).optional(),
    expectedActive: z.boolean().optional(),
    reason: catalogReason,
    requestKey: z.uuid(),
  })
  .strict();
export const adminStockInput = z
  .object({
    stock: z.number().int().min(0).max(1000000),
    expectedStock: z.number().int().min(0),
    expectedHeld: z.number().int().min(0),
    reason: catalogReason,
    requestKey: z.uuid(),
  })
  .strict();
export const adminCategoryInput = z
  .object({
    name: z.string().trim().min(1).max(100),
    parentId: z.uuid().nullable(),
    revision: z.number().int().min(0).optional(),
    originEvidenceRequired: z.boolean(),
    attributes: z
      .array(
        z
          .object({
            key: z.string().regex(/^[a-z][a-z0-9_]{0,49}$/),
            label: z.string().trim().min(1).max(100),
            required: z.boolean(),
          })
          .strict(),
      )
      .max(50)
      .refine(
        (a) => new Set(a.map((x) => x.key)).size === a.length,
        "Mã thuộc tính không được trùng.",
      ),
    reason: catalogReason,
    requestKey: z.uuid(),
  })
  .strict();
