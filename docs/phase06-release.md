# Phase 06 source release — 2026-11-28

Implementation and automated verification are complete. The source release
contains five owner-authorized commits published to `origin/main` at
`https://github.com/bel001/PaperLoop.git` without force-push. Source publication
is verified by matching the local and remote release HEAD. This is not a public application
deployment. Physical printer/camera, Android, iPhone and Safari acceptance
remain pending. Phase 07 and the landing were not implemented or modified.

## Commit boundaries and validation

Each prepared Git index was exported to an isolated source directory before
its commit. Its own workspace dependencies were installed from the local
pnpm store with `--offline --frozen-lockfile`, and its full `validate` ran
there. Uncommitted files from later groups were absent. Reusing the isolated
installation between successive exports does not import workspace links
from the primary working tree; all local workspace links stay inside the
isolated directory. Build output and logs stay ignored.

| Commit | Content | Isolated result |
| --- | --- | --- |
| `4cb5326d30d9af87a34579549f7c500347d645eb` | `build(web): add workbox and vite-plugin-pwa with a rollup pin`; dependencies, lockfile, sole Rollup override, notices; retains earlier build/typecheck scripts | Passed frozen install, full type checks, 136 tests and both builds |
| `3ae4c7187a09cda993c8418eecc652e396c1df5f` | `feat(offline): make the web app an installable offline-first PWA`; worker, UI, guards, scripts, checker plus its tests, offline EN/ES glossary | Passed frozen install, full type checks, 156 tests, both builds, complete 22-file precache and 13/13 verifier cases |
| `26c791944a7f69419b6af24172d58e9c01b993c9` | `feat(web): show a read-only timeline on each document`; timeline, tests, styles, EN/ES labels and shared quality tones | Passed frozen install, full type checks, 163 tests, both builds, complete 22-file precache and 13/13 verifier cases |
| `1bc80cef4b78e79ea72e8b3091bab859a23aae6f` | `test(offline): add production-build offline acceptance scripts`; eight callbacks, preview driver, synthetic renderer, bundle-membership check, reproduction instructions | Passed frozen install, full type checks, 163 tests, both builds, complete precache, 13/13 verifier cases, JS/PowerShell syntax and instrumented browser/worker bundle checks |
| This document's commit (resolve with `git log -1 --format=%H -- docs/phase06-release.md`) | `docs: record phase 06 offline use, deployment, and results`; bilingual guides, Specs, this record, pending inventory | Passed frozen install, full type checks, 163 tests, both builds, complete precache, 13/13 verifier cases, diff and index scans |

Publication uses `git push origin main` (no force), then verifies equality of
`git rev-parse HEAD`, `git rev-parse origin/main` and `git ls-remote origin refs/heads/main`.
The documentation commit is the published release HEAD; its identity is derived from
Git rather than embedded as a self-referential hash in this file.

## Final checks in the publication session

| Check | Actual result |
| --- | --- |
| `corepack pnpm install --frozen-lockfile` | Passed; pinned pnpm 12.23.0; lockfile unchanged by install |
| `corepack pnpm validate` | Passed: type checks, **163 automated tests** (brand 9, core 44, landing 14, documents 14, vision 15, web 67), both app builds |
| Precache suite, also part of `validate` | **13/13 passed**: one real-build positive control plus **12 injected-failure cases**. Earlier wording "13 fault-injection tests" refers to this whole suite, not thirteen negative cases |
| Real production precache | Complete: 22 unique files, about 1424.8 KiB; one repeated identical manifest entry, accepted by Workbox; all PDF/scanner/image chunks, fonts and icons included; budgets 1 MiB per file and 2.5 MiB total |
| Browser-bundle membership check | Passed: six source maps from an instrumented application/worker build; `glob`, `minimatch`, `workbox-build` absent; `workbox-window` and `workbox-precaching` positive controls present. Maps stay in ignored temporary output |
| `corepack pnpm audit --prod --json` | Exit 0; no known advisories in that audited production dependency set |
| `corepack pnpm audit --dev --json` | Exit 1; two moderate build-only advisories, detailed below |
| `git diff --check` and `git diff --cached --check` | Passed before publication |
| Secret, private-path and tracked-artifact scans | No matching token/private-key/credential/private-machine-path findings; no tracked temp files, logs, profiles, dist output or ad-hoc acceptance screenshots. Generic path patterns explaining scans are documentation, not real private paths |

Vite still warns about the main chunk exceeding 500 kB (647.3 KiB minified,
about 194.9 KiB gzip in the publication build). No bundle-budget warning was
suppressed. Production precache size checks pass.

## Reported browser acceptance and its limits

The earlier implementation record reports **133/133 acceptance checks** in
headless **Chromium** against a production build: S0 9, S1 19, S2 22, S3 29,
S4 25, S5a 6, S5b 15 (two passes), S6 8. These were **not rerun** during
the publication session; their scripts and historical results are preserved,
not presented as fresh observations. See the Phase 06 design §17 and
[acceptance instructions](../apps/web/acceptance/README.md).

- Every scan image was **synthetic**, rendered from generated PDFs with marks
  and simulated photo effects. No real printer or phone camera was tested.
- Offline stages combined a stopped preview server with the browser context
  set offline. Tabs were closed and reopened in the same context/profile;
  the entire browser was **not restarted** preserving its profile.
