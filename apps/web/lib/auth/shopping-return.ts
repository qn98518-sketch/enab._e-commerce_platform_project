// Only shopping pages may be resumed after authentication.
export function shoppingReturnTo(value: string | null): string | null {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  )
    return null;
  try {
    const url = new URL(value, "https://enab.invalid");
    if (
      url.origin !== "https://enab.invalid" ||
      url.hash ||
      !(
        /^(?:\/cart|\/checkout|\/shared|\/orders|\/success)$/.test(
          url.pathname,
        ) || /^\/product\/[a-zA-Z0-9_-]+$/.test(url.pathname)
      )
    )
      return null;
    return url.pathname + url.search;
  } catch {
    return null;
  }
}

export function shoppingSignInUrl(returnTo: string) {
  return (
    "/account?" +
    new URLSearchParams({
      view: "signin",
      reason: "shopping",
      next: shoppingReturnTo(returnTo) ?? "/cart",
    })
  );
}
