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
export function clearAccount() {
  if (expiryTimer) clearTimeout(expiryTimer);
  if (account && typeof sessionStorage !== "undefined") {
    // Preserve recovery across a page reload, but retire it on logout/account switch.
    try {
      sessionStorage.removeItem("enab.checkout.pending." + account.id);
    } catch {}
  }
  generation++;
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
  const ticket = ++generation;
  const { data, error } = await authClient().auth.getSession();
  if (error) throw Error("Không thể kiểm tra phiên. Vui lòng thử lại.");
  if (!data.session) {
    if (ticket === generation && account) clearAccount();
    return null;
  }
  if (ticket !== generation) return account;
  // Never retain the previous buyer's data when the provider identity changes.
  if (account && accountSubject !== data.session.user.id) {
    clearAccount();
    return syncAccount();
  }
  const base = process.env.NEXT_PUBLIC_API_BASE;
  if (!base) throw Error("Dịch vụ tài khoản chưa khả dụng.");
  const response = await fetch(`${base.replace(/\/$/, "")}/auth/me`, {
    headers: { Authorization: `Bearer ${data.session.access_token}` },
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
  if (switched) clearAccount();
  account = next;
  accountSubject = data.session.user.id;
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
