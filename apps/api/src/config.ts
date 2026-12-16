import { config } from "dotenv";
import { z } from "zod";
config({ path: ".env.runtime", quiet: true });
export const configSchema = z.object({
  INVITE_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  GRANT_DAYS: z
    .string()
    .default("1,7,30")
    .transform((value) => value.split(",").map(Number))
    .pipe(z.array(z.number().int().min(1).max(365)).min(1)),
  NODE_ENV: z.enum(["development", "test"]),
  PORT: z.coerce.number().int().min(1024).max(65535).default(3100),
  WEB_ORIGIN: z.string().regex(/^http:\/\/(localhost|127\.0\.0\.1):\d{1,5}$/),
  API_PASSWORD: z.string().min(32),
  AUTH_FAILURE_LIMIT: z.coerce.number().int().min(1).max(100).default(12),
  AUTH_FAILURE_WINDOW_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(3600000)
    .default(60000),
});
export function settings(): z.infer<typeof configSchema> {
  return configSchema.parse(process.env);
}
