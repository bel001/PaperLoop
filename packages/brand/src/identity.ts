// Single source of truth for the product name and taglines.
//
// "PaperLoop" is the working product name. It has NOT been legally cleared
// (trademark search pending). Read the name from here instead of hard-coding
// it, so a rename only needs this file, the static HTML <title> tags, and
// documentation. See packages/brand/README.md ("Renaming").

export type BrandLocale = 'en' | 'es';

export const PRODUCT_NAME = 'PaperLoop';

export const TAGLINES = {
  en: {
    brand: 'Git for the physical world.',
    marketing: 'Work on paper. Sync without losing a thing.',
  },
  es: {
    brand: 'Git para el mundo físico.',
    marketing: 'Trabaja en papel. Sincroniza sin perder información.',
  },
} as const satisfies Record<BrandLocale, { brand: string; marketing: string }>;
