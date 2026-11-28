# Design: Testing and Deployment (Phase 07)

Status: **Approved for implementation with conditions on 2026-11-28.** The owner subsequently approved the six prepared M0 commits and non-force push. Cloudflare uploads, rollback and spending still require independent authorization. The amendments below supersede the original proposal where they differ. Nothing in this Spec changes the commercial landing.

## Approved authorization amendments

- M0 is the early HTTPS technical candidate: existing-product Chromium acceptance, real browser restart, Linux CI, licenses/security, precache, static host checks and physical-test protocol. T9/demo and landing do not block M0. M1 adds the safe demo; M2 completes compatibility, rollback, documentation and physical/risk disposition.
- Tool candidates Playwright Test 1.65.1, axe integration 4.14.1 and Wrangler 4.169.0 may be installed only after availability/Node24/age/license/scripts/transitives/audit review. No release-age exclusions or additional build scripts may be enabled. Replace obsolete v4 actions with verified stable native Node24 actions.
- The two known build-only security exceptions may be retained temporarily only if no compatible verified fix exists, with exact versions/paths/mitigations, original audits and runtime-exclusion proof; no automatic acceptance of new findings.
- Compare browser pdfjs-dist against Canvas using shared packages/documents geometry before choosing demo rendering. PDF.js is not automatically a production dependency. Safe ID-owned reset and real engines remain mandatory.
- Deployment must verify source repository, authorized branch, approved SHA, successful expected CI workflow/run, trusted non-PR artifact provenance, checksums and actual hosted build identity. Never rebuild after approval. Separate publication secrets from tests.
- Start on free pages.dev projects paperloop-app and paperloop-site, subject to availability. No paid services/domains, Functions or backend. First upload and rollback exercises need separate approval; the six prepared M0 source commits/non-force push are now authorized. Prioritize M0 groups; subsequent demo and optimization groups require their own publication review.

## 1. Existing evidence and reuse

Read `.kiro/steering/*`, requirements/design/tasks for `core-inventory-workspace`, `physical-branch-merge-engine`, `document-engine-and-vision`, `offline-pwa-and-audit`; `docs/{phase06-release,deployment,architecture,kiro-usage}.md`; `THIRD_PARTY_NOTICES.md`; workspace scripts/configuration and `apps/web/acceptance/`.

Phase 06 has 163 automated tests and a separate 13-case precache suite. The 133 reported Chromium checks use MCP callback expressions, shared contexts and hard-coded update IDs. There is no portable browser runner or CI workflow (`.github` currently contains ABOUT only). No public deployment, real phone, physical print or full-browser restart result exists. Persistent storage was denied. Three Hooks remain untracked and unverified.

Existing reuse points: `WorkspacesPage.ExampleCard` already seeds 10 boxes through `repository.createWorkspace`; `packages/documents` generates live PDFs; `packages/vision` interprets real pixels; `submitDocument` and merge/replay preserve integrity; schema v2 and deletion already isolate all workspace tables. `vite.config.ts` injects a build ID and uses Workbox `injectManifest`. Only the scanner route is lazy in `router.tsx`; PDF/image engines also load lazily. Do not recreate any of these engines.

The 13 source inventory items map to R1 (1), R2 (2), R9 (3), R3/R9 (4), R2 (5–6), R3 (7), R4 (8), R5 (9), R6 (10), R7 (11), R10 (12), R11 (13). The guided demo is the new R8, explicitly added by the owner's Phase 07 brief.

## 2. Architecture and proposed files

| Area | Proposed files | Boundary |
| --- | --- | --- |
| CI and deployment | `.github/workflows/validate.yml`, `deploy.yml`; `scripts/check-release-inputs.mjs`, `check-repository.mjs`, `audit-policy.mjs` | No secret-bearing PR jobs; tested artifact promotion |
| Acceptance | `apps/web/acceptance/runner.mjs`, `stages/*`, `coverage.json`, browser config, preview/renderer helpers | Replace MCP adapter, preserve the 133 assertions; Node lifecycle replaces PowerShell-only orchestration |
| Build/distribution | `apps/web/scripts/*`, `vite.config.ts`, `packages/brand/src/vite-plugin.mjs` only if needed; static host controls for each app | Licenses emitted before precache generation; no application backend |
| Demo | `apps/web/src/features/demo/*`, workspace entry, router, locale dictionaries, styles, targeted tests | Existing repository/PDF/vision/merge APIs; no core rule changes |
| Deployment verification | `scripts/verify-deployment.mjs`, release manifests/checksums | Probe network directly with no SW; browser checks separately |
| Docs | `docs/deployment.md`, architecture/tooling/notices, EN/ES guides, READMEs, physical protocol and release record, this task list | Actual evidence only |

