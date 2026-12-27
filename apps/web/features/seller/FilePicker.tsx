"use client";

import { useTranslation } from "@/features/language/LanguageProvider";
import {
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
} from "react";
import { FileCheck2, Upload } from "lucide-react";
import styles from "./FilePicker.module.css";

type FilePickerProps = Omit<
  ComponentPropsWithoutRef<"input">,
  "type" | "value" | "defaultValue"
>;

export default function FilePicker({ onChange, ...props }: FilePickerProps) {
  const ui = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");

  useEffect(() => {
    const form = input.current?.form;
    const reset = () => setName("");
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);

  return (
    <span className={styles.picker}>
      <input
        {...props}
        type="file"
        ref={input}
        onChange={(event) => {
          onChange?.(event);
          // Immediate uploads clear the native field so the same file can be retried.
          setName(event.currentTarget.files?.[0]?.name ?? "");
        }}
      />
      <span className={styles.action} aria-hidden="true">
        {name ? <FileCheck2 size={17} /> : <Upload size={17} />}
        {name ? ui("Đổi tệp") : ui("Chọn tệp")}
      </span>
      <span
        className={styles.name}
        aria-hidden="true"
        title={name || undefined}
      >
        {name || ui("Chưa chọn tệp")}
      </span>
    </span>
  );
}
