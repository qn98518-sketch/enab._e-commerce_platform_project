export function validateApiBase(base) {
  if (!base) return;
  if (base === "/api/backend") return;
  let url;
  try {
    url = new URL(base);
  } catch {
    throw new Error(
      "NEXT_PUBLIC_API_BASE must be an absolute HTTPS backend URL (HTTP is allowed on loopback).",
    );
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    /[?#\\\s]/.test(base) ||
    !/^https?:\/\//.test(base)
  )
    throw new Error(
      "Use a credential-free HTTPS API URL. HTTP is only allowed on loopback.",
    );
}
