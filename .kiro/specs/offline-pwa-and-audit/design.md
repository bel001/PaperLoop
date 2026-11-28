# Design: Offline-first PWA and Audit Completion (Phase 06)

## 1. What already exists (no rebuild)

Reviewed before designing: steering (`product`, `tech`, `structure`, `testing`, `localization`, `brand`, `hackathon`, `git-workflow`), the specs of Phases 00, 03, 04, and 05, `apps/web` (Vite config, routes, storage, i18n, UI), `docs/architecture.md`, `docs/deployment.md`, `docs/kiro-usage.md`, `THIRD_PARTY_NOTICES.md`.

The roadmap and the Phase 00 design (§12) list Phase 06 as "conflict resolution UI, audit history, PWA and service worker". Most of that landed earlier:

| Planned for Phase 06 | Status | Where |
| --- | --- | --- |
| Conflict detection (combined and single shortage, divergent fields, archived or missing items, overflow) | Done in Phase 04 | `core/merge.ts`, P11–P18 |
| Conflict resolution UI: allocate, reject with reason, choose a value, confirm, stale plan, cross-tab notice | Done in Phase 04 | `features/review/ReviewPage.tsx` |
| Atomic commit, idempotent ingestion, no double apply | Done in Phases 04 and 05 | `repository.confirmMerge`, `contentKey`, `integrity.test.ts` |
| Audit history: immutable revisions, branch graph, read-only revision details, provenance with original requests and per-change outcomes | Done in Phases 03 and 04 | `features/history/*` |
| Scan provenance (image hash, quality, read versus confirmed values) | Done in Phase 05 | `ScanDetails.tsx`, `ScanEvidence` |
| Export and import with replay and provenance validation | Done in Phases 03–05 | `core/exchange.ts` |
| Local-first storage (IndexedDB) | Done in Phase 03 | `storage/*` |
| **Web App Manifest, service worker, precache, offline indicator, update flow** | **Not done: this phase** | `vite.config.ts` still says "added in Phase 06" |

Remaining audit gaps found in the code, all small:

1. A cancelled document shows its status, but not when it was cancelled (`updatedAt` is stored and never shown). A discarded review batch stays in the database and is never shown.
2. Adding to a batch, saving decisions, and discarding a batch are state changes with a timestamp, not events. They cannot be listed as a history without a new table.
3. There is no operator identity, because there is no authentication. This stays out of the MVP and must be said plainly wherever an audit trail is shown.

Gap 1 is covered by the optional timeline O1 (§10). Gaps 2 and 3 are documented, not fixed.

## 2. Architecture

```mermaid
graph TD
  subgraph build["vite build (production only)"]
    V[Vite bundle + brand icons] --> P[vite-plugin-pwa: manifest + generateSW]
    P --> SW["sw.js + workbox runtime: precache of every built file"]
    SW --> C["scripts/check-precache.mjs: fails the build on any gap"]
  end
  subgraph app["apps/web runtime"]
    R["src/offline/OfflineProvider: registerSW + state machine"] --> UI["status chip / banner / Settings card"]
    G["update guards: Dialog, scan review, transcription"] --> R
    R -->|"user confirms, no guards"| U["updateSW(true): skip waiting, reload this tab"]
  end
  SW -. installs and caches .-> B[(Cache Storage)]
  A[(IndexedDB, untouched)]
```

Nothing in the data path changes. The service worker only serves files; it never reads or writes IndexedDB or `localStorage`.

## 3. Tooling decision and alternatives

Chosen: **`vite-plugin-pwa` 2.0.0** with **Workbox 7.4.1** (`workbox-build`, `workbox-window`), strategy `generateSW` (implemented as `injectManifest` instead; see §17), `registerType: 'prompt'`. Verified on the registry: MIT, `vite` peer range includes `^8.0.0`, last registry update 2026-10-03 (`workbox-build` 7.4.1: 2026-05-04). The v2.0.0 notes and the package README list two changes: Node 20.19.0 or newer is required (this repository uses Node 24) and an optional `@vite-pwa/assets-generator` peer range was widened. The documented usage this design needs (`registerType: 'prompt'`, `generateSW`, `virtual:pwa-register`) is described in the current guides; the implementation confirms it against the installed version before relying on it (task T1).

