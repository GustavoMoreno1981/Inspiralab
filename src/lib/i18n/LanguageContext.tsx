"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useContent } from "@/lib/content/ContentContext";
import type { Dictionary, Locale } from "./dictionaries";

type LanguageContextValue = {
  locale: Locale;
  t: Dictionary;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const { content } = useContent();
  const [locale, setLocaleState] = useState<Locale>("en");
  const skipPersist = useRef(true);

  useEffect(() => {
    const saved = window.localStorage.getItem("inspiralab-locale");
    const next: Locale = saved === "es" || saved === "en" ? saved : "en";
    setLocaleState(next);
    document.documentElement.lang = next;
  }, []);

  useEffect(() => {
    if (skipPersist.current) {
      skipPersist.current = false;
      return;
    }
    document.documentElement.lang = locale;
    window.localStorage.setItem("inspiralab-locale", locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => (prev === "en" ? "es" : "en"));
  }, []);

  const value = useMemo(
    () => ({
      locale,
      t: content[locale],
      setLocale,
      toggleLocale,
    }),
    [content, locale, setLocale, toggleLocale],
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within LanguageProvider");
  }
  return ctx;
}
