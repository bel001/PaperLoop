# Phase 07 M0 implementation record — 2026-11-28

M0 is **prepared locally, not publicly deployed**. On 2026-11-28 the owner additionally authorized the six source commits and a non-force push. The first Cloudflare upload, rollback exercises and spending remain unauthorized. The local evidence below was obtained from a modified working tree based on Phase 06 `2775ced9afed618abbd53b6842939021b1c48737`; it is not retroactively relabelled as evidence from the later published SHA. Actual published hashes, remote CI and clean-clone results are reported in the publication handoff. Demo, extended compatibility and performance/Hooks do not block the early technical candidate.

## Evidence observed so far

| Check | Actual observed result |
| --- | --- |
| Approved tools | Playwright 1.65.1, axe integration 4.14.1, Wrangler 4.169.0 installed; Node 24.20.0/pnpm 12.23.0; frozen install passed |
| Dependency scripts | Initial install refused esbuild/workerd scripts; exact explicit denials allow frozen install without running either script; no age exclusions or enabled scripts |
| Windows full validation | Passed type checks, 163 existing tests + 26 release-policy tests (189 total), both builds and the separate 13-case precache suite in isolated group states. The earlier full root run had 25 policy tests; the additional negative test checks CI attempt identity |
| Ubuntu local validation | Final isolated native Linux frozen install and full validation passed: 163 existing + 26 policy tests (189 total), both builds, distributed notices and precache 13/13. This is local Ubuntu evidence, not a GitHub Actions execution |
| Production precache | Complete, 25 unique files, approximately 1493.7 KiB; limits remain 1 MiB/file and 2.5 MiB total. License files and technical 404 are included |
| Chromium standalone acceptance | Passed all eight stages, 134 retained source assertions and one additional full-browser-restart case; no required skip or failed assertion in the successful attempt |
| Full restart | Old browser PID 22620 terminated; new PID 10108 launched with the same persistent profile; six IndexedDB store hashes unchanged; server stopped, context offline; inventory/history/scanner reopened |
| Persistent storage | Chromium returned `denied` after the first workspace; this outcome was retained. Offline success and the restart test do not establish protection against future browser eviction |
| Runtime membership | Instrumented app/worker build passed; glob/minimatch/workbox-build and release tools absent, Workbox runtime positive controls present; source maps remain ignored |
| Audit production | Original JSON exit 0; no reported finding in that set |
| Audit development | Original JSON exit 1; exactly GHSA-3g3m-2fjr-6pw4 (glob 11.1.0, npm1244013) and GHSA-g3hv-75wg-m249 (minimatch10.2.6, npm1244623), moderate/build-only; bounded disposition passed |
| Pages routing emulator | Passed direct HTTP checks for artifact bytes, MIME, cache rules, app deep links, genuine 404s including file-like dynamic IDs, manifest/root scope. Local HTTP only; actual Cloudflare HTTPS remains unverified |
| Workflow structure | YAML parsed; official action tag SHAs and native Node24 `action.yml` verified. No GitHub workflow was run because commits/push are not authorized |
| Physical/mobile/Safari | Pending; no physical image, Android, iPhone or real Safari acceptance claimed |
| Hooks | Three existing local Hook files still untracked/unverified and excluded from proposed groups |
| Independent commit groups | All six progressive source states passed their own frozen install and full validate; groups 1–3 retain the 163-test baseline, groups 4–6 include 26 new policy tests (189 total); each also passed both builds and precache 13/13. No actual commits created |

## Honest reconciliation of the historical acceptance count

Phase 06 reported 133 checks: 9/19/22/29/25/6/15/8. Its actual S1 source contains **20**, not 19. All source checks were preserved: this run executed **9/20/22/29/25/6/15/8 = 134**. The extra assertion is not represented as a newly implemented product test. `coverage.json` records the historical report, expected retained counts, original source hashes (canonical LF), stable call-site IDs and label hashes for loop instances.

The PDF-retained/PDF-removed assertions in S4 are mutually exclusive original branches: one is required, not two passes claimed. Required skips/errors fail. The portable harness now waits for the committed live-query inventory view after dialog closure and arms the failed-update fault before online navigation; it holds an old client while switching tabs so the no-channel test cannot accidentally activate the waiting worker. These harness substitutions are documented, not silent changes of business behavior.