Probe (resolved in a temporary folder outside the repository, nothing installed): `pnpm install --lockfile-only` gives 0 packages with `requiresBuild`. About 330 lockfile entries are new compared with the repository lockfile, almost all build-time (Babel, Rollup, Terser, Ajv, `glob`). Only `workbox-window` (a few KB) is bundled into the app; the Workbox runtime is bundled into `sw.js`. Findings to handle:

- `@trickfilm400/rollup-plugin-off-main-thread@3.0.0-pre1` (a dependency of `workbox-build`) and `gensync@1.0.0-beta.2` (Babel) are transitive prereleases, build-time only. They are documented in `THIRD_PARTY_NOTICES.md`, like `get-tsconfig` beta before.
- `rollup@4.68.9` binaries (nine platform packages) were younger than the 24-hour `minimumReleaseAge`. pnpm then **rewrote `pnpm-workspace.yaml` with a `minimumReleaseAgeExclude` list** (in the probe folder). Implementation SHALL NOT accept that. It pins `rollup` through `overrides` to a version older than 24 hours, checks that `git diff pnpm-workspace.yaml` has no exclude entries, and asks the owner to approve the override because it edits the pnpm policy file.
- `glob@11.1.0` is reported deprecated by pnpm; build-time only.

| Option | Pros | Cons | Verdict |
| --- | --- | --- | --- |
| A. `vite-plugin-pwa` + `generateSW` | Revisioned precache, all-or-nothing install, outdated-cache cleanup, navigation fallback, a prompt-mode message handler, all maintained and widely used | About 330 build-time lock entries, two transitive prereleases | **Chosen** |
| B. `vite-plugin-pwa` + `injectManifest` with our own `sw.ts` | Full control of the worker | Same dependencies, more code. `generateSW` can still add custom code with `importScripts` | Not needed |
| C. Own worker plus a ~60-line Vite plugin that emits the manifest | No new dependencies | Reimplements revisioning, atomic install, cleanup, and routing, which is exactly where bugs cost offline access | Fallback if the owner rejects the dependency tree |
| D. `workbox-build` in a post-build script, no plugin | Saves the plugin | Manifest, registration, and virtual module written by hand; the plugin is thin | Rejected: little saved |
| E. `registerType: 'autoUpdate'` | Less UI | Reloads by itself, which the owner forbids | Rejected |

## 4. Manifest and service worker configuration

```ts
VitePWA({
  strategies: 'generateSW',
  registerType: 'prompt',
  injectRegister: false,              // src/offline registers, so the state is ours
  devOptions: { enabled: false },     // production build only
  manifest: {
    id: '/', name: 'PaperLoop', short_name: 'PaperLoop', lang: 'en',
    start_url: '/', scope: '/', display: 'standalone', orientation: 'any',
    theme_color: '#f8faff', background_color: '#f8faff',
    categories: ['productivity', 'business'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/maskable-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{html,js,css,woff2,svg,png,ico,webmanifest}'],
    maximumFileSizeToCacheInBytes: 1024 * 1024,   // above this the build fails (check script), never a silent skip
    cleanupOutdatedCaches: true,
    navigateFallback: '/index.html',
    navigateFallbackDenylist: [/\/[^/?]+\.[^/]+$/],   // missing files stay 404, they never become HTML
    clientsClaim: false,
    skipWaiting: false,
    runtimeCaching: [],               // nothing outside the precache, nothing cross-origin
  },
})
```

- Colors are Cloud White (`#f8faff`) from the tokens. The manifest has no `description`: a manifest cannot be localized per user, and English-only text would reach Spanish users. `index.html` gets `theme-color` meta tags for light (`#f8faff`) and dark (`#101828`, Deep Ink); `ThemeProvider` updates the tag when the user forces a theme.
- `paperloopBrandIcons()` keeps emitting the icons into `dist/`. The generated worker precaches them from the output directory. The comment in `packages/brand` that says "No manifest yet" is updated.
- The worker is registered from `src/offline/OfflineProvider.tsx` with `registerSW` from `virtual:pwa-register`. `tsconfig.json` adds the `vite-plugin-pwa/client` types.
- The app assumes it is served from `/`. A subpath host needs Vite `base`, which the plugin follows; Phase 07 decides the host.
- `PAPERLOOP_BUILD_ID` (env, default `dev`) is injected as `__BUILD_ID__`, shown in Settings → Offline use, and changes the bundle, so two builds always produce two distinct workers. This is what lets the update test tell versions apart. CI in Phase 07 sets it to the commit SHA.
- Current build: 20 files, 1,416,861 bytes (1.35 MiB), largest file 629,912 bytes. Budgets: each file at most 1 MiB, total precache at most 2.5 MiB. Both are enforced by the check script.

