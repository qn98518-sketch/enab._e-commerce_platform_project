import { privateRequest } from "@/lib/api/private-request";
export const cmsRequest = <T>(path: string, init: RequestInit = {}) =>
  privateRequest<T>(path, init, "cms");
