import { en } from './en.ts';
import { es } from './es.ts';

export const LOCALES = ['en', 'es'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

/** Deep structural type of the English dictionary with string literals widened. */
type Widen<T> = T extends string ? string : T extends number ? number : { readonly [K in keyof T]: Widen<T[K]> };
export type Dictionary = Widen<typeof en>;

export type Status = 'done' | 'progress' | 'planned';
export const isStatus = (value: string): value is Status => value === 'done' || value === 'progress' || value === 'planned';

const DICTIONARIES: Record<Locale, Dictionary> = { en, es };

export const getDictionary = (locale: Locale): Dictionary => DICTIONARIES[locale];

/** Root-relative path of the home page in a locale (en: "/", es: "/es/"). */
export const localePath = (locale: Locale): string => (locale === DEFAULT_LOCALE ? '/' : `/${locale}/`);

export const otherLocale = (locale: Locale): Locale => (locale === 'en' ? 'es' : 'en');

/** Replaces {name} placeholders. Unknown placeholders are left untouched. */
export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

/** Absolute URL when the site origin is configured, otherwise root-relative. */
export const toUrl = (path: string, site: URL | undefined): string => (site ? new URL(path, site).href : path);
