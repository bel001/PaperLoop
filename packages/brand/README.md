# @paperloop/brand

Electric Ink design tokens, self-hosted fonts, the approved logo family, and icons shared by `apps/landing` and `apps/web`. The package has no runtime dependencies and no build step.

## Usage

```jsonc
// apps/<app>/package.json
"dependencies": { "@paperloop/brand": "workspace:*" }
```

```ts
// App entry (Vite or Astro frontmatter). Order matters.
import '@paperloop/brand/fonts.css';   // @font-face for the three families
import '@paperloop/brand/tokens.css';  // custom properties (--pl-*)
import '@paperloop/brand/base.css';    // optional minimal element defaults
```

Tailwind CSS v4 (landing only), in the main CSS file:

```css
@import 'tailwindcss';
@import '@paperloop/brand/tailwind.css'; /* bg-primary, text-text-muted, font-display, ... */
```

## Tokens

| Group | Examples |
| --- | --- |
| Primitives | `--pl-electric-blue`, `--pl-tangerine`, `--pl-sun-yellow`, `--pl-deep-ink`, `--pl-cloud-white` |
| Surfaces and text | `--pl-color-bg`, `--pl-color-surface`, `--pl-color-text`, `--pl-color-text-muted`, `--pl-color-border-strong` |
| Actions | `--pl-color-primary`, `--pl-color-on-primary`, `--pl-color-primary-text`, `--pl-color-secondary-*`, `--pl-color-focus` |
| Status | `--pl-color-success`, `-warning`, `-error` with `-bg` variants |
| Version control | `--pl-color-conflict`, `--pl-color-physical`, `--pl-color-digital` with `-bg` variants |
| Type | `--pl-font-display`, `--pl-font-sans`, `--pl-font-mono`, `--pl-text-xs` … `--pl-text-5xl` |
| Layout | `--pl-space-0` … `--pl-space-9`, `--pl-radius-*`, `--pl-touch-target` |
| Effects | `--pl-shadow-paper`, `--pl-shadow-lifted`, `--pl-shadow-offset`, `--pl-duration-*`, `--pl-ease-*` |

Semantic colors use `light-dark()`. The theme follows the OS. To force a theme, set `data-theme="light"` or `data-theme="dark"` on `<html>` or any container. Print always uses light.

Rules:

- Use semantic tokens in apps, never primitives or derived tones.
- Text on `--pl-color-accent` (Tangerine) or `--pl-color-highlight` (Sun Yellow) must use the matching `--pl-color-on-*` token (Deep Ink).
- Never show status or conflict by color alone. Add an icon and a text label.

## Tests

```sh
corepack pnpm --filter @paperloop/brand test
```

The test checks every approved foreground/background pair against WCAG 2.2 AA in both themes (`src/contrast.ts`). Add new pairs to `CONTRAST_PAIRS` whenever you introduce a new combination.

## Fonts

| Family | File | Weights | License |
| --- | --- | --- | --- |
| Space Grotesk | `fonts/space-grotesk-latin-wght-normal.woff2` | 300–700 | `fonts/space-grotesk-OFL.txt` |
| Inter | `fonts/inter-latin-wght-normal.woff2` | 100–900 | `fonts/inter-OFL.txt` |
| JetBrains Mono | `fonts/jetbrains-mono-latin-wght-normal.woff2` | 100–800 | `fonts/jetbrains-mono-OFL.txt` |

The Latin subset covers English and Spanish (á é í ó ú ü ñ ¿ ¡). The files come from Fontsource 5.3.0 (Google Fonts builds). The license texts come from `github.com/google/fonts`.

## Product identity and renaming

`src/identity.ts` exports `PRODUCT_NAME` and `TAGLINES` (en/es). App code reads the name from there. "PaperLoop" is a **working name** that has not been legally cleared.

To rename, change:

1. `src/identity.ts`.
2. The static `<title>` in `apps/web/index.html`, which cannot import TypeScript.
3. Documentation and the brand guidelines.
4. The logo wordmark: re-run `build:assets` (the wordmark is generated from `PRODUCT_NAME`).

Internal package names (`@paperloop/*`), the `--pl-` CSS prefix, and the `paperloop.locale` storage key are technical identifiers. They can stay unchanged after a rename.

## Logo family (approved: Paper Branch)

| Folder | Content |
| --- | --- |
| `logo/source/` | **Editable** symbol sources (primary and small-size). Edit these, never the generated files. |
| `logo/` | Generated horizontal, vertical, symbol, small symbol, wordmark, and print SVGs in color, dark, black, and white. All text is outlined. |
| `icons/` | `favicon.svg`, `favicon.ico` (16/32/48), `favicon-16x16.png`, `favicon-32x32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `maskable-icon-512.png` |
| `social/` | Open Graph EN and ES (1200×630), GitHub social preview (1280×640) |

Regenerate everything after editing a source or `src/identity.ts`:

```sh
corepack pnpm --filter @paperloop/brand build:assets
corepack pnpm --filter @paperloop/brand test   # checks sizes, ICO, self-contained SVGs
```

The generator uses `sharp`, `opentype.js`, and static `@fontsource/*` fonts as **devDependencies**. None is shipped to users.

### Using the logo in apps

```ts
import logoUrl from '@paperloop/brand/logo/paperloop-logo.svg?url'; // <img src>
import logoSvg from '@paperloop/brand/logo/paperloop-logo.svg?raw'; // inline (Astro set:html)
```

### Favicons and app icons

```ts
// vite.config.ts (or astro.config.mjs → vite.plugins)
import { paperloopBrandIcons } from '@paperloop/brand/vite';
plugins: [paperloopBrandIcons()];
```

The plugin serves `/favicon.ico` and the other icons in dev and copies them to the `dist/` root at build time, so apps keep no icon copies. Add the links in `<head>`: `BRAND_ICON_LINKS` from the same module (Astro), or the three static tags in `apps/web/index.html`. The web manifest that references `icon-192`, `icon-512`, and the maskable icon is added in Phase 06.