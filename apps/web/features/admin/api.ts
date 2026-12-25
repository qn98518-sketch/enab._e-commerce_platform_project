import { privateRequest } from "@/lib/api/private-request";
export { PrivateRequestError as AdminError } from "@/lib/api/private-request";
export const adminRequest = <T>(
  path: string,
  init: RequestInit = {},
  prefix: "admin" | "academy" | "b2b" | "community" | "cms" = "admin",
) => privateRequest<T>(path, init, prefix);
export const academyRequest = <T>(path: string, init: RequestInit = {}) =>
  privateRequest<T>(path, init, "academy");
export const cmsRequest = <T>(path: string, init: RequestInit = {}) =>
  privateRequest<T>(path, init, "cms");

export function csvCell(value: unknown) {
  let s = String(value ?? "");
  if (/^[\s]*[=+@-]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
