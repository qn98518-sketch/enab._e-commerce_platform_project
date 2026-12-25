import { z } from "zod";

const money = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const image = z
  .string()
  .max(2048)
  .refine(
    (v) => /^https:\/\//.test(v) || (v.startsWith("/") && !v.startsWith("//")),
  );
export const publicVoucherSchema = z
  .object({
    code: z.string().min(1).max(64),
    title: z.string().min(1).max(500),
    percentOff: z.number().int().min(1).max(100),
    minSpend: money,
    maxDiscount: money.positive(),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    perUserLimit: z.number().int().positive().nullable(),
    scope: z.enum(["platform", "shop", "products"]),
    shopName: z.string().max(500).nullable(),
    productIds: z.array(z.string().min(1).max(200)).max(600),
  })
  .strict();
export const publicOfferProductSchema = z
  .object({
    id: z.string().min(1).max(200),
    skuId: z.uuid(),
    name: z.string().min(1).max(1000),
    shopName: z.string().min(1).max(500),
    price: money,
    stock: z.number().int().positive(),
    image,
  })
  .strict();
export const publicOffersSchema = z
  .object({
    serverNow: z.iso.datetime(),
    vouchers: z.array(publicVoucherSchema).max(50),
    products: z.array(publicOfferProductSchema).max(600),
  })
  .strict();
export type PublicVoucher = z.infer<typeof publicVoucherSchema>;
export type PublicOfferProduct = z.infer<typeof publicOfferProductSchema>;
export type PublicOffers = z.infer<typeof publicOffersSchema>;
