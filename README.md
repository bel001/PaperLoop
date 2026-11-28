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

Phase 07 M0 infrastructure is prepared locally and pending source-publication approval; it is not a public HTTPS deployment. See [validation evidence and remaining gates](docs/phase07-m0.md), [owner setup](docs/phase07-owner-setup.md) and [physical acceptance](docs/en/physical-acceptance.md). The standalone production runner is `corepack pnpm test:offline`. Physical/device results remain pending; the integrated demo does not block M0.

**Phase 06: offline use.** After one visit with a connection, the app opens and works with no connection: creating workspaces, printing PDFs, scanning, reviewing, merging, exporting, and importing. Open tabs offer new versions and reload only when you choose; a waiting version can activate after all tabs close. Before Phase 06, Phase 05 added printing and scanning. The application (`apps/web`) manages inventory workspaces with an immutable revision for every change. Physical documents are checkouts of a revision (each one a branch with its own ID). Each document downloads as an A4 PDF with a QR code and circles to fill in. A returned page is **scanned** with the phone camera or an image file and read on the device (constrained mark recognition, no OCR, no external service), or **transcribed by hand**. A person checks every value, then documents are reviewed in batches with three-way, inventory-aware conflict detection and merged into a new revision that keeps the original requests, the decisions, the source documents, and the scan records. Data lives only in this browser (IndexedDB). It is **not synced** and there is no server. Scanning has been verified on images rendered from the generated PDFs with simulated photo distortions, not yet on printed paper photographed with a phone. There is no public deployment yet.

| Capability | Status |
| --- | --- |
| Monorepo, strict TypeScript, independent app builds | Implemented |
| Shared brand tokens, self-hosted fonts, contrast tests (`packages/brand`) | Implemented |
| Logo family, favicons, app icons, social images | Implemented (Paper Branch) |
| Marketing site (`apps/landing`), English at `/`, Spanish at `/es/` | Implemented (not deployed) |
| Interactive concept simulation of the 10-box conflict | Implemented (simulation only, not the merge engine) |
| Pure domain package (`packages/core`): quantities, operations, revisions, export format | Implemented, with property tests |
| Inventory workspaces in `apps/web`: items, stock with reasons, search and filters | Implemented (local to this browser) |
| Immutable revisions, history, read-only past revisions | Implemented |
| Versioned JSON export and validated import (never replaces existing data) | Implemented |
| English and Spanish application interface, light and dark themes | Implemented |
| Sync between devices or users | Not available (data stays in this browser) |
| Physical documents as branches, manual transcription, idempotent submission | Implemented (Phase 04) |
| Three-way merge with stock rules, conflict review, allocations, provenance | Implemented (Phase 04) |
| A4 PDF and QR generation, camera or image scanning, constrained mark recognition, human review, scan provenance | Implemented (Phase 05; real printer and phone acceptance pending) |
| Installable offline PWA: works with no connection after one online visit, prompted updates, document timeline | Implemented (Phase 06; verified in headless Chromium against the production build; phone, Safari, and real printer pending) |

Phase 06 release evidence and the pending Testing & Deployment inventory are in
[the release record](docs/phase06-release.md): 163 automated tests, 133 earlier
reported Chromium acceptance checks, and a separate 13-case precache suite.
The full browser was not restarted with its profile preserved, persistent
storage was denied, and Android, iPhone, Safari and physical acceptance remain
pending. Two moderate build-only dependency advisories remain documented;
the full dependency tree is not vulnerability-free. Agent Hooks are excluded
until their automatic events are verified in a fresh Kiro session.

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
- Marketing site (`corepack pnpm dev:landing`): http://localhost:4321/ (English) and http://localhost:4321/es/ (Spanish)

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
| `corepack pnpm test` | Run workspace tests (domain, merge properties, persistence, brand, simulation, translations) |
| `corepack pnpm validate` | Type-check, test, and build. Exits non-zero on any failure |

## Repository layout

```
apps/landing/   Astro marketing site (en, es)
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
- [Technical documentation](docs/README.md), including [architecture](docs/architecture.md), [deployment configuration](docs/deployment.md), and [decision records](docs/decisions/)
- [Brand guidelines](marketing/brandbook/brand-guidelines.md)
- [User guide](docs/en/README.md)
- [How Kiro is used](docs/kiro-usage.md)
- [Contributing](CONTRIBUTING.md)

## Privacy

PaperLoop has no analytics, trackers, or external runtime services. Your data will stay on your device. The root scripts disable Astro's CLI telemetry (`ASTRO_TELEMETRY_DISABLED=1`). If you run Astro directly inside `apps/landing`, disable it once with `corepack pnpm --filter @paperloop/landing exec astro telemetry disable`.

## License

[MIT](LICENSE) © 2026 bel001. "PaperLoop" is a working name and has not been cleared as a trademark. Third-party software is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
