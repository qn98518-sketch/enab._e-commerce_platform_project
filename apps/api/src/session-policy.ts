import { UnauthorizedException } from '@nestjs/common';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Call only after token verification. Decoding by itself does not verify a JWT.
export function verifiedSessionId(token: string, userId: string): string {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    if (payload.sub !== userId || typeof payload.session_id !== 'string' || !uuid.test(payload.session_id)) throw Error();
    return payload.session_id;
  } catch { throw new UnauthorizedException('Phiên không hợp lệ. Vui lòng đăng nhập lại.'); }
}
export function requireSessionDeadline(value: unknown, now = Date.now()): string {
  const expires = typeof value === 'string' || value instanceof Date ? new Date(value).getTime() : NaN;
  if (!Number.isFinite(expires) || expires <= now) throw new UnauthorizedException('Phiên đã hết hạn. Vui lòng đăng nhập lại.');
  return new Date(expires).toISOString();
}
