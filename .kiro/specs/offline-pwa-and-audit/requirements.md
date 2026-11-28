# Requirements: Offline-first PWA and Audit Completion (Phase 06, Quick Spec)

Status: **Approved by the owner (D1–D7); implementation and automated verification complete; source published in five authorized commits on 2026-11-28.** Publication evidence and final validation are recorded in [docs/phase06-release.md](../../../docs/phase06-release.md); this is not a public app deployment or physical acceptance. The documentation commit containing that record is the release HEAD verified against `origin/main`. Earlier Chromium results and design deviations are in `design.md` §17. Physical, Android, iPhone, Safari and full-browser-restart acceptance remain pending. Scope: `apps/web` (manifest, worker, offline UI, updates, checks, acceptance scripts), docs. Proposed `.kiro/hooks` remain outside the release until individually observed in a fresh Kiro session. Out of scope: backend, authentication, remote sync, external APIs, new business features, changes to the merge engine or domain contracts, the landing site, Phases 07–09.

Terms. **Offline readiness**: every file the app needs is stored in the browser by the service worker, so the app opens and runs with no server. **Connection**: whether the browser reports network access. The two are independent and are never mixed in the UI or in the code. **Update guard**: a registered reason why applying an update now could lose work in progress.

## R1. Scope and existing work

1. Phase 06 SHALL NOT rebuild functionality that already exists (design §1 lists it): conflict detection, conflict resolution, atomic confirmation, idempotent ingestion, revision history, provenance, scan provenance, export and import with replay validation.
2. The only audit addition is optional item O1 (design §10), included only if the owner approves it. It adds no table, no schema change, and no change to `packages/core`.
3. The Phase 05 physical acceptance is pending and independent. Phase 06 SHALL NOT mark it done, and no Phase 06 document SHALL claim that scanning has been validated on paper.

## R2. Installability

1. The production build SHALL serve a Web App Manifest with `name` and `short_name` "PaperLoop" (never translated), `id`, `start_url` and `scope` `/`, `display` `standalone`, `lang`, `theme_color`, `background_color`, and the existing brand icons (192, 512, and maskable 512). Colors come from the Electric Ink tokens; icons are not copied into the app (they keep coming from `@paperloop/brand`).
2. `index.html` SHALL link the manifest and declare `theme-color` for light and dark schemes.
3. The manifest and icons SHALL be reachable offline.

## R3. Service worker and precache

1. A service worker SHALL be generated only by the production build. The Vite dev server SHALL register none.
2. The precache SHALL contain every file the production build emits (HTML, JavaScript, CSS, fonts, icons, SVG, manifest), including the lazily loaded chunks for the scanner, the PDF engine, and image processing. A file that exceeds a size limit SHALL fail the build, never be skipped silently.
3. Navigations to any internal route (for example `/w/<id>/documents`) SHALL be answered from the cached `index.html` when the network is unavailable. Requests for files that do not exist SHALL NOT fall back to HTML.
4. The service worker SHALL cache nothing outside the precache and SHALL NOT handle cross-origin requests. The app SHALL make no request to any other origin, online or offline.
5. Outdated precache entries SHALL be removed when an update is applied.
6. The scanner, PDF download, document creation, review, history, settings, export, and import SHALL need nothing from the network after the first successful installation.

## R4. Offline readiness and indicator

1. The app SHALL expose these independent states: support (`supported`, `insecure`, `unsupported`), offline readiness (`preparing`, `ready`, `failed`), update (`none`, `available`, `applying`), and connection (`online`, `offline`).
2. A status chip SHALL be visible in the desktop sidebar and on the **More** page of phones. On phones, states that need attention (offline, not ready, failed, update available, updated elsewhere) SHALL also show as a one-line banner on every screen, because the 320 px top bar has no room for a labeled chip. Every status has an icon and text, never color alone, and changes are announced through a polite live region only when they change (not on first render).
3. A **Settings → Offline use** section SHALL show the connection, the offline readiness, the build identifier, the storage estimate and persistence, whether an update is available, and a **Check for updates** button. The connection SHALL be described as reported by the browser, which can be inaccurate.
4. When offline readiness is `ready`, losing the connection SHALL show a short, calm message that data is on this device. When it is not `ready`, losing the connection SHALL warn that the page may not reopen offline.
5. Every string exists in English and Spanish (typed dictionaries, key parity test). New terms are added to the localization glossary before use. Layouts hold at 320 px in both languages, targets are at least 44 px, and the status works in both themes.
6. Unsupported and insecure contexts (for example plain HTTP on a LAN address) SHALL say so plainly and SHALL NOT break the app, which keeps working online.

