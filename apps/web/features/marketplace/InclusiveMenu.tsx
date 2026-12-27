"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import styles from "./inclusive-menu.module.css";

const links = [
  ["Khám phá giá trị hòa nhập", "/inclusive"],
  ["NKT sản xuất", "/products?made=1"],
  ["NKT làm chủ", "/inclusive/owned"],
  ["Vì NKT", "/inclusive/benefiting"],
] as const;

// A disclosure containing ordinary navigation links, not an application menu.
// Tab retains its native behavior; Escape and outside pointer close the panel.
export default function InclusiveMenu({
  path,
  made = false,
  compact = false,
}: {
  path: string;
  made?: boolean;
  compact?: boolean;
}) {
  const ui = useTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const destination = useRef<HTMLAnchorElement>(null);
  const panel = useRef<HTMLElement>(null);
  const openedByHoverAt = useRef(0);
  const current = path === "/products" && made ? "/products?made=1" : path;
  const active = links.some(([, href]) => href === current);
  useEffect(() => {
    setOpen(false);
  }, [path, made]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return (
    <div
      ref={root}
      className={`${styles.root} ${compact ? styles.compact : ""}`}
      onPointerEnter={(event) => {
        if (
          !compact &&
          event.pointerType === "mouse" &&
          window.matchMedia("(any-hover: hover)").matches
        ) {
          openedByHoverAt.current = Date.now();
          setOpen(true);
        }
      }}
      onPointerLeave={(event) => {
        if (!compact && event.pointerType === "mouse") {
          setOpen(false);
          // Do not leave keyboard focus inside a panel that is now hidden.
          if (panel.current?.contains(document.activeElement))
            trigger.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        } else if (
          event.key === "ArrowDown" &&
          (event.target === trigger.current ||
            event.target === destination.current)
        ) {
          event.preventDefault();
          setOpen(true);
          requestAnimationFrame(() =>
            panel.current?.querySelector<HTMLAnchorElement>("a")?.focus(),
          );
        }
      }}
    >
      <div
        className={styles.control}
        data-active={active || undefined}
        data-open={open || undefined}
      >
        <a
          ref={destination}
          className={styles.destination}
          href="/inclusive"
          aria-current={path === "/inclusive" ? "page" : undefined}
          onClick={() => setOpen(false)}
        >
          {ui("Mua sắm hòa nhập")}
        </a>
        <button
          ref={trigger}
          type="button"
          className={styles.trigger}
          aria-label={ui("Danh mục Mua sắm hòa nhập")}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            if (open && Date.now() - openedByHoverAt.current < 400) {
              openedByHoverAt.current = 0;
              return;
            }
            openedByHoverAt.current = 0;
            setOpen((value) => !value);
          }}
        >
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      </div>
      <nav
        ref={panel}
        id={id}
        className={styles.panel}
        hidden={!open}
        aria-label={ui("Khám phá mua sắm hòa nhập")}
      >
        {links.map(([name, href]) => (
          <a
            key={href}
            href={href}
            className={styles.item}
            aria-current={current === href ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            {ui(name)}
          </a>
        ))}
      </nav>
    </div>
  );
}
