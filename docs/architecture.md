# Architecture

Status: Phase 06 (offline-first PWA and document timeline). This document describes what exists now and marks planned parts explicitly.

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
| `apps/web` | Implemented (Phase 03) | The PaperLoop application: inventory workspaces with revisions, stored in IndexedDB. React 19, Vite 8, React Router, Dexie. Installable offline-first PWA since Phase 06 (Workbox service worker) |
| `packages/brand` | Implemented (Phase 01) | Design tokens, self-hosted fonts, contrast tests, approved logo family, icons, social images. Used by both apps via `workspace:*` |
| `packages/core` | Implemented (Phases 03–04) | Pure TypeScript domain model: IDs, quantities, units, operations, revisions, summaries, document checkouts, submissions, three-way merge planning, provenance, export format. No DOM, React, storage, or translated text |
| `packages/documents` | Implemented (Phase 05) | Template v1 geometry, QR payload, mark interpretation, A4 PDF rendering (pdf-lib, qrcode-generator) |
| `packages/vision` | Implemented (Phase 05) | Local image processing: QR decoding (jsQR), adaptive threshold, fiducials, homography, mark sampling, quality |
| `packages/ui` | Planned | Shared React components, see [`packages/README.md`](../packages/README.md) |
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
| `packages/core` | Domain rules, the reference scenarios, export validation, fast-check properties P1–P5, P9, P10 (seed `20261128`), and the merge engine: conflict codes, resolutions, idempotency, replay tampering, export v2, and properties P11–P17 (seed `20261204`; P17 forges fingerprints to prove duplicates are decided by canonical content) |
| `apps/web` | Persistence on `fake-indexeddb` (atomic commits, stale writes, two connections as two tabs, injected faults, import without replacement, P6–P8), the version 1 to 2 migration from a Phase 03 fixture, a failed upgrade, atomic and concurrent merge confirmations, deletion without orphans, six-table snapshots around every failed, stale, duplicate, and invalid operation, property P18, dictionary parity, filters, form validation |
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

## Physical branches and merging (Phase 04)

Spec: [`.kiro/specs/physical-branch-merge-engine/`](../.kiro/specs/physical-branch-merge-engine/). Modules in `packages/core`: `documents.ts` (checkouts, submissions, idempotency), `merge.ts` (planning and decisions), `provenance.ts` (the `merge.applied` operation and its validation).

```mermaid
graph LR
  R1["Revision #1"] -->|checkout| A["Document A (branch)"]
  R1 -->|checkout| B["Document B (branch)"]
  R1 --> R2["Revision #2 (digital change)"]
  A -->|manual transcription| S["Review batch"]
  B -->|manual transcription| S
  R2 --> S
  S -->|confirmed decisions| R3["Revision #3 (merge.applied)"]
```

