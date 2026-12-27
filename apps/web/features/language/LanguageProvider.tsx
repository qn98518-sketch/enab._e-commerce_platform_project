"use client";
import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";

export type Language = "vi" | "en";
import { languageKey } from "../../lib/storage/language";
export { languageKey };
const original = (s: string) => s;

const LanguageContext = createContext({
  language: "vi" as Language,
  setLanguage: (_language: Language) => {},
  t: original,
});
export const useLanguage = () => useContext(LanguageContext);
export const useTranslation = () => useLanguage().t;

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [requested, select] = useState<Language>("vi");
  const [english, setEnglish] = useState<ReadonlyMap<string, string>>();
  useEffect(() => {
    if (requested !== "en" || english) return;
    let active = true;
    void import("./english")
      .then((m) => {
        if (active) setEnglish(m.english);
      })
      .catch(() => {
        if (active) select("vi");
      });
    return () => {
      active = false;
    };
  }, [requested, english]);
  const language = english ? requested : "vi";
  const translate = useCallback((s: string) => english?.get(s) ?? s, [english]);
  useEffect(() => {
    function sync() {
      try {
        select(localStorage.getItem(languageKey) === "en" ? "en" : "vi");
      } catch {}
    }
    sync();
    function onStorage(event: StorageEvent) {
      if (event.key === languageKey || event.key === null) sync();
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  function setLanguage(next: Language) {
    select(next);
    try {
      localStorage.setItem(languageKey, next);
    } catch {}
  }
  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t: language === "en" ? translate : original,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}
