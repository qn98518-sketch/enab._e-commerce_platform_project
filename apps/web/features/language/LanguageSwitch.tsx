"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Globe2 } from "lucide-react";
import { useLanguage } from "./LanguageProvider";
import s from "./LanguageSwitch.module.css";
const options = [
  ["vi", "Tiếng Việt"],
  ["en", "English"],
] as const;
export default function LanguageSwitch({
  placement = "header",
}: {
  placement?: "header" | "menu" | "settings";
}) {
  const { language, setLanguage, t } = useLanguage();
  const label = t("Ngôn ngữ");
  if (placement === "header") return <HeaderLanguage />;
  return (
    <fieldset className={s.choices}>
      <legend>
        <Globe2 size={18} aria-hidden="true" />
        {label}
      </legend>
      {placement === "settings" && (
        <p>
          {t(
            "Áp dụng cho Marketplace, Business và Seller Hub trên trình duyệt này.",
          )}
        </p>
      )}
      <div>
        {options.map(([id, name]) => (
          <label lang={id} key={id}>
            <input
              type="radio"
              name={"language-" + placement}
              checked={language === id}
              value={id}
              onChange={() => setLanguage(id)}
            />
            {name}
            {language === id && <Check size={18} aria-hidden="true" />}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
function HeaderLanguage() {
  const { language, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const label = t("Ngôn ngữ");
  const name = options.find(([key]) => key === language)![1];
  const close = (focus = false) => {
    setOpen(false);
    if (focus) button.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (root.current?.contains(document.activeElement))
          button.current?.focus();
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  function move(index: number) {
    setOpen(true);
    requestAnimationFrame(() =>
      root.current
        ?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')
        [index]?.focus(),
    );
  }
  return (
    <div
      className={s.switcher}
      ref={root}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setOpen(true);
      }}
      onPointerLeave={(e) => {
        if (
          e.pointerType === "mouse" &&
          !root.current
            ?.querySelector('[role="menu"]')
            ?.contains(document.activeElement)
        )
          close();
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <button
        className={s.trigger}
        type="button"
        ref={button}
        aria-label={label + ", " + name}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={open ? id : undefined}
        onClick={(e) => {
          if (e.detail === 0)
            move(options.findIndex(([key]) => key === language));
          else setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            move(e.key === "ArrowUp" ? options.length - 1 : 0);
          }
        }}
      >
        <Globe2 size={17} aria-hidden="true" />
        <span>{name}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className={s.flyout}>
          <div id={id} role="menu" aria-label={label} className={s.panel}>
            {options.map(([key, text], i) => (
              <button
                type="button"
                role="menuitemradio"
                key={key}
                lang={key}
                aria-checked={key === language}
                tabIndex={-1}
                onKeyDown={(e) => {
                  if (["Home", "End", "ArrowUp", "ArrowDown"].includes(e.key)) {
                    e.preventDefault();
                    move(
                      e.key === "Home"
                        ? 0
                        : e.key === "End"
                          ? options.length - 1
                          : (i +
                              (e.key === "ArrowDown" ? 1 : -1) +
                              options.length) %
                            options.length,
                    );
                  }
                }}
                onClick={() => {
                  setLanguage(key);
                  close(true);
                }}
              >
                <span>{text}</span>
                {language === key && <Check size={17} aria-hidden="true" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
