import type { en } from './en.ts';

/** Deep structural type of the English dictionary with string literals widened. */
type Widen<T> = T extends string ? string : { readonly [K in keyof T]: Widen<T[K]> };
export type Dictionary = Widen<typeof en>;

export const LOCALES = ['en', 'es'] as const;
export type Locale = (typeof LOCALES)[number];
/** Each language is named in itself, so people can find their own. */
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', es: 'Español' };
export const isLocale = (value: unknown): value is Locale => value === 'en' || value === 'es';

/** Replaces {name} placeholders; unknown placeholders are left untouched. */
export function format(template: string, values: Readonly<Record<string, string | number>> = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
