import {
  authClient,
  currentAccount,
  currentAccountSubject,
  expireAccount,
} from "@/lib/auth/session";
export type VerificationIssue = { field: string; message: string };
export class VerificationRequestError extends Error {
  constructor(
    message: string,
    public readonly fields: VerificationIssue[] = [],
    public readonly status?: number,
  ) {
    super(message);
  }
}
export async function verificationRequest<T>(
  path: string,
  method = "GET",
  body?: unknown,
  authenticated = true,
): Promise<T> {
  const base = process.env.NEXT_PUBLIC_API_BASE;
  if (!base) throw Error("Dịch vụ xác minh chưa khả dụng.");
  const headers: Record<string, string> = {};
  const actor = authenticated ? currentAccount()?.id : undefined,
    subject = authenticated ? currentAccountSubject() : undefined;
  if (authenticated) {
    const { data } = await authClient().auth.getSession();
    if (
      !actor ||
      !data.session ||
      subject !== data.session.user.id ||
      currentAccount()?.id !== actor ||
      currentAccountSubject() !== subject
    )
      throw Error("Vui lòng đăng nhập để tiếp tục.");
    headers.Authorization = "Bearer " + data.session.access_token;
  }
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetch(base.replace(/\/$/, "") + "/verification" + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    throw Error(
      "Không thể kết nối dịch vụ xác minh. Thông tin đã nhập được giữ để thử lại.",
    );
  }
  if (
    authenticated &&
    (currentAccount()?.id !== actor || currentAccountSubject() !== subject)
  )
    throw new VerificationRequestError("Tài khoản đã thay đổi.", [], 401);
  const result = await response.json().catch(() => ({}));
  if (
    authenticated &&
    (currentAccount()?.id !== actor || currentAccountSubject() !== subject)
  )
    throw new VerificationRequestError("Tài khoản đã thay đổi.", [], 401);
  if (!response.ok) {
    if (response.status === 401 && authenticated) void expireAccount();
    throw new VerificationRequestError(
      typeof result.message === "string"
        ? result.message
        : "Không thể xử lý yêu cầu. Vui lòng thử lại.",
      Array.isArray(result.fields)
        ? result.fields.filter(
            (f: unknown): f is VerificationIssue =>
              !!f &&
              typeof f === "object" &&
              "field" in f &&
              typeof f.field === "string" &&
              "message" in f &&
              typeof f.message === "string",
          )
        : [],
      response.status,
    );
  }
  return result;
}
export async function uploadEvidence(file: File, purpose: "claim" | "report") {
  if (
    file.size > 2_097_152 ||
    !["image/jpeg", "image/png", "application/pdf"].includes(file.type)
  )
    throw new VerificationRequestError("Chọn PDF, PNG hoặc JPEG tối đa 2 MB.", [
      { field: "evidence", message: "Chọn PDF, PNG hoặc JPEG tối đa 2 MB." },
    ]);
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(Error("Không thể đọc tệp."));
    reader.readAsDataURL(file);
  });
  return verificationRequest<{ id: string; name: string }>(
    "/evidence",
    "POST",
    { name: file.name, mime: file.type, base64, purpose },
  );
}
export async function downloadEvidence(id: string) {
  const actor = currentAccount()?.id,
    subject = currentAccountSubject();
  const { data } = await authClient().auth.getSession();
  if (
    !actor ||
    !data.session ||
    subject !== data.session.user.id ||
    currentAccount()?.id !== actor ||
    currentAccountSubject() !== subject
  )
    throw Error("Vui lòng đăng nhập.");
  const base = process.env.NEXT_PUBLIC_API_BASE!;
  const response = await fetch(
    base.replace(/\/$/, "") +
      "/verification/evidence/" +
      encodeURIComponent(id),
    {
      headers: { Authorization: "Bearer " + data.session.access_token },
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
    },
  );
  if (currentAccount()?.id !== actor || currentAccountSubject() !== subject)
    throw Error("Tài khoản đã thay đổi.");
  if (!response.ok)
    throw Error("Không thể tải bằng chứng hoặc bạn không có quyền truy cập.");
  const blob = await response.blob(),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  const disposition = response.headers.get("Content-Disposition");
  const name = disposition?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  try {
    a.download = name ? decodeURIComponent(name) : "bang-chung-" + id;
  } catch {
    a.download = "bang-chung-" + id;
  }
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
