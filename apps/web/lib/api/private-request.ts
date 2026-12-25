import {
  authClient,
  currentAccount,
  currentAccountSubject,
  expireAccount,
} from "@/lib/auth/session";
export class PrivateRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
export async function privateRequest<T>(
  path: string,
  init: RequestInit = {},
  prefix: "admin" | "academy" | "b2b" | "community" | "cms" = "admin",
): Promise<T> {
  const actor = currentAccount()?.id,
    subject = currentAccountSubject();
  const { data } = await authClient().auth.getSession();
  if (
    !actor ||
    !data.session ||
    data.session.user.id !== subject ||
    currentAccount()?.id !== actor
  )
    throw new PrivateRequestError("Vui lòng đăng nhập lại.", 401);
  const base = process.env.NEXT_PUBLIC_API_BASE;
  if (!base) throw new PrivateRequestError("Dịch vụ chưa được cấu hình.", 503);
  let r: Response;
  try {
    r = await fetch(base.replace(/\/$/, "") + "/" + prefix + path, {
      ...init,
      headers: {
        Authorization: "Bearer " + data.session.access_token,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      cache: "no-store",
      signal: init.signal ?? AbortSignal.timeout(20000),
    });
  } catch (e) {
    if (init.signal?.aborted) throw e;
    throw new PrivateRequestError(
      "Chưa nhận được kết quả. Kiểm tra trạng thái trước khi gửi lại.",
      0,
    );
  }
  const value = await r.json().catch(() => ({}));
  if (currentAccount()?.id !== actor || currentAccountSubject() !== subject)
    throw new PrivateRequestError("Tài khoản đã thay đổi.", 401);
  if (!r.ok) {
    if (r.status === 401) await expireAccount();
    throw new PrivateRequestError(
      typeof value.message === "string"
        ? value.message
        : "Không thể xử lý yêu cầu.",
      r.status,
    );
  }
  return value as T;
}
