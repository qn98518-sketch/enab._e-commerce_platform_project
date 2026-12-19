import {
  authClient,
  currentAccount,
  currentAccountSubject,
  expireAccount,
} from "@/lib/auth/session";
export class AccountError extends Error {
  constructor(
    message: string,
    public status: number,
    public fields: { field: string; message: string }[] = [],
  ) {
    super(message);
  }
}
export async function accountRequest<T>(
  path = "",
  method = "GET",
  body?: unknown,
): Promise<T> {
  const actor = currentAccount()?.id,
    subject = currentAccountSubject();
  const { data, error } = await authClient().auth.getSession();
  if (
    !actor ||
    error ||
    !data.session ||
    subject !== data.session.user.id ||
    currentAccount()?.id !== actor ||
    currentAccountSubject() !== subject
  )
    throw new AccountError("Vui lòng đăng nhập lại.", 401);
  const base = process.env.NEXT_PUBLIC_API_BASE;
  if (!base) throw new AccountError("Dịch vụ tài khoản chưa khả dụng.", 503);
  let response: Response;
  try {
    response = await fetch(base.replace(/\/$/, "") + "/account" + path, {
      method,
      headers: {
        Authorization: "Bearer " + data.session.access_token,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new AccountError(
      "Không thể kết nối. Dữ liệu nhập chưa bị thay đổi. Vui lòng thử lại.",
      0,
    );
  }
  if (currentAccount()?.id !== actor || currentAccountSubject() !== subject)
    throw new AccountError("Tài khoản đã thay đổi.", 401);
  const result = await response.json().catch(() => ({}));
  if (currentAccount()?.id !== actor || currentAccountSubject() !== subject)
    throw new AccountError("Tài khoản đã thay đổi.", 401);
  if (!response.ok) {
    if (response.status === 401) void expireAccount();
    throw new AccountError(
      typeof result.message === "string"
        ? result.message
        : "Không thể lưu. Vui lòng thử lại.",
      response.status,
      result.fields ?? [],
    );
  }
  return result as T;
}
