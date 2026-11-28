// Language and theme preferences: stored in localStorage, never in workspace data.

import { isLocale, type Locale } from './i18n/dictionary.ts';

export type ThemePreference = 'system' | 'light' | 'dark';

const KEYS = { locale: 'paperloop.locale', theme: 'paperloop.theme', lastWorkspace: 'paperloop.lastWorkspace' } as const;

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Storage unavailable: the preference lasts for this session only. */
  }
};

export function initialLocale(): Locale {
  const stored = read(KEYS.locale);
  if (isLocale(stored)) return stored;
  const preferred = (navigator.languages ?? [navigator.language]).find(Boolean) ?? 'en';
  return preferred.toLowerCase().startsWith('es') ? 'es' : 'en';
}
export const saveLocale = (locale: Locale) => write(KEYS.locale, locale);

export function initialTheme(): ThemePreference {
  const stored = read(KEYS.theme);
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}
export const saveTheme = (theme: ThemePreference) => write(KEYS.theme, theme);

/** System follows the OS; light/dark set data-theme, which the brand tokens honor. */
export function applyTheme(theme: ThemePreference) {
  const root = document.documentElement;
  if (theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
  applyBrowserColor(theme);
}

/** Browser UI colors (index.html): Cloud White and Deep Ink from the Electric Ink tokens. */
const BROWSER_COLORS = { light: '#f8faff', dark: '#101828' } as const;

/**
 * A forced theme sets both theme-color tags to its color; "system" restores
 * each tag to the color of the scheme in its media query.
 */
function applyBrowserColor(theme: ThemePreference) {
  for (const tag of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const own = (tag.getAttribute('media') ?? '').includes('dark') ? 'dark' : 'light';
    tag.content = BROWSER_COLORS[theme === 'system' ? own : theme];
  }
}

export const lastWorkspace = () => read(KEYS.lastWorkspace);
export const saveLastWorkspace = (id: string) => write(KEYS.lastWorkspace, id);
