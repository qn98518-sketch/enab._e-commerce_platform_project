import { z } from "zod";
import { businessNeedsSchema } from "./business-contracts";
import { publicClaimSchema } from "./verification-contracts";
export const productSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]+$/),
  variant: z.string().optional(),
  family: z.string().optional(),
  verified: z.boolean().optional(),
  skuId: z.uuid().optional(),
  verificationClaims: z.array(publicClaimSchema).optional(),
  name: z.string().min(1),
  price: z.number().int().nonnegative(),
  alt: z.string().optional(),
  image: z.string().min(1),
  shop: z.string(),
  shopId: z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  shopStatus: z.enum(["active", "suspended"]).optional(),
  shopBio: z.string().optional(),
  shopPolicy: z.string().optional(),
  verifiedUntil: z.string().optional(),
  publicationStatus: z.enum(["published", "draft", "archived"]).optional(),
  categoryId: z.string().optional(),
  discontinued: z.boolean().optional(),
  needTags: z.array(z.string()).optional(),
  businessNeeds: businessNeedsSchema.optional(),
  publishedAt: z.string().optional(),
  // Inclusive reporting dates. Only confirmed, non-returned units count.
  eligibleSales: z
    .object({
      from: z.string(),
      through: z.string(),
      units: z.number().int().nonnegative(),
    })
    .optional(),
  category: z.string(),
  description: z.string(),
  stock: z.number().int().nonnegative(),
  rating: z.number(),
  sold: z.number(),
  made: z.boolean(),
});
export type Product = z.infer<typeof productSchema>;
export const catalogSchema = z.array(productSchema);
export type Cart = Record<string, number>;
export interface CatalogGateway {
  list(): Promise<Product[]>;
  publish(product: Product): Promise<Product>;
}