- Chromium **did not grant persistent storage**. Error/unsupported outcomes
  used stubbed APIs; a real grant was not observed. Eviction remains possible;
  export is still the backup.
- Android, iPhone, Safari, Firefox, a real HTTPS host, and physical acceptance
  remain unverified. No Linux production-build/CI success is claimed.

## Dependency security and residual risk

No extra overrides were added for `glob` or `minimatch`; current pinned
versions and the only authorized `workbox-build>rollup: 4.68.8` override remain.
`allowBuilds: {}` and pnpm's default release-age and strict build policies
were preserved. The complete dependency tree is **not vulnerability-free**.

| Installed | Advisory | Affected range | Fixed range | Remaining scope |
| --- | --- | --- | --- | --- |
| `glob@11.1.0` | npm `1244013`, `GHSA-3g3m-2fjr-6pw4`, CWE-400 | `>=9.0.0 <=14.0.1` | `>=14.0.2` | Moderate; build-time traversal after cancellation, resource exhaustion |
| `minimatch@10.2.6` | npm `1244623`, `GHSA-g3hv-75wg-m249`, CWE-405 | `>=7.0.0 <11.0.1` | `>=11.0.1` | Moderate; build-time globparts amplification, denial of service |

Both occur under `workbox-build` directly and through `vite-plugin-pwa`.
They process the build directory with repository-controlled patterns. The
runtime-membership check excludes these packages from the checked browser
build, including `sw.js`; it does not eliminate build-environment risk.
The upstream compatibility reports and advisory links are in
[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md). A future compatible update
review is required; unsupported major overrides are not authorized.

Updates between tabs also retain risk: the 250 ms BroadcastChannel reply
window may miss suspended or throttled tabs, and edits may begin after a
reply. The no-channel path relies on user confirmation. A waiting worker
can activate naturally once all tabs close. Old running JavaScript can lose
access to removed lazy chunks; guarded manual reload is the recovery and
error-message matching is partly heuristic. No other tab is forcibly
reloaded. This phase adds no IndexedDB schema migration, but it does not
prove future cross-version schema compatibility.

## Agent Hooks

All three local Hook files are excluded from this release and remain
untracked. Kiro 1.5.11's agent CLI fails with a missing `kiro-tunnel.exe`;
the GUI chat launcher supplies no Hook-event observation interface here.
There is no controllable fresh Kiro session for verifying automatic events;
invoking the action commands manually is not
evidence of a Hook firing. Expected event/file/action and the missing
observable result are recorded individually in
[docs/kiro-usage.md](kiro-usage.md). A conditional sixth commit is pending;
only Hooks actually observed working may be included. Source publication
does not wait for them.

## Pending requirements for the next Testing & Deployment Spec

This is an inventory, not a Phase 07 implementation or a new Spec.

1. Linux CI with Node 24 and pinned Corepack pnpm: frozen install, full
   validation, production build, complete/nonempty precache, the 13-case
   verifier suite, production/development audits, secret/path/artifact checks.
   Preserve pnpm supply-chain policies and set the build ID to the commit SHA.
2. A reproducible automated production-build browser acceptance runner:
   retain the eight stage scripts, turn failures into failing runs, preserve
   evidence, and rerun the 133 reported checks on release artifacts.
3. Physical A4 printing at 100%, real-camera recognition and ambiguity cases,
   conflict 7 + 6 against 10, resolution 6 + 4, provenance and rescans. Keep
   Phase 05 physical acceptance open until actual results exist.
4. Real Android/Chromium and iPhone/Safari installation, airplane-mode full
   workflow, permission and camera behavior, update prompts and offline
   reopening; Safari/macOS and Firefox compatibility checks with real results.
5. Full browser shutdown and restart with the same persistent profile while
   offline; long-lived cache/storage behavior, quota and denied/granted
   persistence outcomes, eviction/recovery and export/import backups.
6. More update acceptance: suspended/throttled/nonresponsive tabs, edits after
   replies, missing BroadcastChannel, failed installs/updates, missing old
   lazy chunks, slow networks, guarded recovery and future schema upgrades.
7. Accessibility and responsive acceptance in EN/ES: keyboard, focus,
   announcements, contrast, touch targets, dialogs, errors, 320 px layouts
   and both themes; choose and document the automated/manual tooling.
8. Select and verify an HTTPS static host: app root scope, deep-link fallback
   without returning HTML for missing assets, correct worker/HTML/manifest
   cache headers, immutable hashed assets, commit build ID, production update
   tests, deployment/rollback procedure and public URL evidence.
9. Include third-party license texts, Dexie NOTICE, Workbox notices and font
   licenses in the deployed artifact; update/check the precache and budgets
   for those extra files before the first deployment.
10. Review compatible Workbox/PWA releases against both exact remaining
    advisory IDs; rerun audits, Linux precache and browser acceptance before
    any dependency or override change. Do not label the full tree clean.
11. Investigate the main-bundle warning without weakening size checks or
    removing offline assets; record before/after measurements and recheck
    updates after any chunk split.
12. Verify the three Hooks individually in a fresh Kiro session, record real
    event/file/action/result evidence, publish only working Hooks if still
    useful, and keep this separate from the five-commit Phase 06 release.
13. Verify clean-clone setup instructions, synchronize EN/ES documentation
    with real deployment and acceptance evidence, and keep implementation,
    source publication, hosted deployment and physical acceptance distinct.
