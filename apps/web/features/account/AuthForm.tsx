"use client";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import {
  registrationOutcome,
  registrationPending,
} from "@/lib/auth/registration";
import { authRedirect } from "@/lib/auth/redirects";
import {
  authClient,
  authConfigured,
  syncAccount,
  authLinkError,
  signOut,
} from "@/lib/auth/session";
import {
  rememberRecovery,
  hasRecovery,
  clearRecovery,
  recoveryChanged,
} from "@/lib/auth/recovery";
import {
  emailSchema,
  passwordSchema,
  profileSchema,
} from "@enab/shared/account";

const credentials = z.object({ email: emailSchema, password: passwordSchema });
export default function AuthForm({
  view,
  go,
}: {
  view: string;
  go: (path: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [recoveryReady, setRecoveryReady] = useState(false);
  useEffect(() => {
    let live = true;
    const refresh = () => {
      if (!authConfigured()) return;
      void authClient()
        .auth.getSession()
        .then(({ data }) => {
          if (live) setRecoveryReady(hasRecovery(data.session?.user.id));
        });
    };
    refresh();
    if (authLinkError) setError(authLinkError);
    window.addEventListener(recoveryChanged, refresh);
    return () => {
      live = false;
      window.removeEventListener(recoveryChanged, refresh);
    };
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const auth = authClient().auth;
      const email = String(data.get("email") ?? "").trim();
      const password = String(data.get("password") ?? "");
      const callback = authRedirect(
        "signin",
        location.origin,
        process.env.NEXT_PUBLIC_AUTH_SITE_URL,
      );
      if (view === "recover") {
        emailSchema.parse(email);
        const result = await auth.resetPasswordForEmail(email, {
          redirectTo: authRedirect(
            "reset",
            location.origin,
            process.env.NEXT_PUBLIC_AUTH_SITE_URL,
          ),
        });
        if (result.error) throw result.error;
        setNotice(
          "Nếu email hợp lệ, bạn sẽ nhận được hướng dẫn đặt lại mật khẩu.",
        );
      } else if (view === "reset") {
        if (!recoveryReady) {
          emailSchema.parse(email);
          const token = z
            .string()
            .regex(/^[0-9]{6,10}$/, "Nhập mã xác minh trong email.")
            .parse(String(data.get("code") ?? "").trim());
          const result = await auth.verifyOtp({
            email,
            token,
            type: "recovery",
          });
          if (result.error || !result.data.session)
            throw Error(
              "Mã không đúng, đã hết hạn hoặc đã được sử dụng. Vui lòng yêu cầu mã mới.",
            );
          rememberRecovery(result.data.session);
          setRecoveryReady(true);
          setNotice("Đã xác minh. Bạn có thể đặt mật khẩu mới.");
          return;
        }
        const verified = await auth.getUser();
        if (verified.error || !hasRecovery(verified.data.user?.id)) {
          setRecoveryReady(false);
          throw Error("Phiên khôi phục đã hết hạn. Vui lòng yêu cầu mã mới.");
        }
        credentials.shape.password.parse(password);
        if (password !== data.get("confirm"))
          throw Error("Mật khẩu xác nhận chưa khớp.");
        const result = await auth.updateUser({ password });
        if (result.error) throw result.error;
        clearRecovery();
        await signOut();
        go("/account?view=signin");
      } else if (view === "register") {
        credentials.parse({ email, password });
        const name = profileSchema.parse({
          displayName: data.get("name"),
        }).displayName;
        if (password !== data.get("confirm"))
          throw Error("Mật khẩu xác nhận chưa khớp.");
        const result = await auth.signUp({
          email,
          password,
          options: { data: { display_name: name }, emailRedirectTo: callback },
        });
        const outcome = registrationOutcome(result);
        if (outcome === "signed-in") {
          await syncAccount();
          go("/account");
        } else setNotice(registrationPending);
      } else {
        emailSchema.parse(email);
        if (!password) throw Error("Nhập mật khẩu.");
        const result = await auth.signInWithPassword({ email, password });
        if (result.error)
          throw Error(
            "Email hoặc mật khẩu không đúng, hoặc email chưa được xác nhận.",
          );
        await syncAccount();
        go("/account");
      }
      form.reset();
    } catch (e) {
      setError(
        e instanceof z.ZodError
          ? e.issues[0].message
          : e instanceof Error && !("status" in e)
            ? e.message
            : "Không thể thực hiện yêu cầu. Vui lòng thử lại sau.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="ck-panel buyer-form" onSubmit={submit} aria-busy={busy}>
      {view === "signin" &&
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("reason") ===
          "expired" && (
          <p role="status">Phiên đã hết hạn. Vui lòng đăng nhập lại.</p>
        )}
      {!authConfigured() && (
        <p role="status">
          Chức năng tài khoản đang chờ cấu hình dịch vụ xác thực.
        </p>
      )}
      {view === "register" && (
        <label>
          Tên hiển thị
          <input name="name" autoComplete="name" maxLength={64} required />
        </label>
      )}
      {(view !== "reset" || !recoveryReady) && (
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
      )}
      {view === "reset" && !recoveryReady && (
        <>
          <p>
            Mở liên kết khôi phục trong email hoặc nhập mã xác minh nếu email có
            mã.
          </p>
          <label>
            Mã xác minh
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6,10}"
              maxLength={10}
              required
            />
          </label>
          <a href="/account?view=recover">Yêu cầu mã mới</a>
        </>
      )}
      {view !== "recover" && (view !== "reset" || recoveryReady) && (
        <label>
          Mật khẩu
          <input
            name="password"
            type="password"
            autoComplete={
              view === "signin" ? "current-password" : "new-password"
            }
            minLength={view === "signin" ? 1 : 12}
            maxLength={128}
            required
          />
        </label>
      )}
      {(view === "register" || (view === "reset" && recoveryReady)) && (
        <label>
          Xác nhận mật khẩu
          <input
            name="confirm"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
          />
        </label>
      )}
      {error && (
        <p className="ck-alert ck-error" role="alert">
          {error}
        </p>
      )}
      <p role="status">{notice}</p>
      {view === "recover" && notice && (
        <a href="/account?view=reset">Tôi đã có mã xác minh</a>
      )}
      <button className="ck-button" disabled={busy || !authConfigured()}>
        {busy
          ? "Đang xử lý…"
          : view === "reset" && !recoveryReady
            ? "Xác minh mã"
            : ((
                {
                  register: "Đăng ký",
                  recover: "Gửi hướng dẫn khôi phục",
                  reset: "Lưu mật khẩu mới",
                } as Record<string, string>
              )[view] ?? "Đăng nhập")}
      </button>
      <div className="ck-inline">
        <a href="/account?view=signin">Đăng nhập</a>
        <a href="/account?view=register">Đăng ký</a>
        <a href="/account?view=recover">Quên mật khẩu</a>
      </div>
    </form>
  );
}