## 5. Offline state and indicator

Pure module `src/offline/state.ts` (no DOM, tested in Node):

```ts
type Support = 'supported' | 'insecure' | 'unsupported';
type Readiness = 'preparing' | 'ready' | 'failed';
type UpdateState = 'none' | 'available' | 'applying';
interface OfflineState { support; readiness; update; connection: 'online' | 'offline'; staleTab: boolean; checkedAt: string | null; lastError: 'register' | 'install' | null }
```

Events: `registered`, `offlineReady`, `needRefresh`, `registerError`, `installFailed`, `applying`, `externalUpdate`, `connection(online|offline)`, `checked(at)`, `checkFailed`. The reducer is total and has a test per transition.

- **Readiness is not connection.** `ready` comes from the worker finishing its install (Workbox installs all precache entries or none, so `activated` means the whole set is stored). Connection comes from `navigator.onLine` and the `online` and `offline` events, and is treated as advisory only: it never gates a feature.
- **Support**: `insecure` when `window.isSecureContext` is false (for example plain HTTP on a LAN address, which also matters for testing on a phone), `unsupported` when `navigator.serviceWorker` is missing.
- **Where it shows**: a chip in the sidebar footer (desktop) and on the More page (phones); a one-line banner under the top bar on phones and above the content on desktop for the attention states; the full section in Settings. One `role="status"` live region announces changes, not the first render.

| State | English | Español |
| --- | --- | --- |
| ready | Ready to work offline | Listo para usar sin conexión |
| preparing | Preparing offline use… | Preparando el uso sin conexión… |
| failed | Offline files could not be saved. The app still works while you are online. | No se pudieron guardar los archivos sin conexión. La app sigue funcionando mientras tengas conexión. |
| insecure | Offline use needs a secure address (HTTPS or localhost) | El uso sin conexión requiere una dirección segura (HTTPS o localhost) |
| unsupported | Offline use is not available in this browser | El uso sin conexión no está disponible en este navegador |
| offline and ready | No connection. Your data is on this device. | Sin conexión. Tus datos están en este dispositivo. |
| offline and not ready | No connection. This page may not reopen until you are back online. | Sin conexión. Es posible que esta página no vuelva a abrirse hasta que recuperes la conexión. |
| update available | A new version is ready | Hay una versión nueva lista |
| update blocked | Finish what you are doing first | Termina primero lo que estás haciendo |
| updated elsewhere | PaperLoop was updated in another tab. Reload when you are done. | PaperLoop se actualizó en otra pestaña. Recarga cuando termines. |

Glossary additions (before any UI use): Offline use / Uso sin conexión, Update / Actualización, Reload / Recargar.

## 6. Update strategy

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as New worker
  participant T as Open tab (old version)
  participant U as User
  B->>N: finds a changed sw.js (load, tab visible after 1 h, "Check for updates")
  N->>N: installs and precaches in the background (old worker keeps serving)
  N-->>T: needRefresh
  T->>U: banner "A new version is ready" [Update now] [Later]
  U->>T: Update now
  alt guards active
    T->>U: button disabled, reason shown
  else no guards
    T->>N: skip waiting (user action only)
    N-->>T: controlling, this tab reloads
    Note over T: IndexedDB and localStorage untouched
  end
