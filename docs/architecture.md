# Architecture

Status: Phase 03 (core inventory workspace). This document describes what exists now and marks planned parts explicitly.

## Monorepo

PaperLoop is a single Git repository managed as a pnpm workspace.

```mermaid
graph TD
  root["Workspace root<br/>scripts, shared tsconfig, lockfile"]
  landing["apps/landing<br/>Astro marketing site"]
  web["apps/web<br/>React + Vite application"]
  brand["packages/brand<br/>tokens, fonts, logos"]
  core["packages/core<br/>pure domain model"]
  root --> landing
  root --> web
  landing --> brand
  web --> brand
  web --> core
```

| Path | Status | Role |
| --- | --- | --- |
| `apps/landing` | Implemented (Phase 02) | Bilingual marketing website (en at `/`, es at `/es/`) with an interactive concept simulation. Astro 7 static output, no UI framework |
| `apps/web` | Implemented (Phase 03) | The PaperLoop application: inventory workspaces with revisions, stored in IndexedDB. React 19, Vite 8, React Router, Dexie. Offline-first PWA planned (Phase 06) |
| `packages/brand` | Implemented (Phase 01) | Design tokens, self-hosted fonts, contrast tests, approved logo family, icons, social images. Used by both apps via `workspace:*` |
| `packages/core` | Implemented (Phase 03) | Pure TypeScript domain model: IDs, quantities, units, operations, revisions, summaries, export format. No DOM, React, storage, or translated text |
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

`corepack pnpm test` runs each workspace's `test` script with Node's built-in test runner (type stripping, no test framework). `corepack pnpm validate` runs type checks, tests, and builds.

| Workspace | What the tests cover |
| --- | --- |
| `packages/brand` | WCAG contrast, product identity, generated assets |
| `packages/core` | Domain rules, the reference scenario, export validation, and fast-check properties P1–P5, P9, P10 (seed `20261128`) |
| `apps/web` | Persistence on `fake-indexeddb` (atomic commits, stale writes, two connections as two tabs, injected faults, import without replacement, P6–P8), dictionary parity, filters, form validation |
| `apps/landing` | Simulation model, dictionary parity |

## Domain model (`packages/core`, Phase 03)

Every inventory change is an `Operation` (`item.created`, `item.updated`, `stock.adjusted`, `item.archived`, `item.restored`). `applyOperation(state, op)` is pure: it returns a new state or a language-independent error code and never changes its input.

A `Revision` stores both the operation and the full resulting snapshot:

```ts
interface Revision {
  id: RevisionId;               // rev_<uuid>, immutable
  workspaceId: WorkspaceId;
  parentId: RevisionId | null;  // null only for sequence 0
  sequence: number;             // 0, 1, 2, ... per workspace
  createdAt: string;            // ISO 8601 UTC
  operationId: OperationId;
  operation: Operation;
  state: InventoryState;        // snapshot after the operation
}
```

The snapshot makes every revision inspectable (and printable later) on its own. The operation makes the chain verifiable: an import replays every operation and compares the result with every stored snapshot. Workspace name and archive state are metadata and do not create revisions.

Quantities are whole, non-negative, safe integers up to `MAX_QUANTITY` (10^12). Text input is digits only: exponents, thousands separators (`1,000`, `1.000`), and other ambiguous forms are rejected, never guessed. Totals are grouped per unit and never add different units together. An item's unit can only change while its quantity is 0.

## Storage (`apps/web`, Phase 03)

Dexie 4 over IndexedDB, database `paperloop`, schema version 1:

| Table | Primary key | Indexes | Record |
| --- | --- | --- | --- |
| `workspaces` | `id` | `archived`, `updatedAt` | `{ id, name, createdAt, updatedAt, archived: 0/1, currentRevisionId, importedFrom }` |
| `revisions` | `id` | `workspaceId`, `&[workspaceId+sequence]` (unique) | `Revision` |

All writes go through `src/storage/repository.ts`. `commitOperation(workspaceId, expectedRevisionId, operation)` runs in one read-write transaction: it reads the workspace, rejects the write with `revision.stale` if the current revision is not the expected one, applies the operation, adds the revision, and moves the pointer. Any error aborts the transaction, so nothing is half-written. The unique `[workspaceId+sequence]` index is a second guard against two concurrent writers.

The UI reads with `useLiveQuery`, which Dexie also refreshes when another tab writes. Dialogs remember the revision they were opened on, so a change made in another tab makes the next save fail with `revision.stale` instead of silently overwriting it.

Import never replaces data. A file whose workspace ID or revision IDs already exist is refused, and the user can import it as a copy with new IDs (`importedFrom` keeps the source ID). Inventory items are never deleted, only archived, because past revisions refer to them. Workspaces can be deleted permanently only after they are archived. The dialog warns that deletion is irreversible, offers an export first, and enables the delete button only when the exact workspace name is typed; the repository checks the name again. One transaction removes the workspace and the records of every table that has a `workspaceId` index, so documents, branches, or conflicts added by later schema versions cannot be orphaned. A schema test fails if a new table lacks that index.

Language, theme, and the last opened workspace are preferences in `localStorage` (`paperloop.locale`, `paperloop.theme`, `paperloop.lastWorkspace`), never in workspace data. Nothing is sent to a server and nothing is synced.

## Application structure (`apps/web`, Phase 03)

| Path | Contents |
| --- | --- |
| `src/app/` | Router, shell (sidebar, top bar, bottom navigation), workspace route, database gate |
| `src/features/` | Workspaces, overview, inventory (table, cards, dialogs), history, settings, planned pages |
| `src/storage/` | Dexie schema, repository, error mapping, live queries |
| `src/i18n/` | Typed `en`/`es` dictionaries, provider, `Intl` formatters |
| `src/ui/` | Dialog (native `<dialog>`), field, toasts, page header, notices |

Routes: `/workspaces`, `/settings`, `/w/:id` (overview), `/w/:id/inventory`, `/w/:id/history`, `/w/:id/history/:revisionId`, `/w/:id/documents`, `/w/:id/scanner`, `/w/:id/conflicts` (planned pages with no actions), `/w/:id/more` (mobile).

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

- **Offline-first app (Phase 06):** service worker and web app manifest. IndexedDB persistence exists since Phase 03.
- **Version control (Phase 04):** document checkouts, change extraction, conflict detection, and human-resolved merges in `packages/core`, on top of the Phase 03 revisions.
- **Paper round-trip (Phase 05):** PDF and QR generation in `packages/documents`, scanning and recognition in `packages/vision`.

- **Deployment (Phase 07):** each app deployed separately as a static site. HTTPS is required for the app's service worker.

## Privacy

No analytics, trackers, external fonts, or CDNs. Fonts are bundled from `packages/brand/fonts/` into each app's `dist/`. Astro CLI telemetry is disabled by the root scripts (`ASTRO_TELEMETRY_DISABLED=1`).
