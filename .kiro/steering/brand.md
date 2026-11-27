---
inclusion: always
---

# Brand: Electric Ink

## Taglines

| | English | Español |
| --- | --- | --- |
| Brand | Git for the physical world. | Git para el mundo físico. |
| Marketing | Work on paper. Sync without losing a thing. | Trabaja en papel. Sincroniza sin perder información. |

## Source of truth

- Tokens, fonts, and contrast tests: `packages/brand` (`src/tokens.css`). Never hard-code hex colors or font stacks in apps. Use `--pl-*` semantic tokens.
- Guidelines: `marketing/brandbook/brand-guidelines.md` (EN) and `brand-guidelines.es.md` (ES).
- Logo: **approved, Concept A "Paper Branch"**. Production files live in `packages/brand/logo/`, `icons/`, and `social/`, generated from `logo/source/` by `pnpm --filter @paperloop/brand build:assets`. Never copy logo or icon files into apps:
  - Import SVGs from `@paperloop/brand/logo/*`.
  - Serve icons with `paperloopBrandIcons()` from `@paperloop/brand/vite`.
- Below 32 px, use `paperloop-symbol-small.svg`. In print, use `paperloop-print.svg`.
- Product name and taglines: `@paperloop/brand/identity`. "PaperLoop" is a working name that has not been cleared as a trademark. Never claim it has been.

## Palette

| Token | Hex | Role |
| --- | --- | --- |
| Electric Blue | `#254CFF` | Primary actions, links, digital revisions |
| Tangerine | `#FF6B35` | Physical branches, merge conflicts |
| Sun Yellow | `#FFD84D` | Highlights, warnings, dark-mode focus |
| Deep Ink | `#101828` | Text, dark surfaces |
| Cloud White | `#F8FAFF` | Light backgrounds, text on blue |

Rules:

- Text on Tangerine or Sun Yellow surfaces is always Deep Ink.
- Never use Tangerine or Sun Yellow as text on light backgrounds.
- In dark mode, primary buttons and links use `--pl-blue-300`, because Electric Blue on Deep Ink is only 3.01:1.
- Status and conflicts always pair color with an icon and a text label.
- Add every new color pairing to `CONTRAST_PAIRS` in `packages/brand/src/contrast.ts`, and keep `pnpm test` passing.

## Typography

Space Grotesk for headlines and the wordmark, Inter for body and UI, JetBrains Mono for revision and document IDs. The fonts are self-hosted variable WOFF2 files (Latin subset, OFL 1.1). Never load fonts from a CDN.

## Personality per surface

- `apps/landing`: bold, vibrant, contemporary. Big type, confident color blocks, paper and ink motifs. Uses Tailwind through `@paperloop/brand/tailwind.css`.
- `apps/web`: professional, accessible, clean, efficient. Color carries meaning, not decoration. Uses plain CSS with brand custom properties (ADR-0003).
- Printed documents: recognition accuracy before branding. Monochrome logo in the header only.

## Avoid

Generic AI gradients, heavy glassmorphism, muted corporate grays as the main palette, repetitive card grids, stock photography, Halloween decorations, and decoration that does not communicate anything.