```

- **Never automatic.** `skipWaiting: false`, `clientsClaim: false`, no reload code outside the "Update now" handler. "Later" is safe: the waiting worker also takes over by itself when every tab of the site has been closed.
- **Guards** (`src/offline/guard.ts`, a pure registry with `add(reason) → release`): the shared `Dialog` registers `dialog` while mounted (covers item, adjustment, document creation, merge confirmation, and import dialogs); the scanner registers `scan-review` while a scan is on screen and unsubmitted; transcription registers `transcription` once any field has text. The banner lists the active reasons. Review decisions are persisted on every change, so the review page itself needs no guard; a test proves decisions survive an update.
- **Other tabs.** After this tab applies the update, other tabs keep running old JavaScript and may later ask for old chunk names, which are gone from the new precache. They listen for `controllerchange` and show the "updated elsewhere" notice with a Reload button (also gated by the guards). `vite:preloadError` and lazy-import failures show the same notice, not a blank page, through `RouteErrorPage`. Message matching for browsers that word the error differently is a heuristic; the stale-tab flag is the primary signal.
- **Data.** No code runs against IndexedDB during an update. This phase makes no schema change; a future one follows the Phase 04 rules (`guardUpgrade`, never delete a database).
- **Checks.** At load (registration does it), on `visibilitychange` to visible when the last check is older than one hour, and from the Settings button. A check while offline reports "could not check" and changes nothing.
- **Hosting requirement** (Phase 07, recorded in `deployment.md`): serve `sw.js`, `index.html`, and `manifest.webmanifest` without long-lived caching; hashed assets may be immutable.

## 7. Storage

- `navigator.storage.persist()` is requested once, after the first workspace is created or imported (a user action), because Firefox shows a permission prompt and Chrome decides by engagement. The outcome and a `paperloop.persistAsked` flag go in `localStorage`; Settings keeps the retry button and the explanation that the browser may refuse. Pure policy in `src/offline/persist.ts`.
- Install failures (quota, blocked storage, a file that cannot be fetched) end with the worker redundant and no active worker: state `failed`, copy above, a retry that calls `registration.update()`. Registration errors give the same state with a different `lastError`. The app is unaffected.
- Cache Storage and IndexedDB share the origin quota. The existing usage line in Settings stays; the offline files are about 1.4 MB.
- Documented, not testable here: browsers may evict site data that is not persistent (WebKit documents a seven-day limit for sites not added to the home screen). The user guide recommends exporting a backup and installing the app.

## 8. Build verification (`apps/web/scripts/check-precache.mjs`)

`build` becomes `vite build && node scripts/check-precache.mjs`, so `validate` and any future CI enforce it. Failing conditions: `sw.js` missing or its precache list unparsable; a file in `dist` (except `sw.js` and `workbox-*.js`) missing from the list, or a list entry missing from `dist`; a JavaScript or CSS file under `assets/` not precached (this covers every lazy chunk without depending on its name); fewer than the three fonts, the three icons, the manifest, or `index.html`; a manifest without the required fields or whose icons do not exist; a URL starting with `http://` or `https://` in `index.html`, the manifest, CSS, or `sw.js` (JavaScript chunks are excluded because libraries contain namespace and license strings; runtime requests are covered by the acceptance test); a file or total above its budget. It prints a table of entries and sizes.

## 9. Acceptance plan (production build, Playwright)

Served with `vite preview` on 4173 (a secure context on localhost). "Offline" means two things together: the preview server is **stopped** and the browser context is set offline. Stages are driven one call at a time from the repository (PowerShell builds and starts or stops the server; Playwright MCP runs the browser). Images are synthetic: a Node tool (`apps/web/acceptance/render-synthetic-photo.mjs`, `pdfjs-dist` plus its `@napi-rs/canvas`, both already dev dependencies) renders the PDF files the app downloaded, draws the pen marks, and applies the photo effects with fixed seeds. The browser uploads them from disk. They are labeled synthetic in the script, the log, and the report.

| Stage | Server | Content |
| --- | --- | --- |
| S1 | up, build `e2e-1` | Clean context. Open `/`. Wait for readiness. |
| S2 | stopped, context offline | Reload, deep link, create inventory, two documents, PDFs. |
| (driver) | | Render two synthetic photos from the downloaded PDFs. |
| S3 | stopped, context offline | Scan, review, conflict, resolution, rescans, export, import, close and reopen. |
| S4 | up again, build `e2e-2` | Update prompt, guards, stale tab, apply, data intact, offline again. |

The 14 checks of the brief, mapped:

