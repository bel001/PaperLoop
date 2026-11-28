# Architecture

Status: Phase 00 (project foundation). This document describes what exists now and marks planned parts explicitly.

## Monorepo

PaperLoop is a single Git repository managed as a pnpm workspace.

```mermaid
graph TD
  root["Workspace root<br/>scripts, shared tsconfig, lockfile"]
  landing["apps/landing<br/>Astro marketing site"]
  web["apps/web<br/>React + Vite application"]
  pkgs["packages/*<br/>(planned)"]
  root --> landing
  root --> web
  landing -.planned.-> pkgs
  web -.planned.-> pkgs
```

| Path | Status | Role |
| --- | --- | --- |
| `apps/landing` | Implemented (Phase 02) | Bilingual marketing website (en at `/`, es at `/es/`) with an interactive concept simulation. Astro 7 static output, no UI framework |
| `apps/web` | Implemented (placeholder) | The PaperLoop application. React 19, Vite 8. Offline-first PWA planned |
| `packages/brand` | Implemented (Phase 01) | Design tokens, self-hosted fonts, contrast tests, approved logo family, icons, social images. Used by both apps via `workspace:*` |
| `packages/*` (others) | Planned | Shared libraries, see [`packages/README.md`](../packages/README.md) |
| `marketing/` | Brand guidelines (Phase 01) | Brand and launch materials, never imported by apps |
| `docs/` | Implemented | Technical docs (English) and user docs (`en/`, `es/`) |
| `.kiro/` | Implemented | Kiro steering, specs, and hooks |
| `scripts/pnpm.mjs` | Implemented | Re-invokes the running pnpm for root scripts ([ADR-0002](decisions/0002-pnpm-via-corepack.md)) |

## Dependency rules

- Apps may depend on packages. Packages never depend on apps. Apps never import from each other.
- `packages/core` has no DOM, React, or internal package dependencies.
- `packages/documents` and `packages/vision` may depend on `packages/core`.
- `packages/ui` may depend on `packages/brand`.
- Internal dependencies use `workspace:*`.

## Build and run independence

Each app has its own `package.json`, configuration, `dist/` output, and `dev`, `build`, `preview`, and `typecheck` scripts. A failure in one app does not block building the other. This was verified in Phase 00 by breaking `apps/web` and building `apps/landing` successfully.

| | `apps/landing` | `apps/web` |
| --- | --- | --- |
| Dev URL | http://localhost:4321/ | http://localhost:5173/ |
| Build output | `apps/landing/dist/` (static) | `apps/web/dist/` (static SPA) |

## TypeScript

`tsconfig.base.json` holds the shared strict rules (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `verbatimModuleSyntax`). `apps/web` extends it. `apps/landing` extends Astro's `strictest` preset and then the base. TypeScript 6.0.3 is defined once in the pnpm catalog ([ADR-0001](decisions/0001-typescript-6.md)).

## Styling

Both apps import `@paperloop/brand/fonts.css`, `tokens.css`, and `base.css`. `apps/landing` maps Tailwind utilities to the brand variables with `@paperloop/brand/tailwind.css`. `apps/web` uses plain CSS with the same variables ([ADR-0003](decisions/0003-app-styling-css-custom-properties.md)). Only `packages/brand/src/tokens.css` defines color values.

Logos are imported from `@paperloop/brand/logo/*`. Favicons and app icons are served and emitted at each site root by `paperloopBrandIcons()` from `@paperloop/brand/vite`, so apps keep no copies. Brand assets are generated at authoring time by `packages/brand/scripts/build-assets.mjs` (devDependencies only) and committed.

`astro dev` also serves a review board at `/brand-preview`, injected by a dev-only integration in `apps/landing/astro.config.mjs`. It is not part of production builds.

## Tests

`corepack pnpm test` runs each workspace's `test` script. Today that means the `packages/brand` tests (WCAG contrast, product identity, generated asset checks), which use Node's built-in test runner with no test framework installed. `corepack pnpm validate` runs type checks, tests, and builds.

## Marketing site (Phase 02)

- **Routing**: Astro native i18n with `prefixDefaultLocale: false`. `pages/index.astro` and `pages/es/index.astro` only pass a locale to `layouts/Landing.astro`.
- **Copy**: typed dictionaries in `src/i18n/`. Spanish `satisfies` the English shape, and `i18n.test.ts` checks key and placeholder parity.
- **Interactivity**: three small bundled scripts (nav and theme, the demo, plus an inline theme bootstrap). There are no React islands.
- **Demo**: `src/demo/simulation.ts` is a pure, tested model used only for the marketing simulation. It does not import from `apps/web` or `packages/*` and is not the future merge engine.
- **Progressive enhancement**: without JavaScript, the demo shows a static walkthrough and the navigation shows all links.
- **Configuration**: `PUBLIC_SITE_URL` and `PUBLIC_APP_URL` ([deployment.md](deployment.md)).

## Supply chain

- One lockfile (`pnpm-lock.yaml`), exact direct versions, `--frozen-lockfile` for verification.
- pnpm defaults kept: `strictDepBuilds` (dependency build scripts need explicit approval in `allowBuilds`) and `minimumReleaseAge` (versions younger than 24 hours are not installed).
- No dependency has required a build script so far, so `allowBuilds` is empty.

## Planned architecture (not implemented)

- **Offline-first app (Phases 03 and 06):** IndexedDB persistence, service worker, web app manifest. All runtime assets bundled locally.
- **Version control (Phase 04):** immutable revisions, document checkouts, change extraction, conflict detection, and human-resolved merges in `packages/core`.
- **Paper round-trip (Phase 05):** PDF and QR generation in `packages/documents`, scanning and recognition in `packages/vision`.
- **Internationalization (Phases 02 and 03):** see [i18n.md](i18n.md).
- **Deployment (Phase 07):** each app deployed separately as a static site. HTTPS is required for the app's service worker.

## Privacy

No analytics, trackers, external fonts, or CDNs. Fonts are bundled from `packages/brand/fonts/` into each app's `dist/`. Astro CLI telemetry is disabled by the root scripts (`ASTRO_TELEMETRY_DISABLED=1`).
