import { z } from "zod";
export const productSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]+$/),
  variant: z.string().optional(),
  family: z.string().optional(),
  verified: z.boolean().optional(),
  name: z.string().min(1),
  price: z.number().int().nonnegative(),
  alt: z.string().optional(),
  image: z.string().min(1),
  shop: z.string(),
  shopId: z.string().optional(),
  category: z.string(),
  description: z.string(),
  stock: z.number().int().nonnegative(),
  rating: z.number(),
  sold: z.number(),
  made: z.boolean(),
  attributes: z.record(z.string(), z.string()).optional(),
  sku: z.string().optional(),
  origin: z.string().optional(),
  attributeLabels: z.record(z.string(), z.string()).optional(),
});
export type Product = z.infer<typeof productSchema>;
export const catalogSchema = z.array(productSchema);
export type Cart = Record<string, number>;
export interface CatalogGateway {
  list(): Promise<Product[]>;
  publish(product: Product): Promise<Product>;
}
