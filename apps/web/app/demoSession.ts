// These identities are for the local prototype only. They are not authentication.
export type DemoRole = "buyer" | "seller" | "reviewer" | "policy-owner";
export const DEMO_SESSION_KEY = "enab.demo-session";

export function readDemoSession(): DemoRole | null {
  if (process.env.NODE_ENV !== "development" || typeof window === "undefined")
    return null;
  const role = sessionStorage.getItem(DEMO_SESSION_KEY);
  return role === "buyer" || role === "seller" || role === "reviewer" || role === "policy-owner"
    ? role
    : null;
}

export function writeDemoSession(role: DemoRole | null) {
  if (process.env.NODE_ENV !== "development") return;
  if (role) sessionStorage.setItem(DEMO_SESSION_KEY, role);
  else sessionStorage.removeItem(DEMO_SESSION_KEY);
}
