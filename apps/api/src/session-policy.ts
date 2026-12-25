import { UnauthorizedException } from "@nestjs/common";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function unverifiedClaims(token: string): { sub: string; session_id: string } {
  try {
    if (
      token.length > 16384 ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)
    )
      throw Error();
    const payload = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString("utf8"),
    );
    if (
      typeof payload.sub !== "string" ||
      !uuid.test(payload.sub) ||
      typeof payload.session_id !== "string" ||
      !uuid.test(payload.session_id)
    )
      throw Error();
    return payload;
  } catch {
    throw new UnauthorizedException(
      "Phiên không hợp lệ. Vui lòng đăng nhập lại.",
    );
  }
}
// Format rejection only. Valid-looking tokens still require provider verification.
export function requireSessionTokenFormat(token: string): void {
  unverifiedClaims(token);
}
// Call only after token verification. Decoding by itself does not verify a JWT.
export function verifiedSessionId(token: string, userId: string): string {
  const payload = unverifiedClaims(token);
  if (payload.sub !== userId)
    throw new UnauthorizedException(
      "Phiên không hợp lệ. Vui lòng đăng nhập lại.",
    );
  return payload.session_id;
}
export function requireSessionDeadline(
  value: unknown,
  now = Date.now(),
): string {
  const expires =
    typeof value === "string" || value instanceof Date
      ? new Date(value).getTime()
      : NaN;
  if (!Number.isFinite(expires) || expires <= now)
    throw new UnauthorizedException(
      "Phiên đã hết hạn. Vui lòng đăng nhập lại.",
    );
  return new Date(expires).toISOString();
}