- **Checkout**: document ID (`doc_`), branch ID (`br_`), base revision and sequence, schema version 1, language, the selected items with an immutable copy of their base values, and a status (`open → submitted → merged | rejected`, or `open → cancelled`). The base must belong to the workspace and must not be newer than its current revision.
- **Submission**: the document identity repeated, plus explicit changes: `withdraw` and `add` (deltas) and `set` of `name` or `minimum` (absolute). Units and SKUs cannot change on paper. Every payload is validated against its checkout; text is normalized and changes are sorted before comparison, so the same paper transcribed in another order is the same submission. One submission per document: an identical payload is a duplicate with no write; a different one is `submission.payloadMismatch`. The decision compares the full canonical payload, never the fingerprint. The FNV-1a fingerprint is shown to people and checked on import to detect damage; it is not proof of authenticity.
- **Planning** (`planMerge`, pure): per item, documents sorted by ID, so order never matters. Withdrawals are checked against the current quantity (`stock.combinedInsufficient` for several documents, `stock.insufficientCurrent` for one). Additions are applied after withdrawals and never count as available in the same batch (conservative policy: received stock is not verified until merged). Field edits are three-way: equal to the printed or current value is a no-op; a single paper change with no digital change is accepted; anything else is `field.divergent` and needs an explicit choice. Archived or missing items can only be rejected. Malformed input (`batch.*`, `document.*`, `base.notAncestor`, `workspace.archived`) is reported apart from actionable conflicts.
- **Decisions** are stored in `resolutions`, apart from the immutable submissions: accept, allocate (0 to the requested amount; 0 needs a reason), reject with a reason, or choose a field value. Allocations can be partial and need not use all stock, but never exceed the current quantity in total.
- **Commit**: `confirmMerge(batchId, expectedRevisionId, decisions)` runs in one transaction over the six tables. It rechecks the workspace, the expected revision (`merge.stale`), the batch status, and every document, recomputes the plan from stored data, and only if it is ready writes the merge revision, the pointer, the resolution, the batch, and the document statuses.
- **Revision**: `merge.applied` records the batch ID, every source (document, branch, base revision, fingerprint, entry method, note, original changes, and one outcome per change), and the aggregated effects per item. The parent is the previous digital revision. Replay validates that outcomes match their changes, that effects equal the aggregated outcomes, and that stock stays within bounds. The history is validated on import but is not tamper-proof: anyone who can edit the browser's storage or an export file can rewrite it consistently.

### Storage (Dexie schema version 2)

| Table | Primary key | Indexes |
| --- | --- | --- |
| `workspaces`, `revisions` | unchanged from version 1 | unchanged |
| `checkouts` | `documentId` | `workspaceId`, `&branchId` |
| `submissions` | `documentId` | `workspaceId` |
| `batches` | `id` | `workspaceId` |
| `resolutions` | `batchId` | `workspaceId` |

Version 2 only adds tables, so version 1 records are never rewritten. A test opens a genuine Phase 03 database (fixture generated by the Phase 03 repository) and checks that every record is unchanged. If an upgrade fails, IndexedDB rolls the version change back: a test injects a failure and checks that the database stays at version 1 with all its data. The app shows `storage.upgradeFailed` and never deletes or resets a database. A schema test fails if a workspace-owned table lacks the `workspaceId` index that permanent deletion relies on.

Backup before upgrades: export every workspace from **Workspaces → Export** (one JSON file each, with history and documents) and keep the files. Any browser can import them; existing data is never replaced. See the [user guide](en/README.md).

### Export version 2

Exports add `documents: { checkouts, submissions, batches, resolutions }`. Version 1 files still import (with no documents). Import validates, in order: shape, the revision chain and the replay of every operation (snapshots are never trusted), then the documents: base snapshots, fingerprints, statuses, and that each merge source refers to exactly one merged document whose stored submission it repeats unchanged. Import as a copy remaps workspace, revision, operation, document, branch, and batch IDs everywhere, including decision keys, and recomputes fingerprints. Printed papers belong to the original workspace, not to the copy.

## Printing and scanning (Phase 05)

Spec: [`.kiro/specs/document-engine-and-vision/`](../.kiro/specs/document-engine-and-vision/). Everything runs on the device; no image leaves it, and none is stored.

```mermaid
graph LR
  C["Checkout"] -->|"@paperloop/documents/pdf (lazy)"| P["A4 PDF: QR + fiducials + mark grids"]
  P -->|print, mark with a pen| F["Photo or image file"]
  F -->|"@paperloop/vision (lazy)"| R["QR text, homography, dark fractions, quality"]
  R -->|readMarks| V["Values: read / empty / unclear"]
  V -->|person checks and corrects| S["submitDocument (entryMethod 'scan')"]
  S --> M["Review batch and merge (Phase 04 engine)"]
```

