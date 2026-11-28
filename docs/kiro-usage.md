# How Kiro is used to build PaperLoop

This log records real contributions by Kiro (Kiro IDE agent), as they happen. Entries are not reconstructed or embellished.

## Phase 00: project foundation

### Steering

Kiro created always-included steering files under `.kiro/steering/`. They give every later session the same product, technical, and process context:

| File | Purpose |
| --- | --- |
| `product.md` | Vision, reference scenario, MVP boundaries, product rules |
| `tech.md` | Stack, strict TypeScript, supply-chain and privacy rules |
| `structure.md` | Monorepo layout, dependency rules, phase roadmap |
| `brand.md` | Electric Ink palette, typography, per-surface personality |
| `testing.md` | Test layers and future domain invariants (no silent loss, conservation, provenance, language independence) |
| `hackathon.md` | Kiroween compliance checklist |
| `git-workflow.md` | Bilingual Conventional Commits and approval rules (added when the owner introduced bilingual standards) |
| `localization.md` | English/Spanish rules and the EN/ES glossary (added at the same time) |

### Requirements-first spec

`.kiro/specs/project-foundation/` was written in order, and the owner reviewed each document before the next one was started:

1. `requirements.md`: EARS-style acceptance criteria. Revision 2 added the owner decisions (MIT, Corepack, per-command `safe.directory`, TypeScript 6). Revision 3 added the bilingual Git workflow and i18n foundations.
2. `design.md`: architecture, a registry-verified compatibility matrix, validation commands, risks, and the commit plan.
3. `tasks.md`: 13 ordered tasks traced to requirements. A task was checked only after its verification ran.

### Findings Kiro surfaced during the work

- **TypeScript 7 incompatibility.** Kiro read peer ranges from the npm registry and found that `@astrojs/check@0.9.12` accepts only `typescript ^5 || ^6`. The workspace pins 6.0.3 ([ADR-0001](decisions/0001-typescript-6.md)).
- **pnpm through Corepack is not on `PATH` inside scripts.** A probe in a temporary directory showed that a nested `pnpm` call fails while `npm_execpath` points at the real binary. This led to `scripts/pnpm.mjs`, verified with arguments containing spaces, exit-code propagation, and error cases ([ADR-0002](decisions/0002-pnpm-via-corepack.md)).
- **Supply-chain defaults.** Kiro read the pnpm 12 documentation and kept `strictDepBuilds` and `minimumReleaseAge` enabled. It checked Vite 8.4.0's publish time (about 34 hours before installation) against the 24-hour release-age window. It confirmed that the key native dependencies declare no install scripts.
- **Astro CLI telemetry.** Kiro found `@astrojs/telemetry` in Astro's dependencies and disabled it through the root scripts.
- **Transitive prerelease.** `get-tsconfig@5.0.0-beta.6` is pinned by Astro. Kiro documented it in `THIRD_PARTY_NOTICES.md`.
- **`.github/README.md` would replace the root README on GitHub.** The purpose file is named `.github/ABOUT.md` instead.
- **Private path in a spec.** A scan of `.kiro/` for private paths found a machine-specific path in `design.md`, and Kiro replaced it with a portable expression.

### Verification run by Kiro

Frozen-lockfile install, `pnpm audit --prod`, type checks, independent builds, `validate` with deliberately injected failures (reverted afterwards), HTTP checks of both dev servers, and Git ignore, secret, and private-path scans. The results are in the Phase 00 completion report.

## Phase 01: brand identity and design system

### Spec

`.kiro/specs/brand-design-system/` (requirements, design, tasks) is kept short to fit the hackathon timeline. The owner authorized implementation directly, with one creative gate: the owner chooses the logo concept before production assets are made.

### Findings Kiro surfaced during the work

- **Dark-mode primary contrast.** The automated contrast test failed on its first run: Electric Blue on the dark surface measured 2.69:1, below the 3:1 non-text minimum. Kiro changed the dark primary to a lighter blue with Deep Ink text, and the test then passed 104 of 104 checks.
- **Sun Yellow and Tangerine as text.** Measured 1.32:1 and 2.72:1 on Cloud White. The tokens and guidelines restrict both to surfaces with Deep Ink text.
- **Font sources.** Kiro verified that the Fontsource files are OFL-1.1 Google Fonts builds and cross-checked the copyright notices against `github.com/google/fonts`. It stored the official OFL texts next to the files. The Latin subset (U+0000–00FF) covers every Spanish character, so the larger `latin-ext` files were not needed.
- **Logo legibility check without a browser tool.** No MCP or Playwright was available, so Kiro rasterized the SVG concepts with `sharp` (already in the tree through Astro) at 16–96px and inspected the images. The first version of concept C lost its merge detail in monochrome, so Kiro redesigned it before presenting it.
- **Dev-only board.** An Astro integration injects `/brand-preview` only in `astro dev`. Kiro verified that `dist/brand-preview` is not produced.