Paths are proposals, not existing deliverables. Root scripts continue through `scripts/pnpm.mjs`. New tools require exact stable versions, registry/license/release-age verification and a frozen lockfile. Candidate development tools: Playwright Test, axe integration and Wrangler; exact package versions are an implementation-time approval checkpoint, not invented pins in this draft. Review any new runtime PDF renderer separately for bundle cost and license obligations.

## 3. CI design [P0]

Use `ubuntu-24.04`, Node `24` (record resolved patch), reviewed Corepack `0.35.0` installed with `--ignore-scripts` only on the disposable CI runner, `corepack enable`, then the packageManager-pinned pnpm. No local global installation or unreviewed fallback. `PAPERLOOP_BUILD_ID` is the 40-character tested `github.sha`, not a PR head label mixed with a merge checkout. `contents: read`, checkout `persist-credentials: false`, bounded job timeout, PR concurrency cancellation; production deployments serialize without cancelling an in-flight release.

Full SHA pins verified with `git ls-remote` against official release tags on 2026-11-28 (selected stable releases, not a claim that these are newest):

| Action | Release | Immutable SHA |
| --- | --- | --- |
| [actions/checkout](https://github.com/actions/checkout/releases/tag/v7.0.1) | v7.0.1, native Node24 | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| [actions/setup-node](https://github.com/actions/setup-node/releases/tag/v7.1.0) | v7.1.0, native Node24 | `949feb2413d6458794dcd2491c4babbbce0c15c1` |
| [actions/upload-artifact](https://github.com/actions/upload-artifact/releases/tag/v7.0.2) | v7.0.2, native Node24 | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| [actions/download-artifact](https://github.com/actions/download-artifact/releases/tag/v8.0.2) | v8.0.2, native Node24 | `9000827ccba6bdab643e8b6fd33ac0654aef8333` |

Recheck advisories/support and tag identity before adoption; a verified tag alone is not a security certification. No floating `@main`/major tag in workflows. Prefer lockfile-pinned Wrangler CLI over an extra deployment action. Do not enable caching initially; add only if isolation and policy checks remain intact.

Job graph: repository scan + frozen install → full validate (typecheck/tests/both builds) → checker and 13 cases with structured results → Chromium acceptance/restart + bundle-membership proof → artifact inventory/checksum. Audit jobs run independently so their JSON survives failures. Firefox/WebKit and accessibility are separate visible P1 jobs, not silent `continue-on-error` jobs. Upload diagnostics using `if: always()` with 14-day retention; upload deployable outputs only from successful build gates, retain 30 days, named by SHA/run and app. No browser profiles in uploads. Download by exact trusted run/artifact ID, not a mutable name from an arbitrary PR.

Audit policy: retain the raw nonzero audit result. Initially CI security remains blocked until the owner approves an exact exception for the two known moderate build-only advisories (including scope/version and runtime absence proof). A separate disposition gate may recognize only that approved set; it does not relabel the raw audit as clean. Any new/changed finding or network/parse failure blocks deployment pending independent assessment. Never `audit || true`, broad severity filtering or ignored test failures.

Repository scanner checks tracked files and proposed artifacts for credential/private-key/token patterns, real private paths and forbidden outputs, with narrow reviewed fixture/documentation exceptions. Keep logs and diagnostics free of credentials. A scanner is a bounded check, not proof of absence of all secrets. Add a negative fixture to prove the scanner fails without committing a real credential.

## 4. Acceptance runner [P0/P1]

Use Playwright Test plus Node helpers, one serial scenario for S0–S6 with distinct contexts where the original stages need them. No `eval` of callback text. Extract shared stage functions taking `{ browser/context, origin, outputDir, buildIds, check }`; migrate selectors/assertions without changing product semantics. `coverage.json` maps stable historic assertion IDs to the new tests, with reason/evidence for replacements. Historic stage totals: S0 9; S1 19; S2 22; S3 29; S4 25; S5a 6; S5b 15; S6 8 = 133. Add restart/demo/accessibility checks separately rather than inflate that historic total.

Server helper owns its child processes, port and cwd; fail on an occupied port, poll readiness with a deadline, terminate only the process it started, and clean up in `finally`. Do not kill arbitrary listeners. Build IDs such as `<shortSHA>-a`/`-b`/`-c` distinguish update fixtures within the 40-character budget; final deployment uses full SHA. Preserve the same origin across fixture updates; stop preview before rebuilding. Capture PDFs from actual downloads, render deterministic images with recorded seeds/marks, pass real IDs instead of hard-coded samples. Online tests whitelist app-origin requests; unexpected requests/errors fail.

Offline requires both a stopped/unreachable server and an offline context. Restart uses a dedicated persistent profile: close its persistent context/browser, await process termination, launch a new browser process against that same profile with offline context options before navigation, assert preserved IndexedDB/revision/locale/cache and working scanner/PDF. Record process identities and termination; do not substitute `storageState`, which does not preserve the complete SW/cache profile. Restore network only for repair/update stages. Profiles remain ignored and are cleaned safely within the run directory.

Produce JSON/JUnit/HTML with all required check outcomes, stdout exit, traces/screenshots on failure using synthetic data only. A caught exception is a failure, not just a log entry. No mandatory `SKIP`; retries report first and subsequent attempts. Firefox/WebKit execute core create/PDF/upload/review/merge/history/idempotency and keyboard flows; classify API constraints explicitly. [Playwright browser coverage](https://playwright.dev/docs/browsers) and [persistent-context API](https://playwright.dev/docs/api/class-browsertype#browser-type-launch-persistent-context) are design references, not test evidence.

## 5. HTTPS deployment strategy [P0]

Prefer two Pages Direct Upload projects, provisional names `paperloop-app` and `paperloop-site` (availability unverified). Separate origins keep the root service worker away from the landing. Existing landing deployment variables may be configured after app verification; do not edit commercial copy. Direct Upload accepts prebuilt outputs and is a project-mode decision: [Cloudflare documents that switching to Git integration requires a new project](https://developers.cloudflare.com/pages/get-started/direct-upload/).

Owner setup: choose/create the two projects and production branch; configure a GitHub `production` environment with required reviewer and main-only deployment; personally store an account-scoped Pages Edit token as `CLOUDFLARE_API_TOKEN` in environment secrets, account ID and project names as environment variables, and optionally domains. Account/project identifiers are configuration, never requested in chat as credentials. No token in PR jobs. No account changes or deployment until authorized. Follow [Cloudflare's CI upload instructions](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/).

Deploy workflow is manually dispatched for an approved tested SHA/run; checkout only trusted main history, verify CI conclusion and artifact checksums, then upload web first using pinned Wrangler `pages deploy`. Do not rebuild using different lockfiles, env or SHA after testing. Record deployment ID, immutable URL, production alias and checksums. Verify candidate with direct HTTP and browser probes, then expose it for physical testing; deploy landing independently. No privileged `pull_request_target` execution. Reports alone may upload after failure; a failed gate never promotes.

### Routing and cache spike — a deployment blocker

[Pages defaults to SPA fallback unless a root 404 exists](https://developers.cloudflare.com/pages/configuration/serving-pages/). A blanket `/* /index.html 200` would conceal absent scripts. Proposed static-only candidate: root `404.html` plus narrow 200 proxies in `_redirects` derived from actual router paths (`/workspaces`, `/settings`, `/w/:workspaceId`, and its enumerated overview/inventory/history/documents/transcribe/scanner/conflicts/more routes). Never a blanket `/w/*` rule. Check root and asset-directory missing files plus dotted paths under dynamic routes: placeholders cannot be assumed to validate an ID or file extension. [Pages redirects](https://developers.cloudflare.com/pages/configuration/redirects/) support limited proxy rules, not arbitrary regular-expression rewrites.

This candidate is **not verified**. First perform a disposable static routing spike after approval, including `/missing.js`, `/assets/missing.js`, `/w/ws_test/missing.js` and file-like document/revision IDs. Required resource responses are 404 with no app-shell body; valid deep links return app HTML. If Pages cannot satisfy the complete agreed route matrix without executable edge code, stop the deployment gate and present a static-host/configuration alternative for approval; do not introduce a Function/Worker backend or waive the 404 requirement. A directory-specific 404 alone does not solve all missing root resources.

Proposed `_headers`: HTML (including rewritten routes), `/sw.js` and `/manifest.webmanifest` revalidate with `Cache-Control: no-cache`; hashed `/assets/*` use `public, max-age=31536000, immutable`; unhashed icons/licenses/404s use revalidation. Rule precedence must not duplicate contradictory headers. Verify real headers after rewrites using [Pages header rules](https://developers.cloudflare.com/pages/configuration/headers/); local preview does not model the host.

Host control files `_headers`/`_redirects` are not served browser resources. Generate them after checked browser assets or explicitly exclude only these exact names with tests and reasons. Precache licenses/demo files/404 resources before injection as appropriate; keep checker full coverage for everything the browser needs. Never exclude a whole `public/` or `assets/` directory to make CI pass.

Verification: HTTPS certificate/redirect, MIME, direct deep links, absent assets, headers, manifest/root scope, Settings SHA, byte hashes of fetched HTML/assets/worker/licenses and manifest inventory against the promoted artifact. Verify without SW first, then install/offline/update in a browser. Host transforms may require comparing decoded response bytes; unexpected modifications block promotion. Do not expose CI source maps from the bundle audit.

Rollback: keep the last verified production deployment ID and corresponding static artifact. Owner can select an eligible prior production deployment using [Pages rollback](https://developers.cloudflare.com/pages/configuration/rollbacks/), or redeploy its checksummed artifact. Preview deployments are not rollback targets. Probe the restored URL/SHA and perform an A→B→A worker/update smoke test. CDN rollback does not instantly undo installed workers or IndexedDB schemas; this design avoids a schema migration, preserves export backups and requires guarded client updates.

## 6. Licenses, demo and performance

License generator inventories modules in both distributed apps and SW (including Workbox modules declared as dev dependencies), maps them to resolved package/version/license text, preserves required NOTICE and font copyright, and emits deterministic `licenses.txt`/OFL resources plus the app MIT license. Inspect Dexie, pdf-lib, qrcode-generator, jsqr, pako, tslib, React/router/icons and any demo-renderer modules; THIRD_PARTY_NOTICES is a source inventory, not a replacement for distributed texts. Missing text fails build. Regenerate before Workbox injection; test resulting manifest/size budgets on Linux. Verify the landing distribution independently.

Demo proposal: dedicated guided route and persistent local ownership registry keyed by unguessable demo workspace IDs, outside domain history; no translated-name heuristic and no schema change by default. Unknown/missing ownership disables deletion. Create through existing repository APIs, derive progress from real stored records, generate PDFs with the new checkout IDs, and render/mark them locally using a reviewed browser-capable renderer (the current Node canvas helper cannot simply ship to the browser). Lazy-load that renderer but precache it. If it exceeds existing budgets, choose a smaller verified rendering approach or seek explicit design approval, never silently raise budgets. Reference flow ends with allocations 6 + 4, zero stock and original requests intact; user controls submission and confirmation. Reset archives/deletes only the owned demo via existing repository operations after ID/name confirmation; export remains available. Test interrupted steps and multiple tabs before allowing reset. This new ownership metadata does not promise the historical audit log is tamper-proof.

Accessibility checks include workspace/demo/scanner/review/history/settings, both locales/themes and widths; use existing tokens and real defects to guide changes. Optional route splitting measures baseline 647.3 KiB minified / 194.9 KiB gzip; if laziness changes chunk names, update checker role detection and retain negative cases. Retest offline first-use and old-tab chunk recovery.

## 7. Risk and release decisions

| Decision needing approval | Recommendation / consequence |
| --- | --- |
| D1 — Implementation and tooling | Approve this scope, then exact stable dev-tool versions after registry/license/policy review; runtime demo renderer needs a separate size/license decision |
| D2 — Hosting | Pages Direct Upload, two projects; routing spike must pass before choosing final static configuration; no backend fallback |
| D3 — Security disposition | Explicit, scoped residual-risk exception only if no compatible verified fix for the two known build-only advisories; raw audits remain visible; new findings block |
| D4 — Demo | Guided real-engine flow plus ID-based local ownership registry and confirmed reset; review ambiguous ownership and interrupted cleanup before deletion is enabled |
| D5 — M0, M1 and M2 | M0 deploys the existing verified product for early physical testing without T9; M1 adds the safe integrated demo; M2 completes compatibility, rollback and owner acceptance/disposition |
| D6 — Optional P1 deferrals | No blanket waiver: classify each incompatibility/a11y defect. Data integrity or obstructed main flow blocks release; minor documented issues may be expressly deferred |
| D7 — Source publication | Review bilingual atomic commit groups; no commit or push until explicit approval; no force-push |
| D8 — Deployment execution | Owner configures secrets/projects/environment and separately authorizes uploads/rollback exercises; no credential collection through chat |

Residual risks: build-time resource-exhaustion advisories; platform-specific empty precache; dynamic route/proxy limitations; budget impact of demo renderer/licenses; browser storage eviction; blocked persistence; suspended-tab timing; stale chunks; eventual installed-worker updates after rollback; unsupported browser APIs; physical OMR uncertainty; artifact/profile leakage. Every risk has a task or approval gate, not a success claim.

## 8. Proposed commit groups (after approval)

1. `build(test): pin browser and release tooling` — approved manifests/lockfile/notices only, existing scripts still valid.
2. `build(web): include distribution licenses and host configuration` — license emission, tested checker exclusions/negative cases and approved static route solution together.
3. `test(offline): run production acceptance without MCP` — stage mapping, renderer adapter, lifecycle, restart, reports.
4. `ci: validate release artifacts on Linux` — pinned actions, scans, audit disposition, SHA builds, artifact identity; all referenced scripts already committed.
5. `feat(web): add a guided synthetic scan demonstration` — real-engine integration, ownership/reset, EN/ES, tests and complete precache together.
6. `test(web): cover browser compatibility and accessibility` — P1 projects, evidence and narrowly scoped real fixes; adjust grouping for dependencies.
7. `ci: deploy verified static artifacts to Pages` — protected promotion and hosted verification, app first, no commercial landing edits.
8. `docs: record phase 07 deployment and acceptance evidence` — clean-clone and bilingual guides, physical protocol, status matrix.
9. Optional separate `perf(web)` and `chore(kiro)` only with verified benefit/events and approval.

Every commit must install/typecheck/test/build independently using only committed files. Verify from an isolated tree; no reference to a later script. Initial Spec publication itself needs authorization. The original nine-group outline above is superseded for M0 by the six prepared groups in docs/phase07-commit-plan.md: tools, licenses, acceptance, CI, protected promotion, then evidence/docs. Demo, compatibility and optional groups follow later.

## 9. Observed M0 implementation decisions

The static routing spike passed local Pages HTTP emulation using a root 404, explicit routes proxied to canonical `/` (not `/index.html`, which produced canonical redirects), and file-like dynamic-route guards directed at an intentionally absent reserved URL. Host files are added after browser build and explicitly excluded from precache; license texts and the technical 404 remain precached. Public HTTPS verification is still pending.

Original acceptance reports claimed 133 checks; retained source actually contains 134. coverage.json preserves both counts and provenance; Chromium passed all retained assertions plus a new full-process same-profile restart. Local native Ubuntu passed install/validation/build/precache, but an actual trusted GitHub CI run awaits authorized commits/push. Exact tool script denials enable no new installation scripts. Current implementation, evidence and remaining gates are recorded in docs/phase07-m0.md; no commit, upload or physical test is implied.