- **Template v1** (`packages/documents/src/template.ts`): A4 in millimeters. Four solid 8 mm fiducials at the corners, a 32 mm QR code (error correction M) at the top right, and up to `MAX_PRINTABLE_ITEMS = 8` item blocks of 25 mm. Each item has two fields, Withdraw and Received; each field is three rows (hundreds, tens, units) of ten circles (radius 1.8 mm). The layout depends only on the template version and the line count, so the scanner recomputes it from the stored checkout. Printed text is never read.
- **QR payload**: `PL1:<documentId>:<templateVersion>:<check>`, where `check` is FNV-1a 32-bit over document, branch, workspace, base revision, and template version. It is identical in both languages. A code from another workspace copy, another base revision, or a damaged code is refused (`qr.mismatch`, `qr.format`, `qr.template`). It detects mix-ups, not forgery.
- **PDF** (`@paperloop/documents/pdf`, pdf-lib): standard Helvetica and Courier (WinAnsi, so Spanish accents print; other characters print as `?`). Black on white, no embedded fonts or images, deterministic bytes for the same checkout. Labels follow the document's language.
- **Recognition** (`packages/vision`, no OpenCV): downscale to at most 1600 px and convert to gray; decode the QR with jsQR (retrying on a smoothed, a larger, and a half-size copy); fit a first homography to the QR corners; binarize with an adaptive (Bradley–Roth) threshold; find dark connected components; keep up to five plausible candidates per corner (squarish, solid, about 8 mm, on lighter surroundings); choose the combination of four whose homography reproduces the QR corners within 4 mm and lands on the most printed circle outlines; measure the dark fraction inside each circle (radius 1.1 mm).
- **Mark interpretation** (`marks.ts`): a circle is filled at ≥ 0.45 and faint at 0.20–0.45. A row with exactly one filled circle and no faint one is a digit; no marks is empty; anything else is unclear. A field with an unclear row is unclear and must be typed by a person. Empty rows count as 0 when another row of the field is filled. The design goal is that a field is read exactly or reported unclear, never read as a different number (property P19).
- **Quality**: `good`, `check`, or `poor` from fiducials found, geometric consistency (QR corner error, circle alignment), edge blur, paper brightness, contrast, and resolution. Poor pages are still shown, with the reasons, so a person can decide to retake the photo.
- **Submission**: `entryMethod: 'scan'` with `scan: ScanEvidence` (image SHA-256, capture time, camera or upload, template version, QR text, quality, and for every field its status, recognized value, confidence, and confirmed value, plus whether anything was corrected). Core checks that the evidence describes exactly the document's lines and that the confirmed values are exactly the submitted changes. The merge source repeats the evidence and import checks that it equals the stored submission's.
- **Duplicates**: decided by `contentKey` (identity, changes, note), which ignores the entry method and the evidence. Rescanning a page, or scanning one that was typed in, is a duplicate with no write; different values are `submission.payloadMismatch`. Manual payloads keep their Phase 04 canonical text and fingerprint, so existing data and exports are valid without migration. No new tables.
- **Loading**: the scanner route and `@paperloop/vision` are a separate chunk; pdf-lib and the QR encoder load only when a PDF is requested.

## Application structure (`apps/web`, Phase 03)

| Path | Contents |
| --- | --- |
| `src/app/` | Router, shell (sidebar, top bar, bottom navigation), workspace route, database gate |
| `src/features/` | Workspaces, overview, inventory (table, cards, dialogs), documents (PDF download, transcription), scanner, review, history, settings, "More" |
| `src/storage/` | Dexie schema, repository, error mapping, live queries |
| `src/i18n/` | Typed `en`/`es` dictionaries, provider, `Intl` formatters |
| `src/ui/` | Dialog (native `<dialog>`), field, toasts, page header, notices |

Routes: `/workspaces`, `/settings`, `/w/:id` (overview), `/w/:id/inventory`, `/w/:id/documents`, `/w/:id/documents/:documentId`, `/w/:id/documents/:documentId/transcribe`, `/w/:id/conflicts` (review batch), `/w/:id/history` (branch graph and revisions), `/w/:id/history/:revisionId` (read-only, with provenance for merges), `/w/:id/scanner` (camera or image upload, review, and submission; lazily loaded), `/w/:id/more` (mobile).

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
- Phase 07 release tooling declares build scripts for `esbuild@0.28.2` and `workerd@1.20261127.1`; both are explicitly denied (`false`) in `allowBuilds`. No script is enabled. The reviewed platform binaries work without those postinstall scripts. Release-age and strict dependency-build defaults remain unchanged.
- One `overrides` entry (Phase 06): `workbox-build>rollup` is pinned to 4.68.8 because the newest Rollup was younger than the release-age rule. The rule itself is unchanged.