### Browser review with Playwright MCP

After the owner approved it, Kiro used the Playwright MCP server (configured at user level, not a project dependency) to inspect the real `/brand-preview` page in Chromium at 1440×900, 768×1024, and 390×844, in light and dark themes. In-page measurements confirmed:

- no horizontal overflow;
- all three fonts loaded, with the Spanish glyphs present;
- no external requests;
- every concept's artwork inside the 80% maskable safe zone;
- 104 of 104 contrast checks passing on the page.

The screenshots revealed two defects that the earlier `sharp` rasters could not show, and Kiro fixed both:

- Headings rendered at weight 400 because `base.css` set no heading weight.
- On mobile, the rationale list squeezed into a narrow column.

The only console error was a missing `favicon.ico`, which is expected until production assets exist.

### Logo finalization

The owner chose Concept A, Paper Branch. Kiro then:

- Refined the symbol after looking at its own renders. The revision line now runs past both commits, the branch runs parallel before merging, and the middle commit was dropped because it merged with the line in monochrome.
- Added a small-size symbol for 16–24 px.
- Wrote `scripts/build-assets.mjs` to generate the full logo family, the icons, and the EN/ES social images from two editable sources and `identity.ts`.

Problems found and fixed along the way:

- The first wordmark render failed: opentype.js 2.0 shaping threw on the GSUB tables, and `toPathData()` emitted `NaN`. Kiro replaced both with a direct cmap lookup, kerning, and a local path serializer. A guard now fails the build on non-finite coordinates.
- Playwright in a real browser confirmed the earlier `favicon.ico` 404 is resolved: HTTP 200 in both apps, with 0 console errors.

## Phase 02: marketing website

### Spec

`.kiro/specs/marketing-website/` is a Quick Spec (requirements, design, tasks). The owner authorized implementation right after the spec was written.

### Browser review with Playwright MCP

Kiro reviewed the EN and ES pages at 1440, 1280, 768, 390, and 360 px, in light and dark themes and with reduced motion. It drove every demo state with real clicks and keyboard input. The review found and fixed these defects:

- At 360 px, the Spanish footer overflowed by 108 px. A grid column without `minmax(0, 1fr)` was part of the cause. The other part was a scoped `.status` class that collided with the global status-pill class (`white-space: nowrap`).
- The demo's paper document legends and the manual-allocation legend sat on the fieldset border.
- In dark mode, the "Print" and "Scan" step tiles became dark and hid their ink outlines.
- The hero's hand-drawn "7" read as a "2".
- The illustration and the revision graph were oversized on tablet.

Measured (local production preview, no throttling): 8 requests, 140.6 KB transferred, LCP 208 ms, CLS 0.0003, no external requests, and 0 console errors. No Lighthouse run was made.

## Phase 03: core inventory workspace

### Spec

`.kiro/specs/core-inventory-workspace/` is a Quick Spec (requirements, design, tasks). The design compared three revision models: snapshots only (not verifiable), events only (revisions not directly inspectable or printable), and both per revision. PaperLoop stores both, and an import replays the events against the snapshots.

Kiro checked every new dependency on npm before installing it. `lucide-react` 1.82.0 was less than 24 hours old, which the pnpm `minimumReleaseAge` policy blocks, so 1.81.0 is used.

### Findings Kiro surfaced during the work

- **Property-based test counterexample (fast-check, seed `20261128`).** Property P2 failed with path `21:3:2:2:2:2:3:3:2:2:2`. The shrunk case was an item created with exactly `MAX_QUANTITY` (10^12) followed by adding 1. The domain correctly answered `quantity.tooLarge`; the test's expectation was wrong and now expects that code.
- **Ambiguous thousands separators.** A unit test written for the quantity input showed that `"1,000"` and `"1.000"` were parsed as 1 and accepted. `parseQuantityInput` now rejects any separator that would produce a whole number, so ambiguous input is never guessed.
- **Misleading message.** Text such as `abc` or `1e3` produced "Enter a finite number". The form layer now reports it as "not a number" with an example.
- **Deletion that could orphan future records.** The first version of permanent deletion removed only the two Phase 03 tables. It now clears every table indexed by `workspaceId` in the same transaction. Tests cover a simulated future `documents` table, an injected failure (nothing is removed), and a schema guard.
- **Import collision on revision IDs.** A crafted file could reuse revision IDs under a new workspace ID, which would have surfaced as a confusing "changed in another tab" error. The repository now checks revision IDs explicitly and answers `workspace.exists`.

