# Design Document: Brand Identity and Design System (Phase 01)

## Package layout

```
packages/brand/
├── package.json        # @paperloop/brand, no runtime dependencies
├── README.md
├── tsconfig.json
├── fonts/              # 3 variable WOFF2 files (Latin) + OFL.txt per family
├── logo/
│   ├── source/         # EDITABLE: paperloop-symbol.svg, paperloop-symbol-small.svg
│   └── *.svg           # GENERATED production family (outlined text, no CSS vars)
├── icons/              # GENERATED favicons and app icons
├── social/             # GENERATED Open Graph (EN, ES) and GitHub preview
├── scripts/build-assets.mjs   # authoring-time generator (sharp + opentype.js)
└── src/
    ├── tokens.css      # single source of truth (primitives + semantic + scales)
    ├── fonts.css       # @font-face with relative URLs to ../fonts
    ├── base.css        # minimal element defaults, focus ring, reduced motion
    ├── tailwind.css    # Tailwind v4 @theme inline adapter (landing only)
    ├── identity.ts     # PRODUCT_NAME and TAGLINES (en/es)
    ├── vite-plugin.mjs # serves and emits icons at the site root for both apps
    ├── contrast.ts     # WCAG math, token resolver, approved pair list
    └── *.test.ts       # contrast, identity, asset tests
```

Presentation images for people (square, horizontal, overview board) live in `marketing/brandbook/assets/`, because no app serves them.

## Approved logo: Concept A "Paper Branch"

Owner decision: Concept A. The exploration is recorded in `exploration/README.md`.

### Refinements (compared with `exploration/concept-a-original.svg`)

| Issue | Change |
| --- | --- |
| At 16 px the graph read as a "D" with a dot | The revision line now runs past both commits, from y 11 to y 53, so it reads as continuing history rather than a closed letter. A separate small-size symbol is used at 16–24 px. |
| Branch too short and close to the line | The branch lane moved from x 38 to x 40 and now runs parallel (a vertical segment from y 28 to 36) before merging back. |
| Stroke imbalance | Strokes 4.5 → 5. Commits r 5 → 6. The change node stays at r 6 with a 3-unit ring. The middle commit was dropped because it merged with the line in monochrome. |
| Optical alignment | Line at x 22 and branch at x 40, centered on the 42-unit sheet (10–52). Fold enlarged to 14 units. |
| Monochrome lost the fold | Mono variants knock out the graph and outline the fold edge, so one ink shows sheet, fold, and graph. |

### Small-size symbol (16–24 px)

Same sheet and fold, one revision line, one branch into the change node. Strokes 7, commit r 6, change node r 7.5. It is used for `favicon.svg`, `favicon-16x16.png`, `favicon-32x32.png`, and the 16 and 32 px entries of `favicon.ico`.

### Generation

`corepack pnpm --filter @paperloop/brand build:assets` reads the two source SVGs and `identity.ts`, then writes every production file. It outlines the wordmark with Space Grotesk Bold through opentype.js, using a local path serializer because opentype.js 2.0 `toPathData()` emitted NaN coordinates. Maskable scaling is computed so that the sheet corners sit at 76% of the radius, below the 80% limit. The generated files are committed, so the apps need no generation step. `src/assets.test.ts` checks dimensions, ICO structure, and that every SVG is self-contained.

### App integration

`paperloopBrandIcons()` (in `@paperloop/brand/vite`) serves the icon files in dev and emits them to `dist/` root at build time, in both Vite and Astro. Apps keep no copies. Head links are `/favicon.ico` (48×48), `/favicon.svg`, and `/apple-touch-icon.png`. The web manifest (`icon-192`, `icon-512`, `maskable-icon-512`) is added in Phase 06.

`exports` maps `./tokens.css`, `./fonts.css`, `./base.css`, `./tailwind.css`, `./contrast`, and `./concepts/*`. Apps import the CSS through Vite (`import '@paperloop/brand/tokens.css'`), so the font URLs are rebased and fingerprinted into each app's `dist/`.

## Token architecture