## Offline use (Phase 06)

`apps/web` is an installable PWA. The service worker only serves the app's own files. It never reads or writes IndexedDB or `localStorage`, so the domain data path is the same as in Phase 03–05.

```mermaid
flowchart LR
  B[vite build] --> M[vite-plugin-pwa injectManifest: precache list into src/sw.ts]
  M --> C[scripts/check-precache.mjs: fails the build if an offline file is missing]
  C --> D[dist/: app files + sw.js + manifest.webmanifest]
  D -- first visit, online --> W[sw.js install: every file into Cache Storage]
  W --> P[OfflineProvider: readiness, updates, tabs, persistence]
```

- **Worker (`src/sw.ts`, Workbox 7.4.1).** Precaches every file of the build (22 files, about 1.4 MiB), including the PDF engine and scanner chunks that the page loads only on demand. Navigations get `index.html` from the cache, so direct links to internal routes open offline. A missing file is a network error, never `index.html`. The worker claims open pages only on its first install. With existing clients, an update waits for the user's "Update now" (`SKIP_WAITING`); a waiting worker may also activate naturally after every tab closes. No open tab reloads without its user's action.
- **Readiness.** "Ready to work offline" means the page is controlled by the worker and the worker reports that every file of its list is in the cache (`GET_PRECACHE_STATUS` over a `MessageChannel`). `navigator.onLine` is shown as advisory only. States: preparing, ready, failed (registration, install, or incomplete cache), plus support states (insecure origin, unsupported browser, development server). An incomplete cache can be repaired online (`REPAIR_PRECACHE`).
- **Updates and tabs.** `vite-plugin-pwa` 2.0.0's prompt-mode helper reloads every tab that saw the waiting worker once it takes control. PaperLoop passes `onNeedReload` so only the tab where the user clicked "Update now" reloads. Other tabs show "updated in another tab" and keep their in-memory work. Before applying, the tab asks the other tabs over `BroadcastChannel('paperloop-offline-v1')` (250 ms) whether they have unfinished work. Unfinished work is an open dialog, a scan under review, or typed transcription text (`offline/guard.ts`). Without `BroadcastChannel`, the user must confirm that no other tab has unfinished work. A lazy chunk that an old tab can no longer load is reported as `app.chunkFailed` ("reload this page").
- **Persistent storage.** Requested once, after the number of workspaces first grows (create or import), and only if the browser does not already persist. The outcome (granted, already, denied, unsupported, error) is stored in `localStorage['paperloop.persist']` and shown in Settings, which never promises that data cannot be removed. Export remains the backup.
- **Build id.** `PAPERLOOP_BUILD_ID` is injected as `__BUILD_ID__` and shown in Settings.

## Document timeline (Phase 06)

`features/documents/timeline.ts` derives a read-only timeline from records that already exist: the checkout (`createdAt`, and `updatedAt` as the cancellation time when cancelled), its submission (`receivedAt`, entry method, scan source and quality), and the revision named by `mergedRevisionId` (merged or rejected). No schema change and no new events. Adding to the review batch, individual decisions, discarded scans, and operator identity are not recorded, and the page says so.

## Planned architecture (not implemented)

- **Deployment (Phase 07):** each app deployed separately as a static site. HTTPS is required for the app's service worker. See [deployment.md](deployment.md).

## Privacy

No analytics, trackers, external fonts, or CDNs. Fonts are bundled from `packages/brand/fonts/` into each app's `dist/`. Astro CLI telemetry is disabled by the root scripts (`ASTRO_TELEMETRY_DISABLED=1`).