1. **Clean install**: a fresh browser context; no storage for the origin; `/` loads; the worker registers and activates; `/manifest.webmanifest` and the three icons return 200 with the expected fields.
2. **Offline resources available**: `caches` holds the precache; its URL list equals the list parsed from `sw.js`, which the build check already equated with `dist`; the status reads "Ready to work offline" in English and Spanish; the persistence request outcome is recorded.
3. **Disconnect before the scanner or the PDF route is ever visited**: S1 never opens `/scanner` or downloads a PDF; S2 starts offline.
4. **Reload and reopen offline**: reload `/`, deep links (`/settings`, `/w/<id>/documents`), and a new page in the same context. A missing file path still returns 404, not HTML.
5. **Create inventory** (10 boxes) offline.
6. **Two documents from the same revision**, PDFs downloaded offline (lazy PDF chunk served from cache), English and Spanish.
7. **Scan synthetic images** of both (marks 7 and 6), both read with quality "good".
8. **Conflict**: 13 requested against 10 available, a shortage of 3, no revision written.
9. **Resolve** with 6 and 4 → one new revision with 0 boxes; provenance shows both scan records.
10. **Idempotent rescan**: both sheets again, duplicate message, no revision; a rescan reading a different value is refused.
11. **Persistence after close and reopen**: all pages closed and a new one opened in the same profile, data intact. Where the harness can restart the browser with a persistent profile, that is done too; the report states which level was reached.
12. **Export and import offline**: download the export file, import it as a copy, compare inventory and history.
13. **Data survives a worker update**: S4 as in the next paragraph.
14. **No external network**: every request in every stage is same-origin; zero `requestfailed` events in S2 and S3; zero console errors; the server was stopped during S2 and S3, so anything needing a server would have failed.

S4 detail: build `e2e-2`, restart preview, `registration.update()`. Assert: the new worker waits; the page did not reload (a marker set on `window` survives); the banner shows. Open a scan under review with an edited value: "Update now" is disabled and names the reason; a second tab is open; type review decisions; submit or discard: the button enables. Apply. Assert: this tab reloaded, Settings shows `e2e-2`, revisions, documents, scan evidence, and decisions are intact, the other tab shows the "updated elsewhere" notice, and opening the scanner in it shows the notice instead of a blank page. Stop the server again: reload works, and the cache holds only the new precache entries.

Also checked in S1–S4: EN and ES, light and dark, 320 and 1280 px, no horizontal overflow, targets of at least 44 px, live-region text, focus not moved by the banner. Screenshots go to `.playwright-mcp/p06/`.

Spike first (task T0, nothing committed): confirm that a browser context survives between Playwright MCP calls, that the preview server can be stopped and restarted from PowerShell, that `setOffline` plus a stopped server behave as expected for service workers, and how far "close and reopen" can go. The design above depends on these, and the report records the result.

## 10. Optional O1: document timeline (owner decision)

A `DocumentTimeline` component on `DocumentPage` with a pure, tested `deriveTimeline(checkout, submission, mergeRevision)` in `features/documents/timeline.ts`. Events: created, received (manual or scanned, scan quality), merged or rejected (link to the revision), cancelled. Dates use `Intl`. A short note says which actions are not recorded as events and that there is no operator identity. No core, storage, or export change. About one component, one function, one test file, and a dozen strings.

## 11. Hooks

Kiro hook facts used for the decision (from the `createHook` tool): triggers include `PostFileSave` with a path regex matcher; `command` actions only forward their output for a few triggers, and for `PostFileSave` a failing command is a silent failure; `agent` actions add a static prompt to the model context. A command hook that runs tests on save would therefore fail silently and prove nothing. Proposed instead, three `agent` hooks, each pointing at an existing, verifiable command:

| Hook | Trigger and matcher | Prompt (summary) |
| --- | --- | --- |
| `domain-tests` | `PostFileSave`, `packages[\\/]core[\\/]src[\\/].*\.ts$` | Run `corepack pnpm --filter @paperloop/core test` and report the exact result before continuing; domain code must stay free of DOM and translated text |
| `i18n-parity` | `PostFileSave`, `apps[\\/]web[\\/]src[\\/]i18n[\\/](en|es)\.ts$` | Run `node --test src/i18n/i18n.test.ts` in `apps/web`; fix missing keys, placeholders, and error codes in both languages |
| `offline-build-check` | `PostFileSave`, `apps[\\/]web[\\/](vite\.config\.ts|scripts[\\/].*|src[\\/]offline[\\/].*)$` | Run `corepack pnpm build:web` (it includes the precache check) and report the check table; do not mark an offline task done without it |

