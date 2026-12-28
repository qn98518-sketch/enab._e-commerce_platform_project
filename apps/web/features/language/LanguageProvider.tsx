"use client";
import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { languageKey } from "../../lib/storage/language";
import { translateText } from "./translate";

export type Language = "vi" | "en";
export { languageKey };
const original = (s: string) => s;

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "CODE",
  "PRE",
  "TEXTAREA",
  "SVG",
]);
const TRANSLATED_ATTRS = ["placeholder", "aria-label", "title", "alt"] as const;

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.closest('[lang="vi"], [data-no-translate], [contenteditable="true"]')) {
    return true;
  }
  return false;
}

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
  const originalTitleRef = useRef<string | null>(null);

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
  const translate = useCallback(
    (s: string) => translateText(s, english),
    [english],
  );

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
    if (language === "en" && english) {
      if (originalTitleRef.current === null) {
        originalTitleRef.current = document.title;
      }
      const nextTitle = translateText(originalTitleRef.current, english);
      if (nextTitle !== document.title) document.title = nextTitle;
    } else if (language === "vi" && originalTitleRef.current !== null) {
      document.title = originalTitleRef.current;
    }
  }, [language, english]);

  // Live DOM safeguard: guarantees any UI strings not explicitly wrapped in
  // useTranslation() (e.g. lazy modules, CMS policies, Admin tables) are also
  // translated cleanly in English mode and restored faithfully in Vietnamese.
  useEffect(() => {
    if (language !== "en" || !english || typeof document === "undefined") {
      return;
    }

    const origText = new WeakMap<Text, string>();
    const appliedText = new WeakMap<Text, string>();
    const touchedTexts = new Set<Text>();

    const origAttrs = new WeakMap<Element, Map<string, string>>();
    const appliedAttrs = new WeakMap<Element, Map<string, string>>();
    const touchedEls = new Set<Element>();

    const syncTextNode = (node: Text) => {
      const parent = node.parentElement;
      if (shouldSkipElement(parent)) return;
      const current = node.nodeValue ?? "";
      if (!current.trim()) return;
      if (appliedText.get(node) === current) return;

      const translated = translateText(current, english);
      if (translated !== current) {
        origText.set(node, current);
        appliedText.set(node, translated);
        touchedTexts.add(node);
        node.nodeValue = translated;
      }
    };

    const syncElementAttrs = (el: Element) => {
      if (shouldSkipElement(el)) return;
      for (const attr of TRANSLATED_ATTRS) {
        const current = el.getAttribute(attr);
        if (!current || !current.trim()) continue;
        const prevApplied = appliedAttrs.get(el)?.get(attr);
        if (prevApplied === current) continue;

        const translated = translateText(current, english);
        if (translated !== current) {
          let oMap = origAttrs.get(el);
          if (!oMap) {
            oMap = new Map();
            origAttrs.set(el, oMap);
          }
          let aMap = appliedAttrs.get(el);
          if (!aMap) {
            aMap = new Map();
            appliedAttrs.set(el, aMap);
          }
          oMap.set(attr, current);
          aMap.set(attr, translated);
          touchedEls.add(el);
          el.setAttribute(attr, translated);
        }
      }
    };

    const scanSubtree = (root: Node) => {
      if (root.nodeType === Node.TEXT_NODE) {
        syncTextNode(root as Text);
        return;
      }
      if (root.nodeType !== Node.ELEMENT_NODE) return;
      const rootEl = root as Element;
      if (shouldSkipElement(rootEl)) return;

      syncElementAttrs(rootEl);
      for (const el of rootEl.querySelectorAll(
        "[placeholder], [aria-label], [title], [alt]",
      )) {
        syncElementAttrs(el);
      }

      const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
      let current: Node | null;
      while ((current = walker.nextNode())) {
        syncTextNode(current as Text);
      }
    };

    scanSubtree(document.body);

    const pendingNodes = new Set<Node>();
    let scheduled = false;
    const flush = () => {
      scheduled = false;
      const batch = [...pendingNodes];
      pendingNodes.clear();
      for (const node of batch) {
        if (!node.isConnected) continue;
        scanSubtree(node);
      }
    };

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "characterData") {
          pendingNodes.add(m.target);
        } else if (m.type === "attributes" && m.target.nodeType === Node.ELEMENT_NODE) {
          syncElementAttrs(m.target as Element);
        } else if (m.type === "childList") {
          for (const added of m.addedNodes) {
            pendingNodes.add(added);
          }
        }
      }
      if (pendingNodes.size > 0 && !scheduled) {
        scheduled = true;
        queueMicrotask(flush);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATED_ATTRS],
    });

    return () => {
      observer.disconnect();
      pendingNodes.clear();
      for (const node of touchedTexts) {
        if (node.isConnected && node.nodeValue === appliedText.get(node)) {
          const orig = origText.get(node);
          if (orig !== undefined) node.nodeValue = orig;
        }
      }
      touchedTexts.clear();
      for (const el of touchedEls) {
        if (!el.isConnected) continue;
        const oMap = origAttrs.get(el);
        const aMap = appliedAttrs.get(el);
        if (!oMap || !aMap) continue;
        for (const [attr, origVal] of oMap) {
          if (el.getAttribute(attr) === aMap.get(attr)) {
            el.setAttribute(attr, origVal);
          }
        }
      }
      touchedEls.clear();
    };
  }, [language, english]);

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
