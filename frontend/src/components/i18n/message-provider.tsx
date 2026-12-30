"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_LOCALE,
  isLocale,
  translate,
  type Locale,
} from "@/lib/i18n";

/** The browser key used to remember the staff member's UI language. */
const LOCALE_STORAGE_KEY = "bunotiq_locale";

/**
 * The message catalogue, in React.
 *
 * The active locale is kept in local browser storage so a reload does
 * not fall back to the default language before the profile loads.
 */

type MessageContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** The message for `key`, with `values` substituted into `{name}` slots. */
  t: (key: string, values?: Record<string, string | number>) => string;
};

const MessageContext = createContext<MessageContextValue | null>(null);

export function MessageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  // The locale is read from browser storage after the first paint,
  // because local storage does not exist during server rendering. The
  // state update is deferred to a task so hydration settles first.
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (!isLocale(stored)) return;
      const timer = window.setTimeout(() => setLocaleState(stored), 0);
      return () => window.clearTimeout(timer);
    } catch {
      // Storage is unavailable — the default locale stands.
      return;
    }
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // Storage is unavailable — the in-memory locale still changes.
    }
  }, []);

  const t = useCallback(
    (key: string, values?: Record<string, string | number>) =>
      translate(locale, key, values),
    [locale],
  );

  const value = useMemo(
    () => ({ locale, setLocale, t }),
    [locale, setLocale, t],
  );

  return (
    <MessageContext.Provider value={value}>{children}</MessageContext.Provider>
  );
}

/** The message catalogue. */
export function useMessages(): MessageContextValue {
  const context = useContext(MessageContext);
  if (!context) {
    throw new Error("useMessages must be used inside a MessageProvider.");
  }
  return context;
}
