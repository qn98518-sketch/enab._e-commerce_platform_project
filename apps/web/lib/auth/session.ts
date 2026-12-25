import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { rememberRecovery, clearRecovery } from "./recovery";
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
export function authClient() {
  if (!authConfigured())
    throw Error("Đăng nhập chưa khả dụng. Vui lòng liên hệ quản trị viên.");
  if (!client)
    client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: {
          storage: persistentStorage,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      },
    );
  return client;
}
export function clearAccount(previousOwnerId?: string | null) {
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
  for (const key of Object.keys(localStorage)) {
    if (/^enab[.:-]/.test(key)) localStorage.removeItem(key);
  }
  window.dispatchEvent(
    new CustomEvent("enab:accessibility-changed", {
      detail: accessibilityDefaults,
    }),
  );
  window.dispatchEvent(new Event(sessionChanged));
}
export async function expireAccount() {
  if (expiring) return;
  expiring = true;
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
  const { data, error } = await authClient().auth.getSession();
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
async function loadAccount(
  session: { access_token: string; user: { id: string } },
  ticket: number,
): Promise<Account | null> {
  const base = process.env.NEXT_PUBLIC_API_BASE;
  if (!base) throw Error("Dịch vụ tài khoản chưa khả dụng.");
  const response = await fetch(`${base.replace(/\/$/, "")}/auth/me`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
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
  const checkExpiry = () => {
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
    window.removeEventListener("focus", checkExpiry);
    document.removeEventListener("visibilitychange", onVisibility);
    if (expiryTimer) clearTimeout(expiryTimer);
  };
}