## R5. Updates

1. A new version SHALL install in the background without changing what the open page runs. The user SHALL be told it is ready and SHALL choose when to apply it ("Update now" or "Later"). The app SHALL NEVER reload by itself, and SHALL NEVER call `skipWaiting` without a user action.
2. While any update guard is active, "Update now" SHALL be disabled and SHALL say why. Guards exist for: an open dialog (which also covers a merge confirmation and its write in flight), a scan under review (values not yet submitted), and a transcription with entered values. IndexedDB transactions are atomic, so a reload during a write loses the write entirely and never leaves partial data; the guards exist to protect typed input, not integrity.
3. Review decisions are saved as they are typed, so an update during a review SHALL lose none of them. A test SHALL prove it.
4. Applying an update SHALL NOT delete, reset, or migrate IndexedDB. This phase makes no schema change.
5. Other open tabs SHALL NOT reload by themselves. When another tab applies an update, they SHALL show a notice to reload when ready, and a failed lazy chunk load SHALL show the same notice instead of a blank page.
6. Update checks SHALL run at load, when the tab becomes visible after at least one hour, and on demand. A check made while offline SHALL fail quietly and say that it could not check.

## R6. Storage

1. When the browser supports it, the app SHALL ask for persistent storage once, after the user creates or imports the first workspace, and SHALL record the outcome. Settings keeps a manual retry. The app SHALL explain that the browser can refuse.
2. Failure to save offline files (quota, blocked storage) SHALL show `failed` with a retry, and SHALL NOT affect the use of the app while online. Failure to register SHALL be handled the same way.
3. No data in `localStorage` or IndexedDB SHALL be touched by service worker installation, update, or removal.
4. Documentation SHALL state browser limits that cannot be tested here (for example, browsers may evict site data that is not persistent) and SHALL NOT claim guarantees.

## R7. Offline workflow

The whole chain SHALL work with no network after installation: workspace → inventory → two documents from the same revision → PDFs → scan → human review → semantic merge → immutable revision → rescan → export → import → close and reopen. Phase 04 and 05 behavior SHALL be unchanged; the existing 136 tests SHALL keep passing.

## R8. Audit completion (optional O1)

1. If approved, a document page SHALL show a read-only timeline derived only from existing records: created (`createdAt`), received (`receivedAt`, entry method, and scan quality when scanned), merged or rejected (the merge revision and its date), and cancelled (`updatedAt`).
2. The timeline SHALL list only recorded events. It SHALL state that adding to a batch, saving decisions, and discarding a batch are not recorded as events, and SHALL NOT imply operator identity (there is no authentication) or tamper-proofing.

## R9. Verification

1. A build check SHALL run as part of `build:web` (so `validate` enforces it) and fail on: a built file missing from the precache, a precache entry missing from the build, a lazy chunk missing, a missing font, icon, manifest, or `index.html`, an invalid manifest, an external URL in HTML, CSS, manifest, or the service worker, or a precache larger than its budget.
2. Pure logic (state machine, update guards, persistence policy) SHALL have unit tests that run in Node.
3. A Playwright acceptance SHALL run against the **production build** (served by `vite preview`, not the dev server) and cover the 14 checks in design §9, with screenshots under `.playwright-mcp/p06/`. Images scanned there are synthetic and labeled so. No claim of physical testing.
4. The final report SHALL state exactly which levels were achieved (for example whether "close and reopen" was a closed page or a restarted browser).

## R10. Engineering

1. Dependencies SHALL be exact stable versions, verified on the registry, with licenses added to `THIRD_PARTY_NOTICES.md` in the same commit as the manifests. `minimumReleaseAge` and `strictDepBuilds` stay at their defaults; no `minimumReleaseAgeExclude` entry is accepted.
2. Hooks SHALL be added only if each one is shown to fire and to help (design §11), and SHALL be removed otherwise.
3. `docs/kiro-usage.md` SHALL record only what actually happened. `docs/architecture.md`, `docs/deployment.md`, the user guides, and the READMEs SHALL describe offline use as implemented only after the acceptance passes, with the physical-device limits stated.
4. No commit or push without owner approval. The landing site is not changed.
