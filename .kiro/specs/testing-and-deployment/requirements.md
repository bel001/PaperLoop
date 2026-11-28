# Requirements: Testing, Deployment and Release Readiness (Phase 07, Quick Spec)

Status: **D1–D8 and T0–T19 approved for implementation, with the owner's conditions dated 2026-11-28.** Baseline: Phase 06 source release `2775ced9afed618abbd53b6842939021b1c48737`. The owner subsequently authorized the six M0 source commits and non-force push; Cloudflare uploads, rollback exercises and spending still require independent authorization. Source and technical Specs use English; product copy and user documentation use equivalent EN/ES. Results must be recorded only after execution.

## Scope and release gates

Prepare a stable, inspectable public application for Kiroween. Reuse inventory, revisions, PDF/QR, vision, merge, provenance, persistence and offline engines from Phases 03–06. No backend, authentication, remote data storage, commercial landing changes, or Phase 08/09 work.

**P0** blocks release unless the owner explicitly changes scope. **P1** is required readiness work; any unresolved issue needs an explicit severity assessment and owner disposition before final launch. **P2** may remain documented after Kiroween if it does not hide a P0/P1 defect.

Three approved milestones: **M0**, an early technical HTTPS candidate, requires reviewed tools, licenses, security evaluation, Linux CI, Chromium acceptance of the existing product, complete precache, real browser restart, host checks, identified artifacts and a physical-test protocol. Neither the demo nor landing blocks M0. Use the final app origin where viable. **M1**, the Kiroween candidate, adds the safe real-engine demo and critical main-flow corrections. **M2**, final readiness, completes compatibility, rollback, documentation and owner acceptance/risk disposition. Physical/device tests remain pending without real evidence. A known data-loss, wrong-stock, invalid merge, duplicate application, unsafe reset, secret exposure or critical accessibility obstruction blocks every milestone regardless of priority.

## R1 — Linux CI [P0]

1. Design GitHub Actions for PRs and pushes with Node 24 and `pnpm@12.23.0` from `packageManager`, Corepack, frozen lockfile, unchanged default `minimumReleaseAge`, `strictDepBuilds`, no enabled dependency build scripts and the authorized Rollup override. Explicit `false` entries for exact esbuild/workerd versions acknowledge denied scripts; they do not authorize execution or bypass the age policy.
2. Run full `corepack pnpm validate` (already includes both application builds), explicit precache verification and its 13 cases: one positive control and twelve injected failures. Preserve the 163-test baseline; additions change the count transparently.
3. Use the exact tested commit SHA as `PAPERLOOP_BUILD_ID`. Fail on empty/incomplete precaches or exceeded 1 MiB/file and 2.5 MiB total budgets. No silent skips or arbitrary raised limits.
4. Run production/development audits, secret/private-path and tracked-artifact scans; record exit codes, JSON, package paths, fixed ranges and disposition. Test failures must fail CI. Artifact upload must not change the outcome.
5. Pin verified action releases to full commit SHAs, use minimal permissions, no credentials for PR tests, and no untrusted PR code in a privileged deployment context.
6. Publish logs, test/audit reports, inventory, checksums and both verified static outputs with SHA/run identity. Do not upload real profiles, user exports, credentials or unrelated screenshots. Specify retention and failure evidence.

## R2 — Standalone production acceptance [P0]

1. Replace MCP dependence with a Node/Playwright runner on Linux and Windows. Trace each of the eight stages and 133 historical checks to executable assertions or an explicitly justified equivalent. Historical passes are not current evidence; required skips fail the coverage gate.
2. Build and manage preview processes, wait for readiness, stop and prove unreachable for offline stages, preserve context across stages, render synthetic photos from the actual downloaded PDFs, and perform controlled updates between distinct build IDs at the same origin.
3. Every required failure, unexpected page error, harness exception or missing stage yields nonzero exit. Reports retain stable check IDs, expected/actual outcomes, stage, engine, SHA/build IDs, synthetic seeds and evidence. Retries retain their failures.
4. Prove full browser restart: close the browser process, confirm termination, relaunch using the same dedicated persistent user-data directory with the server stopped, and verify offline state and data. Closing all tabs or using `storageState` alone does not satisfy this requirement.
5. Cover guards, no-channel confirmation, suspended/unresponsive tabs, edits after replies, incomplete cache repair, failed install/update, missing old lazy chunks, denied storage and export/import recovery. Future schema changes require separate migration verification; this phase should avoid a schema change.

## R3 — Compatibility and accessibility [P1]

1. Chromium is the primary full acceptance engine. Add Firefox and WebKit projects for supported core flows. Record unsupported APIs and justified exclusions per engine, never as passes; WebKit automation is not Safari/device evidence.
2. Check EN/ES, light/dark, 320 px and desktop: keyboard navigation, focus visibility/order/restoration, dialog focus containment and dismissal, status/error live announcements, contrast, labels and touch controls (project target 44 px).
3. Combine automated accessibility checks with manual keyboard/announcement inspection. Fix reproducible main-flow defects; automated results alone do not establish WCAG conformance.

