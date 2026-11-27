// WCAG 2.2 contrast utilities and the list of color pairs PaperLoop relies on.
// Pure functions with no imports, so they run in Node.js (type stripping),
// Vite, and Astro without a build step.

export type Theme = 'light' | 'dark';

export interface ContrastPair {
  readonly foreground: string;
  readonly background: string;
  /** 4.5 for normal text, 3 for large text and non-text UI (WCAG 1.4.3, 1.4.11). */
  readonly minimum: 3 | 4.5;
  readonly usage: string;
}

export interface ContrastResult extends ContrastPair {
  readonly theme: Theme;
  readonly foregroundValue: string;
  readonly backgroundValue: string;
  readonly ratio: number;
  readonly passes: boolean;
}

export type ThemeTokens = Record<Theme, Map<string, string>>;

const HEX_PATTERN = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Returns the WCAG relative luminance of a #rgb or #rrggbb color. */
export function relativeLuminance(hex: string): number {
  const match = HEX_PATTERN.exec(hex.trim());
  if (!match?.[1]) {
    throw new Error(`Not a hex color: ${hex}`);
  }
  const digits = match[1].length === 3 ? [...match[1]].map((d) => d + d).join('') : match[1];
  const channel = (offset: number): number => {
    const value = Number.parseInt(digits.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

/** WCAG contrast ratio between two hex colors (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Resolves every `--pl-*` custom property in tokens.css to a hex value per
 * theme. Supports hex literals, var(--pl-*) references, and light-dark(a, b).
 * Non-color tokens are ignored.
 */
export function resolveThemeTokens(css: string): ThemeTokens {
  const raw = new Map<string, string>();
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const match of withoutComments.matchAll(/(--pl-[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const [, name, value] = match;
    if (name && value && !raw.has(name)) {
      raw.set(name, value.trim());
    }
  }

  const resolve = (value: string, theme: Theme, depth = 0): string | undefined => {
    if (depth > 10) {
      throw new Error(`Token reference loop near: ${value}`);
    }
    const trimmed = value.trim();
    if (HEX_PATTERN.test(trimmed)) {
      return trimmed.toLowerCase();
    }
    const lightDark = /^light-dark\((.+),(.+)\)$/.exec(trimmed);
    if (lightDark?.[1] && lightDark[2]) {
      return resolve(theme === 'light' ? lightDark[1] : lightDark[2], theme, depth + 1);
    }
    const reference = /^var\((--pl-[a-z0-9-]+)\)$/.exec(trimmed);
    if (reference?.[1]) {
      const target = raw.get(reference[1]);
      if (target === undefined) {
        throw new Error(`Unknown token: ${reference[1]}`);
      }
      return resolve(target, theme, depth + 1);
    }
    return undefined;
  };

  const result: ThemeTokens = { light: new Map(), dark: new Map() };
  for (const theme of ['light', 'dark'] as const) {
    for (const [name, value] of raw) {
      const resolved = resolve(value, theme);
      if (resolved !== undefined) {
        result[theme].set(name, resolved);
      }
    }
  }
  return result;
}

const text = (foreground: string, background: string, usage: string): ContrastPair => ({
  foreground,
  background,
  minimum: 4.5,
  usage,
});
const ui = (foreground: string, background: string, usage: string): ContrastPair => ({
  foreground,
  background,
  minimum: 3,
  usage,
});

/** Every foreground/background combination the design system allows. */
export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  ...['--pl-color-bg', '--pl-color-surface', '--pl-color-surface-sunken'].flatMap((bg) => [
    text('--pl-color-text', bg, 'Body text'),
    text('--pl-color-text-muted', bg, 'Secondary text'),
    text('--pl-color-primary-text', bg, 'Links and primary text'),
    text('--pl-color-success', bg, 'Success text'),
    text('--pl-color-warning', bg, 'Warning text'),
    text('--pl-color-error', bg, 'Error text'),
    text('--pl-color-conflict', bg, 'Conflict text'),
    text('--pl-color-physical', bg, 'Physical branch label'),
    text('--pl-color-digital', bg, 'Digital revision label'),
    ui('--pl-color-border-strong', bg, 'Input and control borders'),
    ui('--pl-color-focus', bg, 'Focus indicator'),
    ui('--pl-color-primary', bg, 'Primary button boundary'),
  ]),
  text('--pl-color-on-primary', '--pl-color-primary', 'Primary button label'),
  text('--pl-color-on-primary', '--pl-color-primary-hover', 'Primary button label (hover)'),
  text('--pl-color-text-inverse', '--pl-color-text', 'Inverted text (tooltips)'),
  text('--pl-color-on-accent', '--pl-color-accent', 'Text on Tangerine'),
  text('--pl-color-on-highlight', '--pl-color-highlight', 'Text on Sun Yellow'),
  text('--pl-color-on-conflict-solid', '--pl-color-conflict-solid', 'Conflict badge label'),
  text('--pl-color-text', '--pl-color-success-bg', 'Text in success banner'),
  text('--pl-color-success', '--pl-color-success-bg', 'Success icon/title in banner'),
  text('--pl-color-text', '--pl-color-warning-bg', 'Text in warning banner'),
  text('--pl-color-warning', '--pl-color-warning-bg', 'Warning icon/title in banner'),
  text('--pl-color-text', '--pl-color-error-bg', 'Text in error banner'),
  text('--pl-color-error', '--pl-color-error-bg', 'Error icon/title in banner'),
  text('--pl-color-text', '--pl-color-conflict-bg', 'Text in conflict panel'),
  text('--pl-color-conflict', '--pl-color-conflict-bg', 'Conflict icon/title in panel'),
  text('--pl-color-physical', '--pl-color-physical-bg', 'Physical branch chip'),
  text('--pl-color-digital', '--pl-color-digital-bg', 'Digital revision chip'),
];

/** Evaluates every pair in both themes. */
export function evaluateContrast(
  css: string,
  pairs: readonly ContrastPair[] = CONTRAST_PAIRS,
): ContrastResult[] {
  const tokens = resolveThemeTokens(css);
  return (['light', 'dark'] as const).flatMap((theme) =>
    pairs.map((pair) => {
      const foregroundValue = tokens[theme].get(pair.foreground);
      const backgroundValue = tokens[theme].get(pair.background);
      if (!foregroundValue || !backgroundValue) {
        throw new Error(`Missing color token in ${theme}: ${pair.foreground} / ${pair.background}`);
      }
      const ratio = contrastRatio(foregroundValue, backgroundValue);
      return {
        ...pair,
        theme,
        foregroundValue,
        backgroundValue,
        ratio,
        passes: ratio >= pair.minimum,
      };
    }),
  );
}
