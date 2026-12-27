import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { createClient, type User } from "@supabase/supabase-js";
import { accountAvatarUrl } from "./account-avatar";
import type { Pool } from "pg";
import {
  verifiedSessionId,
  requireSessionDeadline,
  requireSessionTokenFormat,
} from "./session-policy";
export type AuthContext = {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
  expiresAt: string;
  user: User;
  token: string;
  preferences: Record<string, unknown>;
};
export type AuthRequest = { auth: AuthContext };
export function providerClient() {
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key)
    throw new ServiceUnavailableException(
      "Dịch vụ xác thực chưa được cấu hình.",
    );
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export function createAuthGuard(
  pool: Pool,
  provider: typeof providerClient = providerClient,
) {
  return class AuthGuard implements CanActivate {
    async canActivate(context: ExecutionContext) {
      const request = context
        .switchToHttp()
        .getRequest<AuthRequest & { headers: { authorization?: string } }>();
      const token = /^Bearer ([^\s]+)$/.exec(
        request.headers.authorization ?? "",
      )?.[1];
      if (!token) throw new UnauthorizedException("Vui lòng đăng nhập.");
      requireSessionTokenFormat(token);
      let result;
      try {
        result = await provider().auth.getUser(token);
      } catch {
        throw new ServiceUnavailableException(
          "Dịch vụ xác thực đang gián đoạn.",
        );
      }
      const user = result.data.user;
      // The SDK can return a retryable error instead of throwing it. Do not
      // turn an upstream outage/rate limit into 401: the web clears sessions on 401.
      if (
        result.error &&
        (!result.error.status ||
          result.error.status >= 500 ||
          result.error.status === 429)
      )
        throw new ServiceUnavailableException(
          "Dịch vụ xác thực đang gián đoạn. Vui lòng thử lại.",
        );
      if (result.error || !user?.email || !user.email_confirmed_at)
        throw new UnauthorizedException(
          "Phiên không hợp lệ hoặc email chưa xác minh.",
        );
      const session = verifiedSessionId(token, user.id);
      let deadline;
      try {
        deadline = await pool.query(
          "SELECT enab.auth_session_deadline($1::uuid,$2::uuid) AS deadline,to_regclass('enab.admin_visit') AS visits",
          [user.id, session],
        );
      } catch {
        throw new ServiceUnavailableException(
          "Dịch vụ tài khoản chưa sẵn sàng. Vui lòng thử lại sau.",
        );
      }
      const expiresAt = requireSessionDeadline(deadline.rows[0]?.deadline);
      if (deadline.rows[0]?.visits) {
        const invalid = await pool
          .query(
            "SELECT 1 WHERE enab.admin_session_revoked($1::uuid)",
            [session],
          )
          .catch(() => {
            throw new ServiceUnavailableException(
              "Không kiểm tra được trạng thái phiên.",
            );
          });
        if (invalid.rowCount)
          throw new UnauthorizedException("Phiên truy cập đã bị thu hồi.");
      }
      try {
        const bound = await pool.query(
          "SELECT * FROM enab.bind_auth_account($1,$2,$3,$4)",
          [
            `${process.env.SUPABASE_URL!.replace(/\/$/, "")}/auth/v1`,
            user.id,
            user.email,
            String(user.user_metadata?.display_name ?? "")
              .replace(/[\u0000-\u001f\u007f]/g, "")
              .trim()
              .slice(0, 64) || user.email.split("@")[0],
          ],
        );
        if (!bound.rows[0])
          throw new ForbiddenException(
            "Tài khoản đã khóa hoặc ngừng hoạt động.",
          );
        const profile = bound.rows[0];
        const details = await pool.query(
          "SELECT preferences,avatar_key,updated_at FROM enab.account WHERE id=$1 AND status='active'",
          [profile.id],
        );
        if (!details.rows[0])
          throw new ForbiddenException("Tài khoản không còn hoạt động.");
        request.auth = {
          id: profile.id,
          email: profile.email,
          displayName: profile.display_name,
          avatarUrl: accountAvatarUrl(
            details.rows[0].avatar_key,
            details.rows[0].updated_at,
            user.id,
          ),
          preferences: details.rows[0].preferences,
          user,
          token,
          expiresAt,
        };
      } catch (e) {
        if (e instanceof ForbiddenException) throw e;
        throw new ServiceUnavailableException(
          "Không thể tải tài khoản. Vui lòng thử lại.",
        );
      }
      return true;
    }
  };
}
