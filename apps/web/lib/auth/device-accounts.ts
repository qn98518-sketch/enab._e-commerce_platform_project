import type { Account } from "./session";

// Only display information lives in this directory. Each session is managed
// by Supabase under its own storageKey, including refresh-token rotation.
export type DeviceAccount = Pick<
  Account,
  "id" | "email" | "displayName" | "avatarUrl" | "expiresAt"
> & {
  slot: string;
  shopName?: string;
};
export const deviceAccountsChanged = "enab:device-accounts";
const validSlot = (s: string) =>
  s === "default" || /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(s);
function prefix() {
  return (
    "sb-" +
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split(".")[0] +
    "-auth-token"
  );
}
export function storageKey(slot: string) {
  if (!validSlot(slot)) throw Error("Tài khoản không hợp lệ.");
  return prefix() + (slot === "default" ? "" : "-account-" + slot);
}
const directory = () => prefix() + "-profile-";
export const selectionKey = () => prefix() + "-selected";
export function selectedSlot() {
  const selected = localStorage.getItem(selectionKey()) ?? "default";
  return validSlot(selected) ? selected : "default";
}
export function savedAccounts(): DeviceAccount[] {
  const result: DeviceAccount[] = [];
  if (
    typeof localStorage === "undefined" ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL
  )
    return result;
  const start = directory();
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(start)) continue;
    const slot = key.slice(start.length);
    if (!validSlot(slot)) continue;
    try {
      const p = JSON.parse(localStorage.getItem(key) ?? "null");
      if (
        !p ||
        typeof p.id !== "string" ||
        typeof p.email !== "string" ||
        typeof p.displayName !== "string" ||
        !Number.isFinite(Date.parse(p.expiresAt))
      )
        continue;
      const avatarUrl =
        typeof p.avatarUrl === "string" &&
        p.avatarUrl.startsWith(
          process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "") +
            "/storage/v1/object/public/account-avatars/",
        )
          ? p.avatarUrl
          : null;
      result.push({
        slot,
        id: p.id,
        email: p.email,
        displayName: p.displayName,
        avatarUrl,
        shopName: typeof p.shopName === "string" ? p.shopName : undefined,
        expiresAt: p.expiresAt,
      });
    } catch {
      /* An unreadable label must never be used as a session. */
    }
  }
  return result;
}
export function forgetLabel(slot: string) {
  localStorage.removeItem(directory() + slot);
  window.dispatchEvent(new Event(deviceAccountsChanged));
}
export function clearSlot(slot: string) {
  const key = storageKey(slot);
  for (const suffix of ["", "-user", "-code-verifier"]) {
    localStorage.removeItem(key + suffix);
    sessionStorage.removeItem(key + suffix);
  }
  forgetLabel(slot);
}
export function rememberAccount(slot: string, profile: Account) {
  const { id, email, displayName, avatarUrl, expiresAt } = profile;
  const value = JSON.stringify({
    id,
    email,
    displayName,
    avatarUrl,
    expiresAt,
    shopName: profile.shops?.[0]?.name,
  });
  const key = directory() + slot;
  if (localStorage.getItem(key) !== value) {
    localStorage.setItem(key, value);
    window.dispatchEvent(new Event(deviceAccountsChanged));
  }
  for (const old of savedAccounts()) {
    if (old.id === id && old.slot !== slot && old.slot !== selectedSlot())
      clearSlot(old.slot);
  }
}
