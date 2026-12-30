/**
 * The message catalogue.
 *
 * Two locales — `en` (default) and `bn` (Bangla) — and **zero hardcoded
 * user-facing text** in components (spec §9).
 *
 * The two bundles carry **identical key sets**. A key that exists in one
 * and not the other must be added to both bundles.
 *
 * The active locale is kept in browser local storage so the interface
 * stays in the staff member's language between reloads.
 */

import bn from "./bn.json";
import en from "./en.json";

export type Locale = "en" | "bn";

export const LOCALES: readonly Locale[] = ["en", "bn"] as const;

export const DEFAULT_LOCALE: Locale = "en";

const catalogues: Record<Locale, Record<string, string>> = { en, bn };

/** Whether `value` names a locale the catalogue knows. */
export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && LOCALES.includes(value as Locale);
}

/**
 * The message for `key` in `locale`.
 *
 * A missing key falls back to the default locale and then to the key
 * itself, so a screen never renders `undefined`. The build-time check is
 * what stops a key from being *missing*; this is the runtime safety net.
 */
export function translate(
  locale: Locale,
  key: string,
  values?: Record<string, string | number>,
): string {
  const template = catalogues[locale]?.[key] ?? catalogues[DEFAULT_LOCALE][key] ?? key;

  if (!values) return template;

  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = values[name];
    return value === undefined ? match : String(value);
  });
}

/** Every key in the catalogue — the set both bundles must share. */
export function catalogueKeys(): string[] {
  return Object.keys(catalogues[DEFAULT_LOCALE]).sort();
}