Initial failures are retained in ignored per-attempt logs and evidence: the old S1 count, mutually exclusive branch coverage, an asynchronous render assertion and the update/tab lifecycle race. One hanging old attempt was interrupted during diagnosis; it is not a pass. The successful run is `.tmp/phase07/acceptance/1795896205806-29344/assertions.json`. Reports/images/PDFs use synthetic data only. Browser profiles and original dist backups are never uploaded. New CI runs retain explicit synthetic attachments and original audit exits; reruns use attempt-qualified artifact names instead of overwriting prior evidence.

## Linux and distribution notes

Ubuntu initially had no Linux Node. A task-local Node 24.20.0 archive was verified against official SHA256 checksums; Corepack 0.35.0 tarball integrity was checked. No global Linux/Windows tool configuration was changed. Installing on NTFS/DrvFS was slow; the owned install was stopped and a fresh native temporary source tree was used. A temporary directory disappeared between WSL sessions, so the final successful run provisions and validates within one session. Logs remain in `.tmp/phase07/` on the workspace side.

The final Linux log is `.tmp/phase07/validate-linux-final.log`; Windows independent-state logs are `.tmp/phase07/group-N-install.log` and `group-N-validate.log`. These are source snapshots with their own installs, not a clean clone of a published Phase 07 commit. That clone and the actual GitHub run remain pending authorized publication. Source syntax checks, workflow YAML parsing, the repository secret/private-path/artifact scan and `git diff --check` passed locally; generic pattern scans do not establish absence of every possible secret.

The license inventory initially caught a package with no standalone LICENSE (QR generator) and then a mistaken Astro prerender/client distinction. Both build failures were preserved; the final client-only inventory passes on Windows and Linux. The runtime app still produces Vite's real initial-chunk warning; it was not suppressed or addressed by removing offline assets.

## Static routing implementation

The first narrow `_redirects` candidate proxied to `/index.html`, causing Pages canonical redirects; file-like IDs also matched client routes. The tested candidate proxies valid routes to canonical `/` and precedes them with file-like path guards proxied to an intentionally absent reserved URL. Native Pages 404 handling supplies the 404 response. A root `404.html` disables blanket fallback. No Function/Worker backend is created. The emulator check passes; the same matrix is mandatory after an independently authorized upload, including rewritten cache headers and actual file hashes.

## Promotion and remaining external gates

CI accepts no unreviewed vulnerabilities. Original audit exit codes remain visible; only exact known build-only findings may satisfy the separate owner-authorized disposition. CI artifacts bind repository/main/SHA/run/attempt and every file checksum. Promotion verifies the expected workflow and a successful trusted push run, never a PR/manual-test artifact. Full-SHA native Node24 actions are used. Production secrets are exposed only to the final protected upload step. The downloaded tested artifact is not rebuilt. Both app and landing have post-upload verification; they deploy independently, app first.

The uploader requires a successful static production deployment for the configured project and verifies both its immutable URL and stable project alias; a receipt records whether hosted verification completed. An alias propagation delay fails acceptance instead of reporting success. The API checks follow the official [Cloudflare deployment schema](https://developers.cloudflare.com/api/resources/pages/subresources/projects/subresources/deployments/methods/list/); actual account behavior remains untested until an authorized upload. Multi-tab updates retain the documented risks of suspended clients, missed replies and edits after consent; passing the injected scenarios is not a guarantee for every browser scheduling condition. Browser storage can still be evicted; export backups remain necessary.

Still pending: owner configuration, authorized commits/push, real GitHub CI success, approved first upload, actual hosted HTTPS and browser smoke, physical/device acceptance, rollback exercise, demo-rendering comparison/integration, Firefox/WebKit/accessibility review, optional performance and Hooks. A local pass does not mark these complete. See [owner setup](phase07-owner-setup.md), [commit plan](phase07-commit-plan.md), and the [EN](en/physical-acceptance.md) / [ES](es/physical-acceptance.md) physical protocol.
