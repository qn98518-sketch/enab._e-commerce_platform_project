export function authRedirect(
  view: "signin" | "reset",
  currentOrigin: string,
  configuredOrigin?: string,
) {
  const url = new URL(configuredOrigin || currentOrigin);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw Error("Đường dẫn xác nhận tài khoản chưa được cấu hình đúng.");
  return `${url.origin}/account?view=${view}`;
}
