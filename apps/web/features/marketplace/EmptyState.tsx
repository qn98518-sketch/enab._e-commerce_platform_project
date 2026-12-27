"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useId, type ReactNode } from "react";
import { PackageOpen, ArrowRight, type LucideIcon } from "lucide-react";
import styles from "./empty-state.module.css";

type Action = { label: string } & ({ href: string } | { onClick: () => void });

export default function EmptyState({
  title,
  description,
  icon: Icon = PackageOpen,
  actions = [],
  children,
}: {
  title: string;
  description: ReactNode;
  icon?: LucideIcon;
  actions?: Action[];
  children?: ReactNode;
}) {
  const ui = useTranslation();
  const id = useId();
  return (
    <section
      className={styles.state}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
    >
      <div className={styles.icon} aria-hidden="true">
        <Icon size={36} strokeWidth={1.75} />
      </div>
      <div className={styles.content}>
        <h2 id={`${id}-title`} className={styles.title}>
          {ui(title)}
        </h2>
        <p id={`${id}-description`} className={styles.description} role="status">
          {typeof description==="string"?ui(description):description}
        </p>
        {actions.length > 0 && (
          <div className={styles.actions}>
            {actions.map((action, index) => {
              const content = (
                <>
                  {ui(action.label)}
                  {index === 0 && <ArrowRight size={18} aria-hidden="true" />}
                </>
              );
              const className = `${styles.action} ${index === 0 ? styles.primary : styles.secondary}`;
              return "href" in action ? (
                <a key={action.label} className={className} href={action.href}>
                  {content}
                </a>
              ) : (
                <button
                  key={action.label}
                  type="button"
                  className={className}
                  onClick={action.onClick}
                >
                  {content}
                </button>
              );
            })}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}
