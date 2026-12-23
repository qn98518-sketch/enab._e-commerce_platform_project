import { z } from "zod";
const text = (n: number) =>
  z
    .string()
    .trim()
    .min(1, "Trường này không được để trống.")
    .max(n, `Tối đa ${n} ký tự.`)
    .refine(
      (s) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s),
      "Nội dung có ký tự không hợp lệ.",
    );
const optionalText = (n: number) =>
  z
    .string()
    .trim()
    .max(n, `Tối đa ${n} ký tự.`)
    .refine(
      (s) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s),
      "Nội dung có ký tự không hợp lệ.",
    )
    .default("");
export const emailSchema = z
  .email("Email không hợp lệ.")
  .max(254)
  .transform((s) => s.toLowerCase());
export const passwordSchema = z
  .string()
  .min(12, "Mật khẩu cần ít nhất 12 ký tự.")
  .max(128, "Mật khẩu quá dài.");
export const avatarMaxBytes = 2 * 1024 * 1024;
export const avatarMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export const avatarUploadSchema = z
  .object({
    mimeType: z.enum(avatarMimeTypes, {
      error: "Chọn ảnh JPG, PNG hoặc WebP.",
    }),
    dataBase64: z
      .string()
      .min(4)
      .max(4 * Math.ceil(avatarMaxBytes / 3), "Ảnh tối đa 2 MB."),
  })
  .strict();
export const profileSchema = z.object({ displayName: text(64) }).strict();
export const emailChangeSchema = z
  .object({ email: emailSchema, currentPassword: z.string().min(1).max(128) })
  .strict();
export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    password: passwordSchema,
  })
  .strict()
  .refine((x) => x.currentPassword !== x.password, {
    message: "Mật khẩu mới phải khác mật khẩu hiện tại.",
    path: ["password"],
  });
export const addressSchema = z
  .object({
    recipient: text(100),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9][0-9 ]{7,17}$/, "Số điện thoại không hợp lệ.")
      .refine((s) => {
        const n = s.replace(/[^0-9]/g, "").length;
        return n >= 8 && n <= 15;
      }, "Số điện thoại cần từ 8 đến 15 chữ số."),
    city: text(100),
    ward: text(100),
    detail: text(500),
    label: optionalText(50),
    deliveryNote: optionalText(300),
    isDefault: z.boolean().default(false),
  })
  .strict();
export const accessibilitySchema = z
  .object({
    fontScale: z.union([
      z.literal(100),
      z.literal(125),
      z.literal(150),
      z.literal(200),
    ]),
    contrast: z.boolean(),
    reducedMotion: z.boolean(),
  })
  .strict();
export const accessibilityDefaults = {
  fontScale: 100 as const,
  contrast: false,
  reducedMotion: false,
};
export const preferencesSchema = z
  .object({ accessibility: accessibilitySchema })
  .strict();
export const channelSchema = z.enum(["in_app", "email"]);
export const topicSchema = z.enum(["orders", "messages", "marketing"]);
export const notificationSchema = z
  .object({
    preferences: z
      .array(
        z
          .object({
            topic: topicSchema,
            channel: channelSchema,
            enabled: z.boolean(),
          })
          .strict(),
      )
      .min(4)
      .max(5),
    contentId: z.uuid(),
  })
  .strict()
  .refine(
    (x) =>
      new Set(x.preferences.map((p) => p.topic + ":" + p.channel)).size ===
        x.preferences.length &&
      [
        "orders:in_app",
        "orders:email",
        "marketing:in_app",
        "marketing:email",
      ].every((key) =>
        x.preferences.some((p) => p.topic + ":" + p.channel === key),
      ) &&
      x.preferences.every(
        (p) => p.topic !== "messages" || p.channel === "in_app",
      ),
    { message: "Tùy chọn thông báo bị trùng." },
  );
export const consentSchema = z
  .object({ contentId: z.uuid(), accepted: z.boolean() })
  .strict();
export const paymentChoiceSchema = z
  .object({ method: z.enum(["cod", "online"]) })
  .strict();
export const idSchema = z.uuid("Mã không hợp lệ.");
export type AddressInput = z.infer<typeof addressSchema>;
export type Accessibility = z.infer<typeof accessibilitySchema>;
