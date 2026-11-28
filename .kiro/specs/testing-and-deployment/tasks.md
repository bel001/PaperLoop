# Tasks: Testing and Deployment (Phase 07)

Status: **Implementation and the six M0 commits/non-force push authorized on 2026-11-28; M0 first.** Cloudflare uploads, rollback exercises and spending remain unauthorized. Prior Phase 06 counts are historical baseline evidence, not new Phase 07 results. T0 approval is recorded; other tasks are marked complete only with real evidence. Remote CI/publication results are recorded in the publication handoff, separately from the local evidence below.

Approved dependency changes: T11/M0 does not depend on T9; T13 must support the existing product without the demo. Native Node24 actions supersede proposed v4 pins. Work proceeds tools → licenses/host → standalone acceptance → Linux CI → prepared M0/promotion workflow → owner publication review; demo/extended compatibility follow without blocking M0. Final hosted checks remain pending until authorized account setup/upload.

## Ordered implementation plan

Each row specifies priority, dependencies, proposed files and acceptance evidence. A checked box requires the actual command/result or owner report. D1–D8 refer to the design approval table.

| Task | Priority | Depends on | Files / scope | Required verification |
| --- | --- | --- | --- | --- |
| T0 Approval | P0 | Owner | This Spec; decisions D1–D8 | Record approved scope, tooling process, host choice, security policy and release milestones; separate execution/publication permissions |
| T1 Tooling review | P0 | T0/D1 | Root/web manifests, lockfile, THIRD_PARTY_NOTICES, docs/tooling | Exact stable Playwright/axe/Wrangler candidates, release age, licenses, install-script analysis; frozen install and unchanged pnpm safeguards |
| T2 Static host routing spike | P0 | T0/D2/D8 | Disposable host candidate, later static config and HTTP probe script | Valid SPA deep links; root/assets/dynamic-route missing resource matrix returns 404; MIME/headers verified; stop for approval if static Pages cannot meet requirements |
| T3 License distribution | P0 | T1 | Web/landing build hooks, license generator, checker/tests | Exact distributed texts and Dexie NOTICE/OFL/Workbox present; missing-license negative test; complete precache and budgets; distribution inventory |
| T4 Security evaluation | P1; disposition P0 for M0 | T1 | audit-policy, notices, browser-bundle checker | Raw prod/dev JSON exits and exact IDs; compatible release investigation; approved scoped exception or verified fix; new findings handled separately |
| T5 Portable acceptance | P0 | T1/T3 | acceptance runner/stages/coverage mapping/renderer/server helper | Fresh clone can run without MCP on Linux and Windows; all eight stages/133 mapped checks pass or explicit equivalent substitutions; injected required failure produces nonzero exit |
| T6 Browser restart and update resilience | P0 | T5 | Persistent-profile fixtures, faults, reports | Real process shutdown/relaunch offline with same profile; stored data/cache retained; denied storage, backups, missed tab replies, chunk/install/update faults tested honestly |
| T7 Linux CI and artifact identity | P0 | T3–T6 | validate workflow, repository scan, checksum manifest | Node24/pnpm12.23.0 frozen install, full validate/both builds, checker13/13, audits, scans, SHA labels, reports; failure gates work; trusted artifacts bound to run/SHA |
| T8 Demo design/tooling spike | P0 | T0/D4, T1/T3 | Demo route design, browser renderer decision | Live checkout/PDF/recognition prototype uses real APIs and IDs; renderer license/security/size approved; fits unchanged offline budgets |
| T9 Guided demo and safe reset | P0 | T8/T5 | features/demo, workspace entry/router/i18n/styles, ownership tests | 10 boxes → two same-revision PDFs → synthetic scans 7/6 → shortage3 → human6/4 → zero and provenance; rescans no writes; unrelated data unchanged across reset/interruption/tabs |
| T10 Cross-browser and accessibility | P1 | T5/T9 | Browser projects, a11y tests, targeted UI fixes | Chromium reference; supported Firefox/WebKit flows; EN/ES/light/dark/320px, keyboard/focus/dialog/live regions/contrast/touch/errors; explicit unsupported/skipped matrix; no Safari claim |
| T11 Deployment pipeline | P0 | T2/T3/T7; T4 disposition; D8; no T9 dependency for M0 | deploy workflow and verification script, docs/deployment | Owner-configured protected environment/secrets; trusted checksummed artifacts only; no privileged PR jobs; app and landing separate; hosted SHA/hash/MIME/cache/scope/404 checks |
| T12 M0 HTTPS app candidate; later M1 demo candidate | P0 | T11, owner deployment authorization; T9 only for M1 | Web project first; release record | Real HTTPS URL, install/offline/update smoke; capture deployment ID and artifact SHA; critical flow/accessibility defects block; physical pending stated explicitly |
| T13 Physical/mobile protocol | P0 | T5/T6; use M0 URL when available; add demo instructions after T9 | docs/en and docs/es acceptance instructions | Reproducible A4/pen/camera/tilt/shadow/blur/ambiguity/empty rows/7+6/merge/rescan/airplane steps, pass/fail form and export backup guidance |
| T14 Owner physical/device evidence | P1 | T12/T13; owner devices/time | Dated evidence matrix, existing Phase05 pending checklist | Actual Android/iPhone/Safari/printer/device/build results or explicit owner deferral; never infer success; integrity failures block M2 |
| T15 Rollback exercise | P0 | T11/T12, D8 | Deployment/rollback runbook and smoke test | Record prior verified production ID/artifact; controlled A→B→A, verify actual HTTP SHA and guarded SW update; preserve IndexedDB; distinguish alias rollback from cached-client update |
| T16 Clean-clone/docs/readiness | P0 | T7/T9/T11–T15; T10 disposition | READMEs, EN/ES guides, architecture/deployment/kiro/notices, release record | Empty checkout with no node_modules or user config follows documented commands; full evidence counts; source/hosting/physical states distinct; no sensitive artifacts tracked |
| T17 Bundle investigation | P2 | T5/T9 | router/lazy imports/checker if beneficial | Before/after size and offline/update tests; no removed offline resources or hidden Vite warning; defer if risky |
| T18 Fresh-session Hook verification | P2 | Suitable Kiro environment, separate publication approval | Three local Hooks and docs/kiro-usage | For each: automatic event, matching saved file, invoked action, actual result; publish only verified Hooks, otherwise keep out |
| T19 Commit/publication review | P0 | Relevant tasks, D7 | Independently coherent groups from design §8 | Isolated frozen install/typecheck/tests/build at every commit; diff checks, secret/private-path/artifact scan; explicit approval before commit/push; non-force push and local/remote SHA equality |

