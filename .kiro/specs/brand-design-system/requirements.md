# Requirements Document: Brand Identity and Design System (Phase 01)

Status: **Complete.** The owner selected Concept A, Paper Branch, at the creative gate (Requirement 6). The production family is generated from it.

## Introduction

Phase 01 turns the Electric Ink direction into a working brand system: shared tokens and fonts in `packages/brand`, consumed by both apps, three original logo concepts for selection, and bilingual brand guidelines. It does not build the landing page, the app UI, or production marketing.

Out of scope: final landing page, inventory app, scanner, merge engine, PWA features, production campaign, a shared UI component library, and installing MCP servers or external design tools.

## Requirements

### Requirement 1: Shared brand package

**User Story:** As a developer, I want one brand package, so that both apps use the same tokens without copying values.

1. THE repository SHALL contain `packages/brand` named `@paperloop/brand`, consumed by `apps/landing` and `apps/web` through `"@paperloop/brand": "workspace:*"`.
2. THE package SHALL export CSS entry points for tokens, fonts, base styles, and a Tailwind adapter, and SHALL NOT require a build step.
3. THE apps SHALL NOT define brand color hex values. Only `packages/brand/src/tokens.css` defines them (logo SVG fallbacks excepted).
4. THE package SHALL add no runtime dependencies.

### Requirement 2: Electric Ink color system

**User Story:** As a designer, I want semantic, accessible color tokens, so that meaning stays consistent in light and dark themes.

1. THE tokens SHALL keep the five approved primitives unchanged: `#254CFF`, `#FF6B35`, `#FFD84D`, `#101828`, `#F8FAFF`.
2. THE tokens SHALL define semantic roles for primary and secondary actions, background, surfaces, text, muted text, borders, focus, success, warning, error, merge conflict, physical branch, and digital revision.
3. EVERY semantic color SHALL have a light and a dark value. The theme SHALL follow the OS and be overridable with `data-theme`. Print SHALL use the light theme.
4. WHEN `corepack pnpm --filter @paperloop/brand test` runs, EVERY declared foreground/background pair SHALL meet WCAG 2.2 AA (4.5:1 text, 3:1 non-text) in both themes.
5. Text on Tangerine and Sun Yellow surfaces SHALL use Deep Ink.
6. THE guidelines SHALL require an icon or text label next to every status and conflict color.

### Requirement 3: Typography

**User Story:** As a user, I want fast, offline, legible type in English and Spanish.

1. THE package SHALL self-host Space Grotesk, Inter, and JetBrains Mono as WOFF2 files, with each font's OFL 1.1 license file next to it.
2. THE font files SHALL cover U+0000–00FF, which includes á é í ó ú ü ñ ¿ ¡.
3. THE package SHALL ship one variable file per family and no italics or extra subsets.
4. THE built apps SHALL make no external font requests.

### Requirement 4: Tokens beyond color

1. THE tokens SHALL include a fluid type scale, spacing, radius, borders and focus, shadows, motion, and a 44px touch target.
2. WHEN the user prefers reduced motion, THE motion durations SHALL become 0.

### Requirement 5: App styling strategy

1. THE decision between Tailwind and CSS custom properties for `apps/web` SHALL be recorded in an ADR.
2. `apps/landing` SHALL use Tailwind through the brand adapter, which removes Tailwind's default palette.

### Requirement 6: Logo concepts (creative gate)

**User Story:** As the owner, I want three genuinely different logo concepts, so that I can choose the identity.

1. THE package SHALL contain three original SVG concepts: A Paper Branch, B Infinite Paper, C Physical Merge, each marked exploratory.
2. EACH concept SHALL work in full color, monochrome ink, and reversed monochrome, through CSS custom properties with full-color fallbacks.
3. A dev-only comparison board SHALL show, for each concept: symbol on light and dark, monochrome, horizontal lockup, 16–64px sizes, app-icon and maskable previews, a printed-document header, and the design rationale.
4. THE board SHALL NOT be included in production builds.
5. THE implementer SHALL NOT select a final logo or produce the production logo family before owner approval.

### Requirement 7: Brand guidelines

1. `marketing/brandbook/` SHALL contain equivalent English and Spanish guidelines covering purpose, positioning, tone, color, typography, logo usage, minimum size, clear space, incorrect usage, illustration, photography, accessibility, mobile and desktop, printed documents, and social media.
2. EACH section SHALL state whether it is approved, proposed, or pending logo selection.

### Requirement 8: Validation

1. `corepack pnpm validate` SHALL type-check, test, and build all workspaces with exit code 0.
2. THE report SHALL include actual results for contrast tests, builds, font bundling, external-request checks, and the dev board check.