### Browser review with Playwright MCP

Kiro ran the reference workflow in a fresh browser context against the dev server: create a workspace, add 10 boxes, remove 7, check that 3 remain, try to remove 6 (rejected with "3 available, 6 requested", nothing changed), check the history (4 revisions), inspect revision #2 read-only, reload, switch to Spanish (same data), export, and import the same file (offered as a copy, never replaced). It also tested a broken file and a tampered file (both refused), two tabs (a stale write is rejected and the other tab refreshes live), workspace isolation, archive, read-only mode, and permanent deletion.

A layout sweep covered 7 pages at 1440, 1280, 768, 390, and 360 px, in English and Spanish, light and dark (140 page checks): no horizontal overflow, no console errors, no failed requests, no external requests. The review found and fixed these defects:

- Dialogs opened with focus on the close button, because React's `autoFocus` runs before `showModal()`. The dialog now focuses the marked field after opening.
- On first load, focus jumped to the page title. React StrictMode runs effects twice, which defeated the "skip the first render" check. Focus now moves only when the path changes.
- After creating a workspace, focus was lost because the new page was still loading. The page header now takes the pending focus when it mounts.
- On the workspaces page, the storage notice said "this workspace". It now describes all workspaces.

Measured: the production JavaScript bundle is 522.2 KB minified, 161.6 KB gzip, mostly React DOM, React Router, and Dexie. Vite warns above 500 KB; reducing it is a Phase 07 task in [deployment.md](deployment.md). No Lighthouse run was made.

## Phase 04: physical branches and merge engine

### Spec and consistency review

`.kiro/specs/physical-branch-merge-engine/` is a Quick Spec. Before implementing, Kiro reviewed the requirements and design for contradictions in replay, idempotency, migration, stock arithmetic, and transaction boundaries, and recorded the decisions in `design.md`. The main ones: a merge revision stores both the original changes with their outcomes and the aggregated effects, and replay checks that they agree; idempotency compares normalized payloads, so the same paper transcribed in another order is the same submission; withdrawals are checked against current stock only, never against additions in the same batch; and confirmation recomputes the plan inside the write transaction.

### Findings Kiro surfaced during the work

- **Property-based test counterexample (fast-check P11, seed `20261204`, path `5:1:0:0:0:0:0:2:1:...`).** The shrunk case was one item whose document had a withdrawal, an addition, a new name, and a new minimum: 4 valid changes. Validation allowed at most 3 changes per item and refused the submission. The limit was a domain bug and is now 4 (`MAX_CHANGES_PER_ITEM`).
- **Upgrade failures were indistinguishable.** A failing Dexie upgrade rejects with whatever the upgrade threw, so the app would have shown a generic error. Upgrades are now wrapped so a failure is reported as `storage.upgradeFailed`, and a test checks that the database stays at version 1 with its data.
- **The landing navigation overflowed by 4 px** at 390 px with classic scrollbars (375 px of layout), and the menu button sat in the container padding at every phone width. The logo can now shrink inside its own box; no global `overflow-x` rule hides anything.

### Browser review with Playwright MCP

Kiro ran the 10-box reference scenario through the real UI against the dev server (22 checks): two documents from revision #1, manual transcriptions of 7 and 6, a detected shortage of 3 with the inventory unchanged, the invalid allocation 7 + 6 refused, 6 + 4 confirmed into one new revision with 0 boxes left, provenance with the original requests, allocations, and both branches, duplicate and conflicting resubmissions, reload, Spanish, export version 2, and import as a copy. A second run covered a compatible batch, a digital change made in another tab during review (the plan updates live and an unacknowledged confirmation fails as stale), a partial allocation that leaves stock, and two tabs confirming at once (one revision). A layout sweep covered 7 pages at 5 widths in both languages and themes (140 page checks) with no horizontal overflow, console errors, or external requests. Fixes found in review: the sticky confirmation bar covered the last item, branch labels overlapped short arcs (they are now letters keyed to a list), and small buttons were 36 px on narrow screens (now 44 px).

### Finalization and an interrupted session

Before committing, the owner asked for four corrections: the Spanish "Documentos" tab was truncated in the bottom navigation, the tab that lost a concurrent confirmation saw its dialog vanish with no explanation, the idempotency check had to be proven independent of the fingerprint, and failed operations had to be proven not to touch any table. Kiro added a short "Docs" label, a cross-tab notice announced in the existing live region, property P17 (fingerprints forged to match or corrupted; only canonical content decides), and snapshot tests of all six tables around 32 failing, stale, duplicate, or invalid operations, plus property P18.