- [x] T0: Owner approved D1–D8/T0–T19 with the authorization amendments recorded in design.md.
- [ ] T1–T19: end-to-end phase completion remains pending; local implementation and verification are recorded below. Publication remains separately gated.

| Tasks | Actual local progress; remaining evidence |
| --- | --- |
| T1/T3/T4 | Tool review, exact pins, script denials, distributed notices, audits and bounded disposition verified locally; reassess on final CI artifact |
| T2 | Static routing matrix passes local Pages HTTP emulator; public HTTPS remains pending |
| T5/T6 | Standalone Chromium: 134 retained source assertions (historical report said 133), plus real same-profile full restart passed; fresh published clone remains pending |
| T7 | Workflow and identity guards implemented; Windows and native local Ubuntu validation passed; actual GitHub run pending approved push |
| T11 | Protected promotion workflow and owner setup prepared; actual API/upload/hosted checks pending independent authorization |
| T13 | EN/ES protocol prepared for existing product; actual physical/device results pending |
| T19 | Six coherent M0 source groups prepared; independent validation evidence in docs/phase07-commit-plan.md; no commits or push |
| T8/T9/T10/T14/T15/T16/T17/T18 | Demo comparison/integration, expanded compatibility/accessibility, owner devices, rollback, published clean clone/final readiness, optional performance/Hooks remain pending |

## Launch-blocking acceptance matrix

| Gate | M0 HTTPS technical candidate | M1 demo candidate | M2 final readiness |
| --- | --- | --- | --- |
| Owner scope/publication/deployment approvals | Required individually | Required individually | Required for final release |
| Linux CI, Chromium + full restart, artifact identity | All pass | All pass with demo regressions | All pass on final SHA |
| Licenses, hosted routes/MIME/HTTPS/cache/scope/SHA | All pass | All pass | All pass on final deployment |
| Guided demo and safe reset | Not required | All pass; no unrelated data touched | All pass, including new regressions |
| Security | Exact approved disposition or compatible fix; new findings assessed | Reassessed | Reassessed on final artifact |
| Compatibility/accessibility | Main flow usable; no integrity/access obstruction | Same plus demo usability | P1 review/disposition complete |
| Rollback | Recovery procedure ready; exercise separately authorized | Exercise scheduled/recorded | Verified exercise and client-cache limitations |
| Physical and real-device results | Protocol ready; results may be pending | Owner testing proceeds | Owner evidence/disposition; integrity defects block |
| Hooks and performance tuning | May remain pending | May remain pending | Documented deferral allowed; never mask release defects |

## Evidence and pending status

During implementation maintain a per-SHA matrix: implementation / automated verification / source publication / hosted deployment / owner physical acceptance. Record command, exit, engine/device, input type (synthetic/physical), expected/actual outcome, report location and residual risk. Keep generic scans separate from real credentials; keep profiles, logs and build output ignored. Actual local results are in docs/phase07-m0.md; no public release or physical acceptance is claimed.

Approved sequence: T0 → T1/T2/T3/T4 → T5/T6 → T7 and T13 → prepared T11/M0 → T19 owner source review → authorized push/real CI → independently authorized T12 HTTPS upload. T8/T9 then add the M1 demo without blocking M0; T10/T14/T15/T16 close M2 evidence. T17/T18 never delay deployment. Both apps compile in CI throughout; landing deployment remains independent and commercial content unchanged.
