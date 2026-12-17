// Browser-only persistence for the offline demo. Keep API I/O in domain gateways.
export function readLocal<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function writeLocal(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}
export function tryWrite(key: string, value: unknown) {
  try {
    writeLocal(key, value);
    return true;
  } catch {
    return false;
  }
}
