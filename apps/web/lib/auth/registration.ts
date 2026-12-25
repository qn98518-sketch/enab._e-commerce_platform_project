export const registrationUnavailable =
  "Không thể tạo tài khoản mới với email này. Nếu đã đăng ký, hãy đăng nhập hoặc khôi phục mật khẩu.";
export const registrationPending =
  "Yêu cầu đã được tiếp nhận. Nếu email đủ điều kiện đăng ký, bạn sẽ nhận được thư xác nhận. Nếu đã có tài khoản, hãy đăng nhập hoặc khôi phục mật khẩu.";

export function registrationOutcome(result: {
  data: { user: { identities?: unknown[] } | null; session: unknown | null };
  error: { code?: string; status?: number } | null;
}): "signed-in" | "confirmation" {
  if (result.error) {
    if (
      ["user_already_exists", "email_exists"].includes(result.error.code ?? "")
    )
      throw Error(registrationUnavailable);
    if (
      result.error.status === 429 ||
      result.error.code?.includes("rate_limit")
    )
      throw Error("Bạn đã gửi quá nhiều yêu cầu. Vui lòng đợi rồi thử lại.");
    throw Error("Chưa thể đăng ký. Vui lòng thử lại sau.");
  }
  if (!result.data.user) throw Error("Chưa thể đăng ký. Vui lòng thử lại sau.");
  // Supabase may deliberately return an obfuscated user for an existing email.
  // Do not claim an account was created, query private users or expose their details.
  if (!result.data.session && result.data.user.identities?.length === 0)
    throw Error(registrationUnavailable);
  return result.data.session ? "signed-in" : "confirmation";
}
