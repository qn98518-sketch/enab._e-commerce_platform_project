import {
  authClient,
  currentAccount,
  currentAccountSubject,
  expireAccount,
} from "@/lib/auth/session";
export class FulfilmentError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}
async function checked(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
) {
  const actor = currentAccount()?.id,
    subject = currentAccountSubject();
  const { data } = await authClient().auth.getSession();
  const same = () =>
    !!actor &&
    currentAccount()?.id === actor &&
    currentAccountSubject() === subject;
  if (!same() || !data.session || data.session.user.id !== subject)
    throw new FulfilmentError("Vui lòng đăng nhập để tiếp tục.", 401);
  const base = process.env.NEXT_PUBLIC_API_BASE;
  if (!base) throw Error("Dịch vụ chưa được cấu hình.");
  let response: Response;
  try {
    response = await fetch(base.replace(/\/$/, "") + "/fulfilment" + path, {
      method,
      headers: {
        Authorization: "Bearer " + data.session.access_token,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(25000)])
        : AbortSignal.timeout(25000),
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new FulfilmentError(
      "Chưa thể kết nối. Giữ thông tin và thử lại để kiểm tra kết quả.",
    );
  }
  if (!same()) throw new FulfilmentError("Tài khoản đã thay đổi.", 401);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    if (!same()) throw new FulfilmentError("Tài khoản đã thay đổi.", 401);
    if (response.status === 401) void expireAccount();
    throw new FulfilmentError(
      typeof err.message === "string"
        ? err.message
        : "Không thể thực hiện yêu cầu.",
      response.status,
    );
  }
  return { response, same };
}
export async function fulfilmentRequest<T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const { response, same } = await checked(path, method, body, signal);
  const result = await response.json();
  if (!same()) throw new FulfilmentError("Tài khoản đã thay đổi.", 401);
  return result as T;
}
export async function downloadManualProof(id: string) {
  const { response, same } = await checked(
    "/proofs/" + encodeURIComponent(id) + "/file",
  );
  if (
    !/^(application\/pdf|image\/(png|jpeg))(;|$)/i.test(
      response.headers.get("Content-Type") ?? "",
    )
  )
    throw Error("Loại tệp không hợp lệ.");
  const blob = await response.blob();
  if (!same()) throw new FulfilmentError("Tài khoản đã thay đổi.", 401);
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  const n = response.headers
    .get("Content-Disposition")
    ?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  try {
    a.download = n ? decodeURIComponent(n) : "chung-tu-" + id;
  } catch {
    a.download = "chung-tu-" + id;
  }
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function proofFile(file: File) {
  if (
    file.size > 2097152 ||
    !["application/pdf", "image/png", "image/jpeg"].includes(file.type)
  )
    throw Error("Chọn PDF, PNG hoặc JPEG tối đa 2 MB.");
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = () => reject(Error("Không thể đọc tệp."));
    r.readAsDataURL(file);
  });
}
