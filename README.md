**English** | [Español](README.es.md)

<p><img src="packages/brand/logo/paperloop-logo.svg" alt="PaperLoop" height="56"></p>

# PaperLoop

**Git for the physical world.**
*Work on paper. Sync without losing a thing.*

## About

PaperLoop turns printed documents into offline, version-controlled interfaces for digital applications. You generate a versioned PDF from a digital workspace, people edit it on paper, and PaperLoop scans it, extracts the changes, detects conflicts, and merges them into a new revision that keeps the provenance of every document.

The first demonstration domain is inventory. Two workers edit copies printed from the same revision, PaperLoop detects that their combined requests exceed stock, and a human resolves the conflict.

PaperLoop is built for the Kiroween 2026 hackathon (Frankenstein category).

## Status

**Phase 01 complete: brand identity and design system.** The repository contains the monorepo, the shared brand package with the approved logo family, and placeholder pages for both apps. The product features described above are **planned, not implemented yet**. There is no public deployment yet.

| Capability | Status |
| --- | --- |
| Monorepo, strict TypeScript, independent app builds | Implemented |
| Shared brand tokens, self-hosted fonts, contrast tests (`packages/brand`) | Implemented |
| Logo family, favicons, app icons, social images | Implemented (Paper Branch) |
| Marketing site (`apps/landing`) | Placeholder page |
| Application (`apps/web`) | Placeholder page |
| Inventory workspace, versioning, merge engine | Planned (Phases 03–04) |
| PDF and QR generation, scanning, computer vision | Planned (Phase 05) |
| Conflict resolution, audit history, offline PWA | Planned (Phase 06) |
| English and Spanish interface | Planned (Phases 02–03) |

## Prerequisites

- Node.js 24 (verified with 24.20.0; see `.nvmrc`)
- Corepack, which ships with Node.js 24. No global pnpm install is needed: Corepack downloads the pinned pnpm 12.23.0 the first time you run `corepack pnpm`.

If you already have pnpm 12.23.0 on your `PATH`, you can drop the `corepack` prefix from every command. On Node.js 25 or newer, Corepack is no longer bundled. Install Corepack or pnpm at user level, or use Node.js 24.

## Getting started

```sh
git clone https://github.com/bel001/PaperLoop.git
cd PaperLoop
corepack pnpm install
corepack pnpm dev:web
```

- Application: http://localhost:5173/
- Marketing site (`corepack pnpm dev:landing`): http://localhost:4321/

For a reproducible install that never changes the lockfile, use `corepack pnpm install --frozen-lockfile`.

## Scripts

Run from the repository root:

| Command | What it does |
| --- | --- |
| `corepack pnpm dev:landing` | Start the marketing site dev server |
| `corepack pnpm dev:web` | Start the application dev server |
| `corepack pnpm build:landing` | Build only the marketing site to `apps/landing/dist/` |
| `corepack pnpm build:web` | Build only the application to `apps/web/dist/` |
| `corepack pnpm build` | Build both apps |
| `corepack pnpm preview:landing` | Serve the built marketing site |
| `corepack pnpm preview:web` | Serve the built application (http://localhost:4173/) |
| `corepack pnpm typecheck` | Type-check all workspaces |
| `corepack pnpm test` | Run workspace tests (brand contrast checks) |
| `corepack pnpm validate` | Type-check, test, and build. Exits non-zero on any failure |

## Repository layout

```
apps/landing/   Astro marketing site
apps/web/       React + Vite application
packages/brand/ Design tokens, fonts, logo, icons (see packages/brand/README.md)
marketing/      Brand guidelines and launch materials
docs/           Technical docs (English) and user docs (docs/en, docs/es)
scripts/        Workspace helper scripts
.kiro/          Kiro steering, specs, and hooks
.github/        GitHub configuration (CI planned)
```

## Documentation

- [Kiro steering](.kiro/steering/) and [specifications](.kiro/specs/)
- [Technical documentation](docs/README.md), including [architecture](docs/architecture.md) and [decision records](docs/decisions/)
- [Brand guidelines](marketing/brandbook/brand-guidelines.md)
- [User guide](docs/en/README.md)
- [How Kiro is used](docs/kiro-usage.md)
- [Contributing](CONTRIBUTING.md)

## Privacy

PaperLoop has no analytics, trackers, or external runtime services. Your data will stay on your device. The root scripts disable Astro's CLI telemetry (`ASTRO_TELEMETRY_DISABLED=1`). If you run Astro directly inside `apps/landing`, disable it once with `corepack pnpm --filter @paperloop/landing exec astro telemetry disable`.

## License

[MIT](LICENSE) © 2026 bel001. "PaperLoop" is a working name and has not been cleared as a trademark. Third-party software is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
