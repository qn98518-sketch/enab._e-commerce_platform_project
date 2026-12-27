import { languageKey } from "../storage/language";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { accountReturnTo } from "./account-return";
import {
  type DeviceAccount,
  clearSlot,
  rememberAccount,
  forgetLabel,
  storageKey,
  selectionKey,
  selectedSlot,
  savedAccounts,
} from "./device-accounts";
import { rememberRecovery, hasRecovery, clearRecovery } from "./recovery";
import {
  accessibilitySchema,
  accessibilityDefaults,
  type Accessibility,
} from "@enab/shared/account";

export type Account = {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
  shops: { id: string; name: string }[];
  expiresAt: string;
  preferences: { accessibility?: Accessibility };
};
export const sessionChanged = "enab:session-changed";
export const accountUpdated = "enab:account-updated";
export let authLinkError = "";
let client: SupabaseClient | undefined;
let activeSlot = "default";
let account: Account | null = null;
let accountSubject: string | undefined;
let generation = 0;
let accountFlight:
  | {
      ticket: number;
      subject: string;
      token: string;
      promise: Promise<Account | null>;
    }
  | undefined;
let expiryTimer: ReturnType<typeof setTimeout> | undefined;
let expiring = false;
const persistentStorage = {
  getItem: (key: string) => {
    const saved = window.localStorage.getItem(key);
    if (saved !== null) return saved;
    const legacy = window.sessionStorage.getItem(key);
    if (legacy !== null) {
      window.localStorage.setItem(key, legacy);
      window.sessionStorage.removeItem(key);
    }
    return legacy;
  },
  setItem: (key: string, value: string) => {
    window.localStorage.setItem(key, value);
    window.sessionStorage.removeItem(key);
  },
  removeItem: (key: string) => {
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
  },
};
export function currentAccount() {
  return account;
}
export function updateAccountAvatar(ownerId: string, avatarUrl: string | null) {
  if (!account || account.id !== ownerId) return;
  // An older /auth/me response must not overwrite the just-confirmed avatar.
  generation++;
  accountFlight = undefined;
  account = { ...account, avatarUrl };
  saveCurrentLabel();
  window.dispatchEvent(new Event(accountUpdated));
}
export function currentAccountSubject() {
  return accountSubject;
}
export function authConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
function createSessionClient(slot: string, active: boolean) {
  if (!authConfigured())
    throw Error("Đăng nhập chưa khả dụng. Vui lòng liên hệ quản trị viên.");
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: {
        storage: persistentStorage,
        storageKey: storageKey(slot),
        persistSession: true,
        autoRefreshToken: active,
        detectSessionInUrl: active,
      },
    },
  );
}
export function authClient() {
  if (!client) {
    if (typeof localStorage !== "undefined" && authConfigured())
      activeSlot = selectedSlot();
    client = createSessionClient(activeSlot, true);
  }
  return client;
}
function saveCurrentLabel() {
  if (!account || hasRecovery(accountSubject) || leaving) return;
  try {
    if (selectedSlot() === activeSlot) rememberAccount(activeSlot, account);
  } catch {
    /* optional device label */
  }
}
export function clearAccount(
  previousOwnerId?: string | null,
  notify = true,
  clearShared = true,
) {
  if (expiryTimer) clearTimeout(expiryTimer);
  const ownerIds = new Set<string>();
  if (account?.id) ownerIds.add(account.id);
  if (previousOwnerId) ownerIds.add(previousOwnerId);
  if (typeof sessionStorage !== "undefined") {
    // Preserve recovery across a page reload, but retire it on logout/account switch.
    try {
      for (const ownerId of ownerIds) {
        sessionStorage.removeItem("enab.checkout.pending." + ownerId);
        sessionStorage.removeItem("enab.shared.invite." + ownerId);
      }
      for (const key of Object.keys(sessionStorage)) {
        if (
          key.startsWith("enab.checkout.pending.") ||
          key.startsWith("enab.shared.invite.")
        )
          sessionStorage.removeItem(key);
      }
    } catch {}
  }
  generation++;
  accountFlight = undefined;
  account = null;
  accountSubject = undefined;
  if (clearShared)
    for (const key of Object.keys(localStorage)) {
      if (key === languageKey && ["vi", "en"].includes(localStorage.getItem(key) ?? "")) continue;
      if (/^enab[.:-]/.test(key)) localStorage.removeItem(key);
    }
  if (!notify) return;
  window.dispatchEvent(
    new CustomEvent("enab:accessibility-changed", {
      detail: accessibilityDefaults,
    }),
  );
  window.dispatchEvent(new Event(sessionChanged));
}
export async function expireAccount() {
  if (expiring || leaving || activeSlot !== selectedSlot()) return;
  expiring = true;
  forgetLabel(activeSlot);
  clearRecovery();
  clearAccount();
  try {
    await authClient().auth.signOut({ scope: "local" });
  } catch {
    /* Server still rejects the expired session. */
  }
  window.location.assign("/account?view=signin&reason=expired");
}
export async function syncAccount(): Promise<Account | null> {
  if (leaving) return null;
  const { data, error } = await authClient().auth.getSession();
  if (leaving || activeSlot !== selectedSlot()) return null;
  if (error) throw Error("Không thể kiểm tra phiên. Vui lòng thử lại.");
  if (!data.session) {
    if (account || accountFlight) clearAccount();
    return null;
  }
  // Coalesce only the same provider session while a check is in flight. Every
  // later check still reaches the API; authorization and expiry stay server-side.
  if (account && accountSubject !== data.session.user.id) clearAccount();
  if (
    accountFlight?.ticket === generation &&
    accountFlight.subject === data.session.user.id &&
    accountFlight.token === data.session.access_token
  )
    return accountFlight.promise;
  const ticket = ++generation;
  const promise = loadAccount(data.session, ticket);
  accountFlight = {
    ticket,
    subject: data.session.user.id,
    token: data.session.access_token,
    promise,
  };
  try {
    return await promise;
  } finally {
    if (accountFlight?.promise === promise) accountFlight = undefined;
  }
}
function accountResponse(token: string) {
  const base = process.env.NEXT_PUBLIC_API_BASE;
  if (!base) throw Error("Dịch vụ tài khoản chưa khả dụng.");
  return fetch(`${base.replace(/\/$/, "")}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
}
async function loadAccount(
  session: { access_token: string; user: { id: string } },
  ticket: number,
): Promise<Account | null> {
  const response = await accountResponse(session.access_token);
  if (!response.ok) {
    if (response.status === 401 && ticket === generation) await expireAccount();
    if (response.status === 403 && ticket === generation && account)
      clearAccount();
    throw Error(
      response.status === 401
        ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
        : "Không thể tải tài khoản. Vui lòng thử lại.",
    );
  }
  const next = (await response.json()) as Account;
  if (ticket !== generation) return account;
  const remaining = Date.parse(next.expiresAt) - Date.now();
  if (!Number.isFinite(remaining) || remaining <= 0) {
    await expireAccount();
    return null;
  }
  const previousId =
    account?.id ??
    (typeof localStorage !== "undefined"
      ? localStorage.getItem("enab.session.owner")
      : null);
  const switched = Boolean(previousId && previousId !== next.id);
  const changed = account?.id !== next.id;
  if (switched) clearAccount(previousId);
  account = next;
  accountSubject = session.user.id;
  saveCurrentLabel();
  try {
    localStorage.setItem("enab.session.owner", next.id);
  } catch {}
  if (expiryTimer) clearTimeout(expiryTimer);
  expiryTimer = setTimeout(
    () => {
      void expireAccount();
    },
    Math.min(remaining, 2147483647),
  );
  const access = accessibilitySchema.safeParse(next.preferences?.accessibility);
  window.dispatchEvent(
    new CustomEvent("enab:accessibility-changed", {
      detail: access.success ? access.data : accessibilityDefaults,
    }),
  );
  window.dispatchEvent(new Event(changed ? sessionChanged : accountUpdated));
  return account;
}
let switching = false;
let leaving = false;

function leaveForAccount(next: string, initiatedHere = true) {
  leaving = true;
  clearRecovery();
  // A suspended tab may resume after the new account has already saved data.
  clearAccount(undefined, false, initiatedHere);
  void client?.auth.dispose();
  window.location.replace(next);
}

export async function forgetAccount(slot: string) {
  if (slot === selectedSlot() || slot === activeSlot)
    throw Error("Hãy đăng xuất tài khoản đang dùng.");
  const other = createSessionClient(slot, false);
  try {
    // Only revoke the chosen browser session. A network failure must not
    // prevent someone removing their credentials from a shared device.
    await other.auth.signOut({ scope: "local" }).catch(() => {});
  } finally {
    await other.auth.dispose();
    if (slot !== selectedSlot()) clearSlot(slot);
  }
}

export async function switchAccount(
  target: DeviceAccount | { email: string; password: string },
  destination = "/seller",
) {
  if (switching || leaving) throw Error("Đang chuyển tài khoản.");
  const existing = "slot" in target;
  const slot = existing ? target.slot : crypto.randomUUID();
  const start = selectedSlot();
  if (start !== activeSlot || slot === start)
    throw Error("Phiên đã thay đổi. Hãy tải lại trang.");
  if (
    existing &&
    !savedAccounts().some((p) => p.slot === slot && p.id === target.id)
  )
    throw Error("Tài khoản đã được gỡ khỏi thiết bị.");
  const other = createSessionClient(slot, false);
  switching = true;
  let discard = !existing;
  try {
    const result = existing
      ? await other.auth.getSession()
      : await other.auth.signInWithPassword(target);
    const session = result.data.session;
    if (
      result.error &&
      (!result.error.status ||
        result.error.status >= 500 ||
        result.error.status === 429)
    )
      throw Error("Chưa kết nối được dịch vụ đăng nhập. Vui lòng thử lại.");
    if (result.error || !session) {
      discard = true;
      throw Error(
        existing
          ? "Phiên đã hết hạn. Hãy đăng nhập lại tài khoản này."
          : "Email hoặc mật khẩu không đúng, hoặc email chưa được xác nhận.",
      );
    }
    // Never select an account based on browser metadata alone.
    const response = await accountResponse(session.access_token).catch(() => {
      throw Error("Không thể kết nối. Vui lòng kiểm tra mạng và thử lại.");
    });
    if (response.status === 401 || response.status === 403) {
      discard = true;
      throw Error("Phiên không còn hợp lệ. Vui lòng đăng nhập lại.");
    }
    if (!response.ok)
      throw Error("Không thể kiểm tra tài khoản. Hãy thử lại sau.");
    const profile: Account = await response.json();
    if (
      !profile.id ||
      (existing && profile.id !== target.id) ||
      !(Date.parse(profile.expiresAt) > Date.now())
    ) {
      discard = true;
      throw Error("Tài khoản hoặc phiên đã thay đổi. Vui lòng đăng nhập lại.");
    }
    if (
      start !== selectedSlot() ||
      (existing &&
        !savedAccounts().some((p) => p.slot === slot && p.id === target.id))
    )
      throw Error("Tài khoản đã thay đổi ở thẻ khác. Hãy tải lại trang.");
    rememberAccount(slot, profile);
    localStorage.setItem(selectionKey(), slot);
    discard = false;
    leaveForAccount(
      destination === "/account"
        ? destination
        : (accountReturnTo(destination) ?? "/seller"),
    );
  } finally {
    await other.auth.dispose();
    if (discard && selectedSlot() !== slot) clearSlot(slot);
    switching = false;
  }
}
export async function signOut() {
  const { error } = await authClient().auth.signOut({ scope: "global" });
  if (error) throw Error("Chưa thể đăng xuất. Vui lòng thử lại.");
  clearRecovery();
  clearAccount();
}
export function observeAuth() {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  if (hash.has("error") || hash.has("error_code"))
    authLinkError =
      "Liên kết không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu khôi phục lại.";
  // Legacy email strings and seller shortcuts are never accepted as authentication.
  if (
    !localStorage.getItem("auth-storage-migrated-v1") ||
    localStorage.getItem("enab.buyer-session")
  ) {
    clearAccount();
    localStorage.setItem("auth-storage-migrated-v1", "true");
  }
  if (!authConfigured()) return () => {};
  function changedElsewhere() {
    if (leaving || activeSlot === selectedSlot()) return;
    leaveForAccount(
      window.location.pathname === "/seller" ? "/seller" : "/account",
      false,
    );
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === selectionKey()) changedElsewhere();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("pageshow", changedElsewhere);
  const checkExpiry = () => {
    if (activeSlot !== selectedSlot()) return changedElsewhere();
    if (account && Date.now() >= Date.parse(account.expiresAt))
      void expireAccount();
    else void syncAccount().catch(() => {});
  };
  const onVisibility = () => {
    if (document.visibilityState === "visible") checkExpiry();
  };
  window.addEventListener("focus", checkExpiry);
  document.addEventListener("visibilitychange", onVisibility);
  const { data } = authClient().auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY" && session) rememberRecovery(session);
    if (event === "SIGNED_OUT") {
      forgetLabel(activeSlot);
      clearRecovery();
      clearAccount();
      return;
    }
    // Defer SDK calls outside its auth-state callback lock.
    if (
      [
        "INITIAL_SESSION",
        "SIGNED_IN",
        "TOKEN_REFRESHED",
        "USER_UPDATED",
        "PASSWORD_RECOVERY",
      ].includes(event)
    ) {
      setTimeout(() => {
        void syncAccount().catch(() => {});
      }, 0);
    }
  });
  return () => {
    data.subscription.unsubscribe();
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pageshow", changedElsewhere);
    window.removeEventListener("focus", checkExpiry);
    document.removeEventListener("visibilitychange", onVisibility);
    if (expiryTimer) clearTimeout(expiryTimer);
  };
}
