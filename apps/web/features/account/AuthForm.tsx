"use client";
import {
  useEffect,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
} from "react";
import { Eye, EyeOff } from "lucide-react";
import { authFieldErrors } from "./auth-validation";
import { z } from "zod";
import {
  registrationOutcome,
  registrationPending,
} from "@/lib/auth/registration";
import { authRedirect } from "@/lib/auth/redirects";
import { shoppingReturnTo } from "@/lib/auth/shopping-return";
import { accountReturnTo } from "@/lib/auth/account-return";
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
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const next =
    typeof window === "undefined"
      ? null
      : accountReturnTo(
          new URLSearchParams(window.location.search).get("next"),
        );
  const authPath = (target: string) =>
    "/account?" +
    new URLSearchParams({
      view: target,
      ...(next
        ? { next, reason: shoppingReturnTo(next) ? "shopping" : "workspace" }
        : {}),
    });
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
    const issues = authFieldErrors(data, view, recoveryReady);
    setFieldErrors(issues);
    setError("");
    setNotice("");
    if (Object.keys(issues).length) {
      const first = Array.from(form.elements).find(
        (e) => e instanceof HTMLInputElement && issues[e.name],
      );
      if (first instanceof HTMLElement) first.focus();
      return;
    }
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
          go(next ?? "/account");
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
        go(next ?? "/account");
      }
      form.reset();
      setVisible({});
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
  function field(
    name: string,
    label: string,
    props: InputHTMLAttributes<HTMLInputElement>,
  ) {
    const id = `auth-${view}-${name}`;
    const password = name === "password" || name === "confirm";
    const hint = name === "password" && view !== "signin";
    const message = fieldErrors[name];
    return (
      <div className="auth-field">
        <label htmlFor={id}>{label}</label>
        <div className="auth-input-wrap">
          <input
            {...props}
            id={id}
            name={name}
            type={password ? (visible[name] ? "text" : "password") : props.type}
            className={password ? "auth-password" : undefined}
            required
            disabled={busy}
            aria-invalid={message ? true : undefined}
            aria-describedby={
              [message ? `${id}-error` : "", hint ? `${id}-hint` : ""]
                .filter(Boolean)
                .join(" ") || undefined
            }
          />
          {password && (
            <button
              className="auth-toggle"
              type="button"
              disabled={busy}
              aria-controls={id}
              aria-label={`${visible[name] ? "Ẩn" : "Hiện"} ${name === "confirm" ? "mật khẩu xác nhận" : "mật khẩu"}`}
              aria-pressed={!!visible[name]}
              onClick={() =>
                setVisible((old) => ({ ...old, [name]: !old[name] }))
              }
            >
              {visible[name] ? (
                <EyeOff size={20} aria-hidden="true" />
              ) : (
                <Eye size={20} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
        {hint && (
          <p className="auth-hint" id={`${id}-hint`}>
            Từ 12 đến 128 ký tự.
          </p>
        )}
        {message && (
          <p className="auth-error" id={`${id}-error`}>
            {message}
          </p>
        )}
      </div>
    );
  }
  return (
    <>
      <form
        className={
          view === "signin" ? "auth-form auth-login-form" : "auth-form"
        }
        onSubmit={submit}
        aria-busy={busy}
        noValidate
        onChange={(event) => {
          const input = event.target;
          if (!(input instanceof HTMLInputElement)) return;
          setFieldErrors((old) => ({
            ...old,
            [input.name]: "",
            ...(input.name === "password" ? { confirm: "" } : {}),
          }));
          setError("");
          setNotice("");
        }}
      >
        {view === "signin" && next && (
          <p className="auth-status" role="status">
            {shoppingReturnTo(next)
              ? "Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng hoặc tiếp tục mua hàng."
              : "Vui lòng đăng nhập để tiếp tục công việc."}
          </p>
        )}
        {view === "signin" &&
          typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).get("reason") ===
            "expired" && (
            <p className="auth-status" role="status">
              Phiên đã hết hạn. Vui lòng đăng nhập lại.
            </p>
          )}
        {!authConfigured() && (
          <p className="auth-status" role="status">
            Chức năng tài khoản đang chờ cấu hình dịch vụ xác thực.
          </p>
        )}
        <div className="auth-fields">
          {view === "register" &&
            field("name", "Tên hiển thị", {
              autoComplete: "name",
              maxLength: 64,
              placeholder: "Nhập tên hiển thị",
            })}
          {(view !== "reset" || !recoveryReady) &&
            field("email", "Email", {
              type: "email",
              inputMode: "email",
              autoComplete: "email",
              maxLength: 254,
              placeholder: "Nhập email",
            })}
          {view === "reset" && !recoveryReady && (
            <>
              <p className="auth-hint">
                Mở liên kết khôi phục trong email hoặc nhập mã xác minh nếu
                email có mã.
              </p>
              {field("code", "Mã xác minh", {
                inputMode: "numeric",
                autoComplete: "one-time-code",
                pattern: "[0-9]{6,10}",
                maxLength: 10,
                placeholder: "Nhập mã trong email",
              })}
              <a href="/account?view=recover">Yêu cầu mã mới</a>
            </>
          )}
          {view !== "recover" &&
            (view !== "reset" || recoveryReady) &&
            field("password", "Mật khẩu", {
              autoComplete:
                view === "signin" ? "current-password" : "new-password",
              minLength: view === "signin" ? 1 : 12,
              maxLength: 128,
              placeholder: "Nhập mật khẩu",
            })}
          {(view === "register" || (view === "reset" && recoveryReady)) &&
            field("confirm", "Xác nhận mật khẩu", {
              autoComplete: "new-password",
              minLength: 12,
              maxLength: 128,
              placeholder: "Nhập lại mật khẩu",
            })}
        </div>
        {view === "signin" && (
          <div className="auth-forgot">
            <a href={authPath("recover")}>Quên mật khẩu?</a>
          </div>
        )}
        {error && (
          <p className="auth-error auth-error-summary" role="alert">
            {error}
          </p>
        )}
        {Object.values(fieldErrors).some(Boolean) && (
          <p className="auth-error auth-error-summary" role="alert">
            Vui lòng kiểm tra các trường được đánh dấu.
          </p>
        )}
        {notice && (
          <p className="auth-status" role="status">
            {notice}
          </p>
        )}
        {view === "recover" && notice && (
          <a href="/account?view=reset">Tôi đã có mã xác minh</a>
        )}
        <button
          className="auth-primary"
          type="submit"
          disabled={busy || !authConfigured()}
        >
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
      </form>
      <p className="auth-secondary">
        {view === "signin" ? (
          <>
            Chưa có tài khoản? <a href={authPath("register")}>Đăng ký</a>
          </>
        ) : view === "register" ? (
          <>
            Đã có tài khoản? <a href={authPath("signin")}>Đăng nhập</a>
          </>
        ) : (
          <a href={authPath("signin")}>Quay lại đăng nhập</a>
        )}
      </p>
    </>
  );
}