Each one is verified by saving a matching file and observing the injected instruction in the session. A hook that does not fire is removed, and the result is recorded in `docs/kiro-usage.md` either way. Hooks are conveniences; the gates are the existing tests, the i18n parity test, and the build check inside `validate`. Not proposed: hooks on every save, on commit, or on push.

## 12. Risks

| # | Risk | Mitigation and verification |
| --- | --- | --- |
| 1 | A large file is skipped by Workbox and leaves an offline hole | Limit set deliberately; the build check fails on any file missing from the precache |
| 2 | A stale tab asks for chunks that no longer exist | Notice on `controllerchange` and on chunk failure; two-tab test in S4 |
| 3 | An update applied while the user is typing | No automatic reload; guards; tests with a scan under review, a dialog, and decisions |
| 4 | Quota or blocked storage stops the install | `failed` state with retry; the app works online; unit test of the transition |
| 5 | Browsers evict unpersisted data (documented for Safari) | Persistence request, backup and install advice, honest wording; not testable here |
| 6 | Service workers need a secure context, so a phone on a LAN HTTP address gets none | State `insecure`; physical offline testing needs HTTPS (Phase 07) or localhost forwarding; owner-run, stated |
| 7 | Dependency footprint and supply chain | Exact versions, zero install scripts (probe), two build-time transitive prereleases documented, `rollup` pinned by override without touching `minimumReleaseAge`, notices in the same commit |
| 8 | Generated worker changes with a Workbox upgrade | Explicit options; the build check parses the generated list |
| 9 | The navigation fallback hides real 404s | Denylist for paths with an extension; test that a missing file path is not HTML |
| 10 | A host caches `sw.js` or `index.html` for long | Header requirement in `deployment.md`; Phase 07 verifies it |
| 11 | Harness limits (offline emulation, context lifetime, SW network visibility) | Stopped server plus offline context; spike T0; the report states the level reached |
| 12 | A `navigator.onLine` false positive or negative | Advisory only; never gates anything |
| 13 | A permission prompt surprises the user | Asked once, after a user action, with explanation |
| 14 | A future schema change meets an old tab | Out of scope; Dexie rules from Phase 04 apply |
| 15 | Claims drift ahead of evidence | Docs say "implemented" only after acceptance passes; physical limits stated; the landing site is untouched |

## 13. Files affected

New: `apps/web/src/offline/{state,guard,persist}.ts` and tests, `OfflineProvider.tsx`, `OfflineStatus.tsx`, `UpdateBanner.tsx`, `useUpdateGuard.ts`; `apps/web/scripts/check-precache.mjs`; `apps/web/acceptance/{offline-stage1,offline-stage2,offline-stage3,offline-stage4}.js` and `render-synthetic-photo.mjs`; `.kiro/hooks/{domain-tests,i18n-parity,offline-build-check}.json`; with O1: `features/documents/{DocumentTimeline.tsx,timeline.ts,timeline.test.ts}`.

