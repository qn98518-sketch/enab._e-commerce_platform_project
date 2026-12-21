"use client";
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
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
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
          window.matchMedia("(hover: hover) and (pointer: fine)").matches
        )
          setOpen(true);
      }}
      onPointerLeave={(event) => {
        if (
          !compact &&
          event.pointerType === "mouse" &&
          !event.currentTarget.contains(document.activeElement)
        )
          setOpen(false);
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
          event.target === trigger.current
        ) {
          event.preventDefault();
          setOpen(true);
          requestAnimationFrame(() =>
            root.current?.querySelector<HTMLAnchorElement>("nav a")?.focus(),
          );
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={id}
        data-active={active || undefined}
        onClick={() => setOpen((value) => !value)}
      >
        Mua sắm hòa nhập <ChevronDown size={14} aria-hidden="true" />
      </button>
      <nav
        id={id}
        className={styles.panel}
        hidden={!open}
        aria-label="Khám phá mua sắm hòa nhập"
      >
        {links.map(([name, href]) => (
          <a
            key={href}
            href={href}
            className={styles.item}
            aria-current={current === href ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            {name}
          </a>
        ))}
      </nav>
    </div>
  );
}