- **Primitives**: the five approved colors plus derived tones (`--pl-blue-700`, `--pl-tangerine-700`, and so on). Apps never use derived tones directly.
- **Semantic tokens** use `light-dark(light, dark)` with `color-scheme: light dark` on `:root`, so each role is declared once. `[data-theme='light'|'dark']` overrides the OS preference. `@media print` forces light.
- **Browser support**: `light-dark()` is Baseline 2024 (Chrome 123, Firefox 120, Safari 17.5). This is acceptable for a 2026 PWA. Older browsers get no semantic colors, which is a known trade-off.
- **Prefix**: `--pl-` avoids collisions with frameworks.

### Color roles

| Role | Light | Dark | Rule |
| --- | --- | --- | --- |
| Primary action | Electric Blue + Cloud White text | Blue 300 + Deep Ink text | Electric Blue on Deep Ink is only 3.01:1, so dark mode uses a lighter blue |
| Focus | Electric Blue | Sun Yellow | ≥ 3:1 on every surface |
| Merge conflict | Tangerine 700 text, Tangerine surface + ink | Tangerine 300 | Always with icon + label |
| Physical branch | Tangerine family | Tangerine 300 | Paper = warm |
| Digital revision | Electric Blue family | Blue 300 | Digital = blue |
| Warning | Yellow 800 text, Yellow 100 bg | Sun Yellow | Sun Yellow is never text on light (1.32:1) |
| Success / Error | Green / Red 700 | Green / Red 300 | Distinct hues from conflict |

### Contrast verification

`contrast.ts` parses `tokens.css`, resolves `var()` and `light-dark()` per theme, and checks 52 declared pairs in both themes (104 checks) using the WCAG 2.2 relative luminance formula. `node --test` runs it with Node 24's built-in TypeScript type stripping, so no test framework is installed. The dev board renders the same results.

## Fonts

- **Source**: files from Fontsource 5.3.0 (`@fontsource-variable/*`), which repackages the Google Fonts builds. They are vendored as files, not installed as dependencies.
- **License text**: copied byte-for-byte from `github.com/google/fonts/ofl/<family>/OFL.txt`.
- **Coverage**: Latin subset only (U+0000–00FF and common punctuation), which is enough for English and Spanish. Total size 111 KB for three variable files.
- **Weights used**: Space Grotesk 300–700, Inter 100–900, JetBrains Mono 100–800 (variable axes). `font-display: swap`.

## Styling strategy (ADR-0003)

- **`apps/web`**: plain CSS with brand custom properties. No Tailwind. Component CSS lives next to components when they exist.
- **`apps/landing`**: Tailwind v4 through `@paperloop/brand/tailwind.css`, which maps utilities to the brand variables (`bg-primary`, `text-text-muted`) and removes the default palette.

The two apps share tokens and fonts but have separate layouts and CSS. No shared UI component library is created in this phase.

## Logo concepts

Each concept is a 64×64 SVG whose colors come from four role variables with full-color fallbacks: `--pl-logo-primary`, `--pl-logo-secondary`, `--pl-logo-tertiary`, and `--pl-logo-paper`. Each SVG embeds a `<style>` block with concept-prefixed classes (`pla-`, `plb-`, `plc-`), so inlining several copies never conflicts. No `id` attributes are used, so there are no duplicate IDs when a concept is inlined many times.

### Comparison board

An Astro integration injects `/brand-preview` only when `command === 'dev'`. The page lives in `apps/landing/src/dev/` (not in `src/pages`), so `astro build` never emits it. It imports the concept SVGs with `?raw` and inlines them.

### Raster check

`sharp`, already present as Astro's optional dependency, was used ad hoc to render each concept at 16–96px in light, dark, and mono. The result guided one redesign of concept C. No rendering script is committed.

## After logo approval (not started)

The selected concept becomes production assets: wordmark converted to outlines, symbol, horizontal and vertical lockups, mono variants, favicon (SVG + 32px PNG), PWA icons (192, 512, maskable 512), Apple touch icon (180), GitHub social preview (1280×640), Open Graph image (1200×630), and a presentation board. Raster files will be generated from the SVGs with a script that runs at authoring time, so no runtime dependency is added.

## Validation

| Check | Command |
| --- | --- |
| Contrast | `corepack pnpm --filter @paperloop/brand test` |
| Types, tests, builds | `corepack pnpm validate` |
| Fonts bundled, no external requests | inspect `apps/*/dist` for `.woff2` and `https?://` in `src`, `href`, `url()` |
| Board | `corepack pnpm dev:landing`, then GET `/brand-preview` returns 200 and `dist/brand-preview` is absent |