Modified: `apps/web/{vite.config.ts,index.html,package.json,tsconfig.json,tsconfig.test.json}`, `src/App.tsx`, `src/app/{Shell.tsx,theme.tsx,NotFoundPage.tsx}`, `src/ui/Dialog.tsx`, `src/features/{scanner/ScannerPage.tsx,documents/TranscribePage.tsx,settings/SettingsPage.tsx,more/MorePage.tsx}`, `src/i18n/{en,es,i18n.test}.ts`, `src/index.css`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` (rollup override only, with approval), `THIRD_PARTY_NOTICES.md`, `packages/brand/src/vite-plugin.mjs` (comment), `.kiro/steering/localization.md` (glossary), `docs/{architecture,deployment,i18n,kiro-usage}.md`, `docs/{en,es}/README.md`, `README.md`, `README.es.md`.

Not touched: `packages/core`, `packages/documents`, `packages/vision`, `apps/landing`, the storage schema, the merge engine.

## 14. Dependencies

| Package | Version | License | Where | Ships to the browser |
| --- | --- | --- | --- | --- |
| `vite-plugin-pwa` | 2.0.0 | MIT | `apps/web` dev | No |
| `workbox-build` | 7.4.1 | MIT | `apps/web` dev (peer of the plugin) | No (its runtime pieces are compiled into `sw.js`) |
| `workbox-window` | 7.4.1 | MIT | `apps/web` (peer of the plugin) | Yes, a few KB, through `virtual:pwa-register` |

Everything else is transitive. `pnpm audit --prod` is re-run; only `workbox-window` enters the production graph.

## 15. Implementation order

T0 spike → T1 dependencies and policy checks → T2 config, manifest, build id → T3 pure state, guards, persistence policy with tests → T4 provider, status UI, Settings section, strings, glossary → T5 guard integration and chunk-failure recovery → T6 check script wired into `build` → T7 acceptance tooling and stages → T8 optional timeline → T9 hooks → T10 docs and notices → T11 final validation and the proposed commits. See `tasks.md`.

## 16. Decisions needed from the owner

| # | Decision | Recommendation |
| --- | --- | --- |
| D1 | Approve `vite-plugin-pwa` 2.0.0, `workbox-build` 7.4.1, `workbox-window` 7.4.1, the build-time dependency tree, and the transitive prereleases | Approve; fallback is option C |
| D2 | Approve the `overrides` pin for `rollup` in `pnpm-workspace.yaml` (instead of any `minimumReleaseAgeExclude`) | Approve |
| D3 | Include optional audit timeline O1 | Include: small, no schema change, closes the one visible audit gap |
| D4 | Ask for persistent storage once, after the first workspace is created or imported | Approve |
| D5 | Show a build identifier in Settings (`PAPERLOOP_BUILD_ID`, default `dev`) | Approve: needed to prove updates and useful in bug reports |
| D6 | Keep the three agent hooks only if each is shown to fire | Approve with the keep-if-verified rule |
| D7 | The phone-offline check needs HTTPS or localhost forwarding; leave it to the owner after Phase 07 or earlier with a tunnel of the owner's choice | Approve |

## 17. Implementation record (what was built, and how it was verified)

Sections 3–11 are the design as approved. This section records where the implementation differs and why, and the real verification results. Where they disagree, this section describes the code.

### 17.1 Deviations from the design

| Design | Implemented | Why |
| --- | --- | --- |
| `generateSW` (§3, §4) | `injectManifest` with our own `src/sw.ts` (same plugin, Workbox 7.4.1 `workbox-core`, `workbox-precaching`, `workbox-routing`; `rollupFormat: 'iife'`) | The owner required readiness to be verified at runtime (the precache is complete), not inferred from install events. `generateSW` cannot give the page the worker's own manifest. The worker answers `GET_PRECACHE_STATUS` and `REPAIR_PRECACHE` over a `MessageChannel`. Option C (own worker, own manifest plugin) stayed the fallback and was not needed |
| The plugin's prompt-mode helper handles the reload (§6) | `registerSW({ onNeedReload })`; the reload happens only in the tab where the user chose "Update now" | Reading `vite-plugin-pwa` 2.0.0 `dist/client/build/register.js` showed that, in prompt mode, every tab that saw the waiting worker reloads when it takes control. That would destroy unfinished work in other tabs. Other tabs now show the "updated in another tab" notice instead |
| Claim open clients on activation | Only on the first install (no active worker at `install` time) | So the first page is controlled without a reload, while an update never takes over open pages by itself |
| Multi-tab safety by a notice only | `BroadcastChannel('paperloop-offline-v1')`: the tab applying the update asks the others (250 ms) and counts only fresh replies. "Update now" is refused while any tab has unfinished work. Without `BroadcastChannel` the user must confirm ("Confirm and update") | Owner condition. Safety does not depend on the channel: no tab reloads another tab |
| Support states: supported, insecure, unsupported | Also `development` (the dev server registers no worker) | So the dev server does not claim "offline files not saved" |
| Check result `failed` for any failed check | Adds `installFailed`: "A newer version was found but could not be saved. This version keeps working." | Found in S5b: a failed install of a new version was reported as "Could not check for updates", which was not accurate |
| Lazy-load failures unhandled | Error code `app.chunkFailed` in `print.ts`, `scanner/process.ts`, and `RouteErrorPage` | An old tab whose lazy chunk was removed by an update says "reload this page" instead of failing silently or showing a blank page (verified in S4) |
| `rollup` pin "older than 24 hours" | `overrides: { 'workbox-build>rollup': 4.68.8 }` | 4.68.9 binaries were younger than `minimumReleaseAge`; 4.68.8 was older than seven days |
| Timeline (O1) | Reduced scope (D3): read-only, from existing records only, cancellation date from `updatedAt`, no schema change | Owner decision |

### 17.2 Verification results (production build, headless Chromium through Playwright MCP)

Offline means the preview server was stopped (a direct request could not connect) **and** the browser context was set offline. All scan images are **synthetic**: rendered in Node from the PDFs the app generated offline, with pen marks and photo effects drawn in. They are not photographs of printed paper.

| Stage | Result | What it covers |
| --- | --- | --- |
| S0 interrupted first install | 9/9 | A blocked lazy chunk during the first install gives "Offline files not saved" with Retry, no controller, app still usable online; Retry reaches ready |
| S1 first install, clean profile | 19/19 | Ready in about 1–1.6 s; page controlled; Cache Storage equals the worker's list (22 = 22, including the PDF, image processing, and scanner chunks the page never loaded); manifest and icons; Settings facts; persistence asked once after the first workspace (real outcome in headless Chromium: denied); Spanish chip; 320 px; same-origin requests only |
| S2 offline: navigation, create, PDFs | 22/22 | Reload offline; direct navigation to settings, documents, history, the scanner (first visit), and an unknown route; a missing file is a network error, not HTML; reopen in a new tab; inventory created offline (10 boxes); two documents from one revision, EN and ES PDFs generated offline (the PDF engine served from the cache) |
| S3 offline: scan to merge | 29/29 | QR and marks read offline (A = 7, B = 6, Spanish UI at 360 px for B); scanning creates no revision; 13 requested, 10 available, 3 short; allocation 6 + 4; one new revision; provenance "Scanned" twice with original requests kept; rescans are duplicates or refused; a curled page left the field unclear for a person (never another number); export and import as a copy offline with provenance kept; close every tab and reopen: merged, 0 boxes, still ready and offline; no failed request |
| S4 update with two tabs | 25/25 | The new version is offered and waits; no tab reloads by itself; "Update now" is blocked by another tab's scan under review, by an open window, and by typed transcription text; the typed review value survives; applying reloads only the tab that asked; the other tab keeps its search text and shows the notice; an old-tab PDF download whose chunk was removed shows `app.chunkFailed`; every IndexedDB store unchanged (6 stores hashed before and after); cache equals the new list; the old main bundle removed |
| S5a offline after the update | 6/6 | The new build opens offline, with history and the scanner |
| S5b faults | 15/15 (two passes) | A failed update (new main bundle blocked) keeps the app ready and usable and says the new version could not be saved; without `BroadcastChannel` the update needs "Confirm and update" and then applies; a removed cache entry is detected as incomplete and repaired online; persistence "error" and "unsupported" shown honestly (stubbed browser APIs); Spanish dark Settings at 320 and 1280 px without horizontal overflow |
| S6 timeline | 8/8 | Merged document: created, received (scanned, source, image quality), merged with a revision link; open document: created only; cancelled document: the cancellation time equals the stored `updatedAt`; Spanish at 320 px |

S4 ran from build e2e-3 to e2e-4 (an earlier run from e2e-1 to e2e-2 passed the first 10 checks before a test locator error). Each update stage needs a fresh build, because closing every tab lets the browser activate a waiting version on the next visit.

### 17.3 Limits of this verification

- One browser engine (Chromium, headless). Safari and Firefox were not run.
- No real phone, camera, printer, or HTTPS host. On a phone, offline use needs HTTPS or `localhost` forwarding (`adb reverse tcp:4173 tcp:4173` on Android).
- "Close and reopen" means closing every page of one browser context and opening new pages in it. A full browser restart with the same profile was not part of the offline stages.
- Persistence "granted" was not observed; headless Chromium answered "denied". "error" and "unsupported" were produced with stubbed APIs.

### 17.4 Source release and remaining acceptance

The owner authorized the first five commits and their non-force push on 2026-11-28, declined further `glob` / `minimatch` overrides, and made a sixth Hooks commit conditional on real verification in a new Kiro session. See [the release record](../../../docs/phase06-release.md) for isolated commit validation, exact security advisory IDs, publication evidence and the pending Testing & Deployment inventory. The 133 browser acceptance checks above are historical reported results, not a new browser run in the publication session. That session reran 163 automated tests and the 13-case precache suite (one real-build control, twelve injected failures). Hooks remain untracked; Linux CI, public deployment and physical acceptance remain pending.