Kiro's command sandbox then failed on every command (`grant_rw … failed (0x80070002)`): it still referenced temporary files Kiro had deleted at the end of a previous phase. Recreating them only revealed more missing names, and reloading the IDE did not help. The owner ran the validation commands in their own PowerShell, and Kiro finished the corrections with its file tools only. Temporary files now go to the ignored `.playwright-mcp/tmp/` folder and are not deleted mid-session.

## Phase 05: printing, QR identification, and scanning

### Spec and choices

`.kiro/specs/document-engine-and-vision/` is a Quick Spec written after Kiro compared candidate libraries on the npm registry (versions, licenses, dependencies). It chose `pdf-lib`, `qrcode-generator` (no dependencies, instead of `qrcode`, which pulls in a CLI parser and a PNG encoder), and `jsqr`, and no OpenCV: the page is designed for the recognizer (four solid corner squares, a QR code, open circles), so a homography and point sampling are enough. Recognition is constrained to filled circles; there is no handwriting recognition.

### Findings Kiro surfaced during the work

- **Property P19 counterexample 1 (seed `20261205`).** A page with a slight keystone and one mark read `0` instead of `2`. The first fiducial search took the nearest dark blob to each predicted corner one at a time; on the far corners it picked the photo background, so the page geometry was off by several millimeters. The search now keeps a few candidates per corner and checks every combination against the QR corners.
- **P19 counterexample 2 (same seed, with uneven light).** The QR check alone still accepted a wrong corner. The recognizer now also verifies a geometry by how many printed circle outlines it lands on, and rejects candidates that do not sit on lighter paper. P19 then passed: 14 synthetic pages decoded, 105 of 106 fields read exactly, 1 reported unclear, none read as a different number.
- **A blur metric that measured noise.** Sensor noise made sharp synthetic pages look blurred, so the edge profile is now averaged along a 5 mm strip.
- **The browser harness itself was wrong at first.** The first walkthrough drew the simulated photo in horizontal strips, which left the page sheared. The scanner graded it poor and left both fields unclear rather than guessing; the harness was then rewritten to apply a true perspective warp.

### Browser walkthrough with Playwright MCP

The images were rendered with pdf.js from the PDFs the app actually downloaded, with pen marks drawn in and simulated photo effects (perspective, rotation, blur, noise, side shadow). They are synthetic, not photographs of printed paper. Kiro ran the 10-box scenario through the UI (27 checks): two PDFs from the same revision (English and Spanish), marks 7 and 6, QR codes decoded, both values read with quality "good" (one by upload in English, one through the camera input on a 360 px screen in Spanish), a shortage of 3 with no revision written, allocations 6 + 4 into one revision with 0 boxes left, provenance with the original requests and both scan records, rescans of both pages refused as duplicates with no write, a rescan reading 8 refused as different content, an image with no QR code refused, and a curled page graded poor with its value left for a person.

## Phase 06: offline-first PWA (specification)

### What Kiro found before writing the spec

- **Most of the planned Phase 06 audit and conflict work already exists.** Reading the roadmap against the code showed that conflict detection and resolution (Phase 04), audit history and provenance (Phases 03–04), and scan provenance (Phase 05) are done and tested. The spec lists them instead of rebuilding them. The remaining audit gaps are small: a cancellation time that is stored but never shown, and discarded review batches that are never listed.
- **Dependency probe without touching the repository.** In a temporary folder, `pnpm install --lockfile-only` for `vite-plugin-pwa` 2.0.0 and Workbox 7.4.1 resolved with no package that runs an install script, about 330 new lockfile entries (almost all build-time), and two transitive prereleases (`@trickfilm400/rollup-plugin-off-main-thread@3.0.0-pre1`, `gensync@1.0.0-beta.2`).
- **pnpm rewrites its own supply-chain policy.** The same probe made pnpm write a `minimumReleaseAgeExclude` list into `pnpm-workspace.yaml` for nine `rollup@4.68.9` platform packages that were less than 24 hours old. The spec forbids accepting that and uses an `overrides` pin instead, pending the owner's approval.
- **`vite-plugin-pwa` 2.0.0 requires Node 20.19 or newer.** Kiro read the package README (the spec first assumed a smaller change) and recorded it.
- **Silent command hooks.** From the `createHook` tool description: a command action on `PostFileSave` that fails is a silent failure, so a test-on-save command hook would prove nothing. The spec proposes agent-prompt hooks and a rule to keep each one only if it is seen firing.
- **Phase 05 task list corrected.** The Phase 05 `tasks.md` still said the commits were waiting for approval after they were published. It now records the five commit hashes and lists the physical printer and smartphone acceptance as pending, with no item ticked.

