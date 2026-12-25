import {
  emailSchema,
  passwordSchema,
  profileSchema,
} from "@enab/shared/account";

export function authFieldErrors(
  data: FormData,
  view: string,
  recoveryReady: boolean,
) {
  const errors: Record<string, string> = {};
  const value = (key: string) => String(data.get(key) ?? "");
  if (view !== "reset" || !recoveryReady) {
    if (!emailSchema.safeParse(value("email").trim()).success)
      errors.email = "Nhập địa chỉ email hợp lệ.";
  }
  if (
    view === "register" &&
    !profileSchema.safeParse({ displayName: value("name") }).success
  )
    errors.name = "Nhập tên hiển thị, tối đa 64 ký tự.";
  if (view === "reset" && !recoveryReady) {
    if (!/^[0-9]{6,10}$/.test(value("code").trim()))
      errors.code = "Nhập mã xác minh 6–10 chữ số trong email.";
  } else if (view !== "recover") {
    const password = value("password");
    if (view === "signin") {
      if (!password || password.length > 128)
        errors.password = "Nhập mật khẩu, tối đa 128 ký tự.";
    } else if (!passwordSchema.safeParse(password).success)
      errors.password = "Mật khẩu cần từ 12 đến 128 ký tự.";
    if (
      (view === "register" || view === "reset") &&
      (!value("confirm") || password !== value("confirm"))
    )
      errors.confirm = "Mật khẩu xác nhận chưa khớp.";
  }
  return errors;
}
