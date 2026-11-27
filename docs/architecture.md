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
| `apps/landing` | Implemented (placeholder) | Public marketing website. Astro 7, Tailwind CSS 4, static output |
| `apps/web` | Implemented (placeholder) | The PaperLoop application. React 19, Vite 8. Offline-first PWA planned |
| `packages/*` | Planned | Shared libraries, see [`packages/README.md`](../packages/README.md) |
| `marketing/` | Planned content | Brand and launch materials, never imported by apps |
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

## Supply chain

- One lockfile (`pnpm-lock.yaml`), exact direct versions, `--frozen-lockfile` for verification.
- pnpm defaults kept: `strictDepBuilds` (dependency build scripts need explicit approval in `allowBuilds`) and `minimumReleaseAge` (versions younger than 24 hours are not installed).
- No dependency in Phase 00 required a build script, so `allowBuilds` is empty.

## Planned architecture (not implemented)

- **Offline-first app (Phases 03 and 06):** IndexedDB persistence, service worker, web app manifest. All runtime assets bundled locally.
- **Version control (Phase 04):** immutable revisions, document checkouts, change extraction, conflict detection, and human-resolved merges in `packages/core`.
- **Paper round-trip (Phase 05):** PDF and QR generation in `packages/documents`, scanning and recognition in `packages/vision`.
- **Internationalization (Phases 02 and 03):** see [i18n.md](i18n.md).
- **Deployment (Phase 07):** each app deployed separately as a static site. HTTPS is required for the app's service worker.

## Privacy

No analytics, trackers, external fonts, or CDNs. Astro CLI telemetry is disabled by the root scripts (`ASTRO_TELEMETRY_DISABLED=1`).
