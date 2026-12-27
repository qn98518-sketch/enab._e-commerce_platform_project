import {
  authClient,
  currentAccount,
  currentAccountSubject,
  expireAccount,
} from "@/lib/auth/session";
export class WorkspaceError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: { field: string; message: string }[] = [],
    readonly applicationId?: string,
  ) {
    super(message);
  }
}
export async function workspaceRequest<T>(
  path: string,
  init: RequestInit = {},
  prefix: "workspace" | "seller-tools" | "b2b" = "workspace",
): Promise<T> {
  // Capture the entity scope before waiting for Auth: navigation may change it.
  const routeShop = new URLSearchParams(location.search).get("shopId");
  const shop =
    routeShop ??
    (["/review", "/admin"].includes(location.pathname)
      ? undefined
      : currentAccount()?.shops[0]?.id);
  const scopeChanged = () =>
    new URLSearchParams(location.search).get("shopId") !== routeShop;
  const actor = currentAccount()?.id,
    subject = currentAccountSubject(),
    { data } = await authClient().auth.getSession();
  if (
    !actor ||
    !data.session ||
    data.session.user.id !== subject ||
    currentAccount()?.id !== actor
  )
    throw new WorkspaceError("Vui lòng đăng nhập để tiếp tục.", 401);
  if (scopeChanged())
    throw new WorkspaceError(
      "Gian hàng đã thay đổi. Vui lòng thử lại tại gian hàng hiện tại.",
      409,
    );
  const base = process.env.NEXT_PUBLIC_API_BASE;
  if (!base) throw new WorkspaceError("Dịch vụ chưa được cấu hình.", 503);
  const u = new URL(
    base.replace(/\/$/, "") + "/" + prefix + path,
    location.origin,
  );
  if (
    prefix !== "b2b" &&
    shop &&
    !u.searchParams.has("shopId") &&
    !(prefix === "seller-tools" && path.startsWith("/delegations"))
  )
    u.searchParams.set("shopId", shop);
  let r: Response;
  try {
    r = await fetch(u, {
      ...init,
      headers: {
        Authorization: "Bearer " + data.session.access_token,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new WorkspaceError(
      "Chưa nhận được kết quả. Giữ nội dung và thử lại sau khi kiểm tra trạng thái.",
      0,
    );
  }
  if (currentAccount()?.id !== actor || currentAccountSubject() !== subject)
    throw new WorkspaceError("Tài khoản đã thay đổi.", 401);
  if (scopeChanged())
    throw new WorkspaceError(
      "Gian hàng đã thay đổi. Vui lòng tải lại dữ liệu.",
      409,
    );
  const binary =
    r.ok &&
    ["image/webp", "image/jpeg", "image/png", "application/pdf"].includes(
      (r.headers.get("Content-Type") ?? "").split(";")[0],
    );
  const value = binary ? await r.blob() : await r.json().catch(() => ({}));
  if (currentAccount()?.id !== actor || currentAccountSubject() !== subject)
    throw new WorkspaceError("Tài khoản đã thay đổi.", 401);
  if (scopeChanged())
    throw new WorkspaceError(
      "Gian hàng đã thay đổi. Vui lòng tải lại dữ liệu.",
      409,
    );
  if (!r.ok) {
    if (r.status === 401) void expireAccount();
    throw new WorkspaceError(
      typeof value.message === "string"
        ? value.message
        : "Chưa thể xử lý yêu cầu.",
      r.status,
      Array.isArray(value.fields)
        ? value.fields.filter(
            (f: unknown) =>
              !!f &&
              typeof f === "object" &&
              "field" in f &&
              typeof f.field === "string" &&
              "message" in f &&
              typeof f.message === "string",
          )
        : [],
      typeof value.applicationId === "string" ? value.applicationId : undefined,
    );
  }
  return value as T;
}
export const readWorkspaceBlob = (path: string) => workspaceRequest<Blob>(path);
export async function downloadWorkspaceAttachment(path: string, name: string) {
  const blob = await readWorkspaceBlob(path),
    u = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = u;
  a.download = name.replace(/[\x00-\x1f/\\]/g, "_");
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 3000);
}
// Only product draft recovery is cached, scoped to the verified business account.
export function readDraftRecovery<T>(key: string, fallback: T): T {
  const actor = currentAccount()?.id;
  if (!actor) return fallback;
  try {
    return (
      JSON.parse(
        localStorage.getItem("enab:workspace:" + actor + ":" + key) ?? "null",
      ) ?? fallback
    );
  } catch {
    return fallback;
  }
}
export function writeDraftRecovery(key: string, value: unknown) {
  const actor = currentAccount()?.id;
  if (actor)
    localStorage.setItem(
      "enab:workspace:" + actor + ":" + key,
      JSON.stringify(value),
    );
}

export const sellerToolsRequest = <T>(path: string, init: RequestInit = {}) =>
  workspaceRequest<T>(path, init, "seller-tools");
