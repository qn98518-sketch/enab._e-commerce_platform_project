import {
  authClient,
  currentAccount,
  currentAccountSubject,
  expireAccount,
} from "@/lib/auth/session";
import { inboxErrorCode, type InboxErrorCode } from "@enab/shared/inbox";

export class InboxError extends Error {
  constructor(
    message: string,
    public readonly status = 0,
    public readonly code?: InboxErrorCode,
  ) {
    super(message);
  }
}
export async function inboxRequest<T>(
  accountId: string,
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const { data } = await authClient().auth.getSession();
  if (
    !data.session ||
    currentAccount()?.id !== accountId ||
    currentAccountSubject() !== data.session.user.id
  )
    throw new InboxError("Phiên đăng nhập đã thay đổi. Vui lòng thử lại.", 401);
  const base = process.env.NEXT_PUBLIC_API_BASE;
  if (!base) throw new InboxError("Dịch vụ tin nhắn chưa được cấu hình.");
  let response: Response;
  try {
    response = await fetch(base.replace(/\/$/, "") + "/inbox" + path, {
      method,
      headers: {
        Authorization: "Bearer " + data.session.access_token,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(20000)])
        : AbortSignal.timeout(20000),
    });
  } catch {
    if (signal?.aborted) throw signal.reason;
    throw new InboxError(
      "Chưa thể kết nối. Nội dung chưa gửi được giữ lại để bạn thử lại.",
    );
  }
  if (
    currentAccount()?.id !== accountId ||
    currentAccountSubject() !== data.session.user.id
  )
    throw new InboxError("Phiên đăng nhập đã thay đổi.", 401);
  const result = await response.json().catch(() => ({}));
  if (
    currentAccount()?.id !== accountId ||
    currentAccountSubject() !== data.session.user.id
  )
    throw new InboxError("Phiên đăng nhập đã thay đổi.", 401);
  if (!response.ok) {
    if (response.status === 401) void expireAccount();
    const code = inboxErrorCode.safeParse(result.code);
    throw new InboxError(
      typeof result.message === "string"
        ? result.message
        : "Không thể tải dữ liệu. Vui lòng thử lại.",
      response.status,
      code.success ? code.data : undefined,
    );
  }
  return result as T;
}
