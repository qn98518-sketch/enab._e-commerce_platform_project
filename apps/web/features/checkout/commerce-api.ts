import {
  authClient,
  currentAccount,
  currentAccountSubject,
  expireAccount,
} from "@/lib/auth/session";
import type { CartSnapshot, CheckoutQuote } from "@enab/shared/checkout";

export class CommerceError extends Error {
  constructor(
    message: string,
    public status = 0,
    public code = "",
    public fields: { field: string; message: string }[] = [],
    public quote?: CheckoutQuote,
    public changes: string[] = [],
  ) {
    super(message);
  }
}
export const cartChanged = "enab:cart-changed";
export function announceCart(snapshot: CartSnapshot) {
  if (snapshot.ownerId !== currentAccount()?.id) return;
  window.dispatchEvent(
    new CustomEvent(cartChanged, {
      detail: { accountId: snapshot.ownerId, snapshot },
    }),
  );
}
export async function commerceRequest<T>(
  path: string,
  method = "GET",
  body?: unknown,
  binary = false,
): Promise<T> {
  const actor = currentAccount()?.id,
    subject = currentAccountSubject(),
    { data } = await authClient().auth.getSession();
  if (
    !actor ||
    !data.session ||
    subject !== data.session.user.id ||
    currentAccount()?.id !== actor ||
    currentAccountSubject() !== subject
  )
    throw new CommerceError("Vui lòng đăng nhập lại.", 401);
  const base = process.env.NEXT_PUBLIC_API_BASE;
  if (!base)
    throw new CommerceError("Dịch vụ mua hàng chưa được cấu hình.", 503);
  let response: Response;
  try {
    response = await fetch(base.replace(/\/$/, "") + "/commerce" + path, {
      method,
      headers: {
        Authorization: "Bearer " + data.session.access_token,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new CommerceError(
      "Chưa nhận được kết quả từ máy chủ. Hãy kiểm tra trạng thái trước khi gửi lại.",
    );
  }
  if (currentAccount()?.id !== actor || currentAccountSubject() !== subject)
    throw new CommerceError("Tài khoản đã thay đổi.", 401);
  const value =
    binary && response.ok
      ? await response.blob()
      : await response.json().catch(() => ({}));
  if (currentAccount()?.id !== actor || currentAccountSubject() !== subject)
    throw new CommerceError("Tài khoản đã thay đổi.", 401);
  if (!response.ok) {
    if (response.status === 401) void expireAccount();
    throw new CommerceError(
      typeof value.message === "string"
        ? value.message
        : value.status === "changed"
          ? "Báo giá đã thay đổi. Kiểm tra và xác nhận lại."
          : "Chưa thể hoàn tất yêu cầu.",
      response.status,
      typeof value.code === "string" ? value.code : "",
      Array.isArray(value.fields) ? value.fields : [],
      value.status === "changed" ? value.quote : undefined,
      Array.isArray(value.changes) ? value.changes : [],
    );
  }
  return value as T;
}
