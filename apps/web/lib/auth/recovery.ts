import type { Session } from "@supabase/supabase-js";
const key = "enab.password-recovery";
export const recoveryChanged = "enab:recovery-changed";
export function rememberRecovery(session: Session) {
  sessionStorage.setItem(
    key,
    JSON.stringify({
      userId: session.user.id,
      expiresAt: (session.expires_at ?? 0) * 1000,
    }),
  );
  window.dispatchEvent(new Event(recoveryChanged));
}
// This marker restores the form after reload. Supabase enforces OTP/token validity.
export function hasRecovery(userId: string | undefined) {
  try {
    const x = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return (
      !!userId &&
      x?.userId === userId &&
      typeof x.expiresAt === "number" &&
      x.expiresAt > Date.now()
    );
  } catch {
    return false;
  }
}
export function clearRecovery() {
  sessionStorage.removeItem(key);
  window.dispatchEvent(new Event(recoveryChanged));
}
