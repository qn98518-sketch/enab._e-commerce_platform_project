"use client";

import { useTranslation } from "@/features/language/LanguageProvider";
import {
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  LogOut,
  Package,
  UserRound,
  X,
} from "lucide-react";
import {
  accountUpdated,
  currentAccount,
  sessionChanged,
  signOut,
} from "@/lib/auth/session";
import AccountMenuAvatar, { AvatarImage } from "./AccountAvatar";
import DeviceAccounts from "./DeviceAccounts";
import s from "./buyer-account-menu.module.css";

function subscribe(refresh: () => void) {
  window.addEventListener(accountUpdated, refresh);
  window.addEventListener(sessionChanged, refresh);
  return () => {
    window.removeEventListener(accountUpdated, refresh);
    window.removeEventListener(sessionChanged, refresh);
  };
}

export default function BuyerAccountMenu({
  placement,
  keepOnMobile = false,
}: {
  placement: "header" | "bottom" | "settings";
  keepOnMobile?: boolean;
}) {
  const ui = useTranslation();
  const user = useSyncExternalStore(subscribe, currentAccount, () => null);
  const [panel, show] = useState<"menu" | "switch" | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    if (signingOut) return;
    setSigningOut(true);
    setError("");
    try {
      await signOut();
      window.location.replace("/account?view=signin");
    } catch {
      setSigningOut(false);
      setError("Chưa thể đăng xuất. Vui lòng thử lại.");
    }
  }
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDialogElement>(null);
  const closeTimer = useRef<number | null>(null);
  const openedByHoverAt = useRef(0);
  const title = useId();
  const settings = placement === "settings";
  const isHeader = placement === "header";
  const choosing = panel === "switch";
  const hoverDropdown = isHeader && panel === "menu";

  function cancelClose() {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }

  function scheduleClose() {
    if (signingOut) return;
    cancelClose();
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      show((current) => (current === "menu" ? null : current));
    }, 180);
  }

  useEffect(() => () => cancelClose(), []);

  useLayoutEffect(() => {
    const dialog = popup.current;
    if (!dialog || !panel) return;
    const isMobileSheet = window.innerWidth <= 680;
    const usePopover = hoverDropdown && !isMobileSheet;
    const position = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect || panel !== "menu" || window.innerWidth <= 680) return;
      dialog.style.setProperty(
        "--anchor-y",
        Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 344)) + "px",
      );
      dialog.style.setProperty("--anchor-x", rect.left + rect.width / 2 + "px");
    };
    position();
    if (usePopover) {
      if (!dialog.open) dialog.show();
    } else {
      dialog.showModal();
      if (panel === "switch") dialog.querySelector("h2")?.focus();
    }
    window.addEventListener("resize", position);
    if (usePopover) window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      if (usePopover) window.removeEventListener("scroll", position, true);
      if (dialog.open) dialog.close();
    };
  }, [panel, hoverDropdown, user?.id]);

  useEffect(() => {
    if (!hoverDropdown) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        !trigger.current?.contains(target) &&
        !popup.current?.contains(target)
      ) {
        cancelClose();
        show(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        cancelClose();
        show(null);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [hoverDropdown]);

  if (!user)
    return settings ? null : (
      <a
        href="/account"
        className={isHeader && keepOnMobile ? s.keepOnMobile : undefined}
        aria-label={ui("Tài khoản")}
      >
        <AccountMenuAvatar />
        <span>{ui("Tài khoản")}</span>
      </a>
    );

  return (
    <>
      <button
        type="button"
        ref={trigger}
        className={
          settings
            ? "buyer-list-row"
            : isHeader
              ? keepOnMobile
                ? s.trigger + " " + s.keepOnMobile
                : s.trigger
              : undefined
        }
        aria-haspopup="dialog"
        aria-expanded={!!panel}
        aria-label={settings ? ui("Chuyển tài khoản") : ui("Tài khoản")}
        onPointerEnter={(event) => {
          if (
            !isHeader ||
            event.pointerType !== "mouse" ||
            window.innerWidth <= 680 ||
            !window.matchMedia("(any-hover: hover)").matches
          )
            return;
          cancelClose();
          if (!panel) {
            openedByHoverAt.current = Date.now();
            setError("");
            show("menu");
          }
        }}
        onPointerLeave={(event) => {
          if (
            isHeader &&
            event.pointerType === "mouse" &&
            window.innerWidth > 680 &&
            panel === "menu"
          ) {
            scheduleClose();
          }
        }}
        onClick={() => {
          cancelClose();
          setError("");
          if (isHeader && panel === "menu") {
            if (Date.now() - openedByHoverAt.current < 400) {
              openedByHoverAt.current = 0;
              return;
            }
            openedByHoverAt.current = 0;
            show(null);
            return;
          }
          openedByHoverAt.current = 0;
          show(settings ? "switch" : "menu");
        }}
      >
        {settings ? (
          <>
            <ArrowLeftRight size={20} />
            <span>{ui("Chuyển tài khoản")}</span>
            <ChevronRight size={16} />
          </>
        ) : (
          <>
            <AccountMenuAvatar />
            <span className={isHeader ? s.label : undefined}>
              <span>{ui("Tài khoản")}</span>
              {isHeader && (
                <ChevronDown
                  className={s.chevron}
                  size={14}
                  aria-hidden="true"
                />
              )}
            </span>
          </>
        )}
      </button>
      {panel &&
        createPortal(
          <dialog
            ref={popup}
            className={
              s.popup +
              " " +
              (choosing ? s.chooser : hoverDropdown ? s.menu + " " + s.dropdown : s.menu)
            }
            aria-labelledby={choosing ? title : undefined}
            aria-label={choosing ? undefined : ui("Tài khoản")}
            onPointerEnter={(event) => {
              if (hoverDropdown && event.pointerType === "mouse") cancelClose();
            }}
            onPointerLeave={(event) => {
              if (hoverDropdown && event.pointerType === "mouse") scheduleClose();
            }}
            onCancel={() => {
              cancelClose();
              show(null);
            }}
            onClick={(e) => {
              if (!hoverDropdown && e.target === e.currentTarget) show(null);
            }}
          >
            <div>
              <div className={s.heading}>
                {choosing ? (
                  <>
                    {!settings && (
                      <button
                        type="button"
                        aria-label={ui("Quay lại menu tài khoản")}
                        onClick={() => show("menu")}
                      >
                        <ArrowLeft size={20} />
                      </button>
                    )}
                    <h2 tabIndex={-1} id={title}>
                      {ui("Chuyển tài khoản")}
                    </h2>
                  </>
                ) : (
                  <>
                    <AvatarImage
                      className={s.avatar}
                      src={user.avatarUrl}
                      fallback={user.displayName[0] || "E"}
                    />
                    <div className={s.identity}>
                      <strong>{user.displayName}</strong>
                      <span>{user.email}</span>
                    </div>
                  </>
                )}
                <button
                  type="button"
                  aria-label={ui("Đóng")}
                  onClick={() => show(null)}
                >
                  <X size={20} />
                </button>
              </div>
              {choosing ? (
                <div className={s.accounts}>
                  <DeviceAccounts active={user} destination="/account" />
                  <p>
                    {ui("Thay đổi áp dụng cho các thẻ enab đang mở trên trình duyệt này.")}
                  </p>
                </div>
              ) : (
                <nav className={s.links} aria-label={ui("Lối tắt tài khoản")}>
                  <a href="/account" onClick={() => show(null)}>
                    <UserRound size={20} />
                    {ui("Tài khoản của tôi")}
                    <ChevronRight size={16} />
                  </a>
                  <a href="/orders" onClick={() => show(null)}>
                    <Package size={20} />
                    {ui("Đơn hàng của tôi")}
                    <ChevronRight size={16} />
                  </a>
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => {
                      cancelClose();
                      show("switch");
                    }}
                  >
                    <ArrowLeftRight size={20} />
                    {ui("Chuyển tài khoản")}
                    <ChevronRight size={16} />
                  </button>
                  <button
                    type="button"
                    className={s.logout}
                    disabled={signingOut}
                    aria-busy={signingOut}
                    onClick={logout}
                  >
                    <LogOut size={20} />
                    {signingOut ? ui("Đang đăng xuất…") : ui("Đăng xuất")}
                  </button>
                  {error && (
                    <p role="alert" className={s.error}>
                      {error}
                    </p>
                  )}
                </nav>
              )}
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
