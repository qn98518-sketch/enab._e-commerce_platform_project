import {
  BadRequestException,
  ServiceUnavailableException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import { createClient } from "@supabase/supabase-js";
import type { PoolClient } from "pg";
import { avatarUploadSchema } from "@enab/shared/account";
import type { AuthContext } from "./auth-context";
import { sanitizeImage } from "./uploads/image";

export const avatarBucket = "account-avatars";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function avatarKey(subject: string) {
  if (!uuid.test(subject))
    throw new BadRequestException("Tài khoản không hợp lệ.");
  return `${subject}/avatar.webp`;
}
export function accountAvatarUrl(
  key: unknown,
  updatedAt: unknown,
  subject: string,
) {
  if (
    typeof key !== "string" ||
    !uuid.test(subject) ||
    key !== avatarKey(subject)
  )
    return null;
  try {
    const base = new URL(process.env.SUPABASE_URL ?? "");
    const revision =
      updatedAt instanceof Date
        ? updatedAt.getTime()
        : new Date(String(updatedAt)).getTime();
    if (base.protocol !== "https:" || !Number.isFinite(revision)) return null;
    return new URL(
      `/storage/v1/object/public/${avatarBucket}/${key}?v=${revision}`,
      base,
    ).href;
  } catch {
    return null;
  }
}
export async function prepareAvatar(raw: unknown) {
  const parsed = avatarUploadSchema.safeParse(raw);
  if (!parsed.success)
    throw new BadRequestException("Chọn ảnh JPG, PNG hoặc WebP, tối đa 2 MB.");
  const { mimeType, dataBase64 } = parsed.data;
  const bytes = Buffer.from(dataBase64, "base64");
  if (!bytes.length || bytes.toString("base64") !== dataBase64)
    throw new BadRequestException("Dữ liệu ảnh không hợp lệ.");
  try {
    const image = await sanitizeImage(bytes, mimeType, true);
    if (image.length > 128 * 1024) throw new UnsupportedMediaTypeException();
    return image;
  } catch {
    throw new BadRequestException(
      "Ảnh không hợp lệ. Chọn ảnh JPG, PNG hoặc WebP tĩnh, tối đa 2 MB và 12 triệu điểm ảnh.",
    );
  }
}
export type AvatarStore = {
  upload(
    path: string,
    bytes: Buffer,
    options: { contentType: string; cacheControl: string; upsert: boolean },
  ): Promise<{ error: unknown }>;
  remove(paths: string[]): Promise<{ error: unknown }>;
};
export function avatarStorage(token: string): AvatarStore {
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key)
    throw new ServiceUnavailableException(
      "Dịch vụ ảnh đại diện chưa sẵn sàng.",
    );
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: { Authorization: `Bearer ${token}` },
      fetch: (input, init) =>
        fetch(input, { ...init, signal: AbortSignal.timeout(10000) }),
    },
  }).storage.from(avatarBucket);
}
// The caller holds the active account row lock in accountController.transaction.
// One deterministic, owner-only object bounds persistent storage to 128 KiB/user.
export async function saveAvatar(
  c: PoolClient,
  actor: AuthContext,
  bytes: Buffer | null,
  store: AvatarStore = avatarStorage(actor.token),
) {
  const key = avatarKey(actor.user.id);
  const saved = await c.query(
    "UPDATE enab.account SET avatar_key=$2,updated_at=clock_timestamp() WHERE id=$1 AND status='active' RETURNING updated_at",
    [actor.id, bytes ? key : null],
  );
  if (!saved.rowCount)
    throw new BadRequestException("Không tìm thấy tài khoản.");
  try {
    const result = bytes
      ? await store.upload(key, bytes, {
          contentType: "image/webp",
          cacheControl: "3600",
          upsert: true,
        })
      : await store.remove([key]);
    if (result.error) throw Error();
  } catch {
    throw new ServiceUnavailableException(
      "Không thể lưu ảnh đại diện. Vui lòng thử lại.",
    );
  }
  await c.query(
    "INSERT INTO enab.audit_event(actor_id,action,entity_type,entity_id,correlation_id,result) VALUES($1,$2,'account',$1,gen_random_uuid(),'ok')",
    [actor.id, bytes ? "avatar.update" : "avatar.remove"],
  );
  return {
    avatarUrl: bytes
      ? accountAvatarUrl(key, saved.rows[0].updated_at, actor.user.id)
      : null,
  };
}
