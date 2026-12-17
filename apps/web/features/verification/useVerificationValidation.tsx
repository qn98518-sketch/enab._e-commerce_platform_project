"use client";
import { useId, useState } from "react";
import { VerificationRequestError } from "./api";

export function useVerificationValidation() {
  const prefix = useId();
  const [state, setState] = useState<{
    key: string;
    fields: Record<string, string>;
  }>({ key: "", fields: {} });
  const message = (name: string, key = "") =>
    state.key === key ? state.fields[name] : undefined;
  function capture(error: unknown, form?: HTMLFormElement, key = "") {
    const fields: Record<string, string> = {};
    if (error instanceof VerificationRequestError)
      for (const issue of error.fields) {
        const name = ["base64", "mime", "name"].includes(issue.field)
          ? "evidence"
          : issue.field;
        fields[name] ??= issue.message;
      }
    setState({ key, fields });
    const first = Object.keys(fields)
      .map((name) => form?.elements.namedItem(name))
      .find((e) => e instanceof HTMLElement);
    if (first instanceof HTMLElement)
      requestAnimationFrame(() => first.focus());
  }
  return {
    capture,
    clear: () => setState({ key: "", fields: {} }),
    field: (name: string, key = "") => ({
      "aria-invalid": message(name, key) ? true : undefined,
      "aria-describedby": message(name, key)
        ? `${prefix}-${key}-${name}`
        : undefined,
    }),
    error: (name: string, key = "") =>
      message(name, key) ? (
        <span
          className="verification-field-error"
          id={`${prefix}-${key}-${name}`}
        >
          {message(name, key)}
        </span>
      ) : null,
  };
}
