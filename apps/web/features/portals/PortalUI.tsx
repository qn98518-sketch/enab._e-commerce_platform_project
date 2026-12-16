"use client";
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
  return (
    <>
      <nav className="pt-crumb" aria-label="Đường dẫn">
        <button type="button" onClick={() => go("/")}>
          Trang chủ
        </button>
        <ChevronRight size={14} />
        <span aria-current="page">{title}</span>
      </nav>
      <div className="pt-heading">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {action}
      </div>
    </>
  );
}