## R4 — Static HTTPS deployment [P0]

1. Prefer Cloudflare Pages Direct Upload from Actions, two independent static projects for `apps/web` and `apps/landing`. Deploy the app candidate first. No Functions, Worker backend, login or cloud database.
2. Verify HTTPS, app root scope/start URL, direct SPA routes, genuine 404s for absent resources, valid MIME types, revalidation of HTML/worker/manifest, immutable hashed assets and SHA build identity on the actual deployed artifact.
3. Deploy only outputs from the tested SHA, with a manifest/checksums and a protected owner-approved release step. Prove the downloaded deployment matches those outputs; preview-server success is insufficient.
4. Define reproducible publication, failure recovery and rollback. Rollback must not delete/migrate user data, assume instant replacement of an offline worker, or assume old cached clients disappear.
5. Document account/project/environment configuration the owner performs personally. Never request credentials in chat or put them in source, logs or artifacts.

## R5 — Distributed licenses [P0]

Ship root project license, license texts/notices for all actually distributed modules and fonts, including Dexie's exact NOTICE, Workbox runtime, PDF/QR/vision dependencies and OFL files. Verify against the resolved tree and built modules, not just direct production dependencies. Test inclusion, content and offline reachability. Account for extra files in precache budgets; distinguish host control files from browser resources with a reasoned, narrow checker policy.

## R6 — Dependency security [P1; disposition before M1 is P0]

Re-evaluate `GHSA-3g3m-2fjr-6pw4` and `GHSA-g3hv-75wg-m249` against compatible released Workbox/PWA dependencies. No forced incompatible major overrides or weakened pnpm policy. If no verified compatible fix exists, retain current versions, record exact audit IDs/paths/severity/fixes, verify absence from app and worker runtime, and obtain the owner's explicit residual-risk disposition. A new advisory requires separate analysis; never automatically add it to an exception. Do not label the full tree vulnerability-free.

## R7 — Performance [P2]

Measure initial/minified/gzip and lazy chunks before/after an optional route split. Preserve all essential offline resources, user-triggered update behavior and existing budgets. Reject or revert optimizations that regress stability; retain Vite's real warning if reduction is unsafe.

## R8 — Integrated guided demonstration [P0]

1. Offer an EN/ES, offline-capable guided app flow with an isolated demo workspace and 10 boxes. Reuse the existing example workspace mechanism rather than another inventory model.
2. Generate two live checkouts from the same revision, PDFs and synthetic example images bound to those real IDs. Prominently label synthetic input. Actual vision must read 7 and 6; ambiguous values must require real review.
3. Use existing scan submission and merge APIs: conflict (13 requested, 10 available), explicit human allocation (reference 6 + 4), one merge revision with zero remaining, history/provenance and idempotent rescans with no writes.
4. Reset only a specifically identified demo-owned workspace after confirmation. Never identify ownership by translated name, clear IndexedDB/localStorage globally, delete real workspaces or rewrite histories. Interrupted generation/reset must recover safely; test unrelated data byte-for-byte before/after, multiple demos, reload and another tab.
5. No simulated engine, prefilled success flags, automatic business resolution or cloud/image-generation service. Runtime PDF-to-image tooling must be separately reviewed and locally bundled if adopted.

## R9 — Physical and mobile acceptance [P0 protocol; owner evidence pending]

Prepare a bilingual deployed-app protocol: A4 at 100%, dark pen, intact QR/fiducials, 7/6 plus empty digit rows, double/faint marks, tilt, shadow, blur, correction, merge, provenance, rescans and airplane mode. Record device/OS/browser/build URL/SHA, install/camera permissions, persistence outcome and failures. Android, iPhone and actual Safari remain pending without real results. Physical acceptance does not block M1; unresolved integrity failures block M2. Owner decides final acceptance or expressly documented deferral, never the agent by inference.

## R10 — Hooks [P2]

Test each of the three local Kiro Hooks only in a fresh session that permits automatic-event observation. Record event, matching file, automatic action and actual result individually. Manual command execution is not evidence. Publish only verified Hooks after explicit commit authorization; unavailable verification does not block deployment.

## R11 — Documentation and provenance [P0]

Verify setup from a clean clone without existing installs/caches/config; maintain EN/ES parity and distinguish implementation, automated tests, source publication, HTTPS deployment and physical acceptance. Record actual commands, counts, warnings, excluded checks and residual risks. Preserve previous records. Implementation and conditionally reviewed tooling installation are authorized; no commits, push, uploads, rollback exercises or spending without independent owner approval. Native Node24 actions replace the originally proposed v4 actions; verify full SHAs and action runtimes. No new minimumReleaseAge exceptions or dependency build-script permissions.
