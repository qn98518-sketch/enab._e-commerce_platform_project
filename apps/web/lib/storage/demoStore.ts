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

export const demoSessionKey = "enab.buyer-session";
export const demoSessionChanged = "enab:session-changed";
const preservedDemoKeys = new Set([
  "enab.published",
  "enab.size",
  "enab.contrast",
  "enab.motion",
  "enab:seller:shop",
]);

export function updateDemoSession(email: string, name?: string) {
  const next = email.trim().toLowerCase();
  const stored = readLocal<unknown>(demoSessionKey, "");
  const previous =
    typeof stored === "string" ? stored.trim().toLowerCase() : "";
  // Retain guest selections at first sign-in. Orders can contain delivery details.
  const guestSignIn = next && !previous && (stored === "" || stored === null);
  if (!next || next !== previous) {
    const keys = Object.keys(localStorage).filter(
      (key) =>
        /^enab[.:-]/.test(key) &&
        !preservedDemoKeys.has(key) &&
        !(guestSignIn && key === "enab.cart") &&
        !key.startsWith("enab:seller:shop:"),
    );
    for (const key of keys) {
      if (key !== demoSessionKey) localStorage.removeItem(key);
    }
    if (next) writeLocal(demoSessionKey, next);
    else localStorage.removeItem(demoSessionKey);
  }
  if (name) writeLocal("enab.name", name);
  window.dispatchEvent(new Event(demoSessionChanged));
}
