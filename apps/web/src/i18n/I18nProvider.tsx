import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { initialLocale, saveLocale } from '../preferences.ts';
import type { Dictionary, Locale } from './dictionary.ts';
import { en } from './en.ts';
import { es } from './es.ts';
import { createFormatters, type Formatters } from './messages.ts';

const DICTIONARIES: Record<Locale, Dictionary> = { en, es };

interface I18n {
  readonly locale: Locale;
  readonly t: Dictionary;
  readonly f: Formatters;
  setLocale(locale: Locale): void;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const setLocale = useCallback((next: Locale) => {
    saveLocale(next);
    setLocaleState(next);
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const value = useMemo<I18n>(() => {
    const t = DICTIONARIES[locale];
    return { locale, t, f: createFormatters(locale, t), setLocale };
  }, [locale, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>.');
  return value;
}