## Phase 06: implementation

### Findings Kiro surfaced during the work

- **The PWA plugin would reload every tab.** Reading `vite-plugin-pwa` 2.0.0's built `register.js` showed that, in prompt mode, every tab that saw the waiting worker reloads once it takes control, which would destroy a scan under review in another tab. Kiro passed `onNeedReload` so only the tab where the user chose "Update now" reloads, and proved it in the two-tab update stage (S4).
- **Switch from `generateSW` to `injectManifest`.** The owner asked for readiness to be verified at runtime. `generateSW` cannot expose the worker's own file list, so Kiro wrote `src/sw.ts` with the same plugin and Workbox modules, and the page asks the worker how many listed files are missing.
- **Rollup pin.** The real install hit the same release-age block as the spec probe. Kiro pinned `workbox-build>rollup` to 4.68.8 and checked that pnpm wrote no `minimumReleaseAgeExclude` entry.
- **An inaccurate message.** The failed-update stage (S5b) showed Settings saying "Could not check for updates" when the new version had been found but could not be saved. Kiro added a separate `installFailed` result with its own EN and ES text.
- **Test-harness mistakes, found and fixed.** Several first failures were in the test scripts, not in the app. A `requestfailed` check counted the browser's own `net::ERR_ABORTED` cancellations on navigation. A language lookup read text without spaces between spans. A locator expected a `textarea` where the app has an input. Each one was confirmed from screenshots before the script changed.

### Browser acceptance with Playwright MCP

Eight stage scripts in `apps/web/acceptance/` were reported passing against the production build in headless Chromium, with the preview server stopped for the offline stages: 9 + 19 + 22 + 29 + 25 + 6 + 15 + 8 = **133 checks**. Details are in `.kiro/specs/offline-pwa-and-audit/design.md` §17. The publication session did not rerun these browser stages; it reran **163 automated tests** and the **13-case precache suite** (one positive control and twelve injected failures). Scan images were synthetic. Tabs were closed and reopened in the same context, but the full browser was not restarted with its profile preserved. Chromium denied persistent storage. No physical printer, Android, iPhone, or Safari acceptance was performed. See [the release record](phase06-release.md).

### Agent hooks (created, not yet verified)

Kiro created three agent hooks with the `createHook` tool: `domain-tests` (saving `packages/core/src/*.ts` asks for the core tests), `i18n-parity` (saving `en.ts` or `es.ts` asks for the key-parity test), and `offline-build-check` (saving the web build config, `src/sw.ts`, `src/offline/*`, or `scripts/*` asks for one `build:web` per batch of edits). The tool reported that hooks become active at the next session start, so none was seen firing in the session that created them. They complement `corepack pnpm validate` and do not replace it. Whether each one fires and helps will be recorded here after it is observed.

Publication-session status (2026-11-28): Kiro 1.5.11 is installed. `kiro agent --help` fails with `ENOENT` for the missing `kiro-tunnel.exe`; `kiro chat --help` exposes a GUI launcher, not an event-observation API. This Codex environment therefore has no controllable fresh Kiro session in which to observe the Hooks. All three files remain local/untracked and are excluded from all five authorized commits. No manually invoked test command is claimed as Hook evidence.

| Hook | Expected event | Example matching file to save in a fresh Kiro session | Expected action | Observed result / evidence still required |
| --- | --- | --- | --- | --- |
| `domain-tests` | `PostFileSave` | `packages/core/src/inventory.ts` | `corepack pnpm --filter @paperloop/core test` | Not observed; record automatic agent invocation and actual test exit/result |
| `i18n-parity` | `PostFileSave` | `apps/web/src/i18n/en.ts`, then `es.ts` | `node --test src/i18n/i18n.test.ts` from `apps/web` | Not observed; record invocation and parity-test result |
| `offline-build-check` | `PostFileSave` | `apps/web/vite.config.ts` or `apps/web/src/sw.ts` (also matches `src/offline/*` and `scripts/*`) | `corepack pnpm build:web` once per edit batch | Not observed; record invocation, successful build, precache total and fault-test result |

Only Hooks that actually fire and produce a recorded result may enter the conditional sixth commit. This pending work does not block the Phase 06 source publication.

### Not used yet

Kiro Powers, and MCP servers other than Playwright.
