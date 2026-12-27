"use client";
import { useTranslation } from "@/features/language/LanguageProvider";
import { useEffect, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { readLocal, writeLocal } from "@/lib/storage/demoStore";
export type Go = (path: string) => void;

export function useLocal<T>(key: string, initial: T) {
  const [value, setValue] = useState(initial);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      setValue(readLocal(key, initial));
    } catch {
      // The demo remains usable when browser storage is unavailable.
    }
    setLoaded(true);
  }, [key]);

  useEffect(() => {
    if (!loaded) return;
    try {
      writeLocal(key, value);
    } catch {
      // Keep the current value in memory.
    }
  }, [key, loaded, value]);

  return [value, setValue] as const;
}

export function Heading({
  title,
  description,
  go,
  action,
}: {
  title: string;
  description: string;
  go: Go;
  action?: ReactNode;
}) {
  const ui = useTranslation();
  return (
    <>
      <nav className="pt-crumb" aria-label={ui("Đường dẫn")}>
        <button type="button" onClick={() => go("/")}>
          {ui("Trang chủ")}
        </button>
        <ChevronRight size={14} />
        <span aria-current="page">{ui(title)}</span>
      </nav>
      <div className="pt-heading">
        <div>
          <h1>{ui(title)}</h1>
          <p>{typeof description==="string"?ui(description):description}</p>
        </div>
        {action}
      </div>
    </>
  );
}
