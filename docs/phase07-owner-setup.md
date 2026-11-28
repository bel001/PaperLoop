# Phase 07: owner setup and release authorization

Implementation and the six M0 source commits/non-force push are authorized as of 2026-11-28. First Cloudflare upload, rollback exercises and spending are NOT authorized. M0 is an early technical candidate of the existing app; demo/landing do not block it. A local emulator is not public HTTPS and local Linux evidence is not a successful GitHub Actions run. Consult the publication handoff for actual remote results.

## Cloudflare — perform personally

1. Use your account's Free plan. Create Direct Upload projects `paperloop-app` and `paperloop-site` if available; otherwise choose names and record them in GitHub variables. Set production branch to `main` for each. Begin with `pages.dev`; no purchased domain, Functions, backend or remote database.
2. Create a scoped token with Account / Cloudflare Pages / Edit for the intended account. Enter it directly in GitHub environment secrets, never in chat, source, shell history or a report. No agent needs the token value in conversation.
3. Record the account ID as configuration. Keep automatic HTML transformation disabled so deployed bytes can be verified against the tested artifact. Do not add cache rules that override app revalidation behavior.
4. No upload happens as part of project creation or this local implementation. Separately authorize the first app upload after reviewing the candidate and test results. The preferred app project/origin should remain stable for later releases and physical tests.

## GitHub — perform personally

1. Review/approve the prepared source commit groups, then authorize their commits and push. They must reach trusted `main` before the real push CI run exists. Do not approve release based on a PR artifact or a manual validation run.
2. Create an environment named `production`; configure a required reviewer and restrict deployment to `main`. If you are the sole reviewer, do not enable self-review prevention unless another authorized reviewer is available. If your plan/visibility lacks protection features, stop and choose an explicitly approved equivalent; do not silently remove the gate.
3. Add environment secret `CLOUDFLARE_API_TOKEN`. Add environment variables `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_WEB_PROJECT`, `CLOUDFLARE_SITE_PROJECT`. Project variables contain the actual chosen project names, not URLs.
4. Enable Actions and review its budget/retention settings. No paid runners or service subscriptions are proposed. CI uses standard Ubuntu runners, 14-day explicitly selected diagnostics and 30-day static artifacts.
5. After the push, inspect the successful **Validate release artifacts** run on `main`. Record its full commit SHA, run ID and attempt number. Review raw audits (development may remain nonzero for the two reviewed advisories), disposition, full validation, actual Chromium/restart assertions, notices and artifact identities. Each CI rerun has separate attempt-qualified artifacts; promotion selects the current successful attempt and verifies its manifest.
6. Separately authorize upload, then manually run **Promote approved static artifact** from `main`, supplying `approved_sha`, `ci_run_id` and `app=web`. Approve its `production` environment gate. Never supply credentials as workflow inputs. The workflow checks provenance before publication and fails on digest/file mismatch; it never rebuilds the approved artifact.
7. Record the immutable deployment URL, production alias, deployment ID, SHA and hosted-probe result. The uploader checks both URLs against the exact manifest; a failed hosted check (including alias propagation delay) is not an accepted M0, even if the upload itself succeeded. Inspect the existing upload before authorizing any retry; do not blindly upload again. Run browser install/offline/update smoke tests against the real URL before declaring M0 available.
8. Start the physical protocol. `app=landing` is an independent later dispatch; the landing does not block app testing and its commercial content is unchanged.

## Recovery — independent approval required

Record the previous verified production deployment and checksummed artifact before uploading another version. Once a second version is available, separately authorize the A→B→A rollback exercise. Use an eligible previous production deployment or redeploy its verified static artifact. Verify actual served SHA/bytes and guarded service-worker updates. A server rollback does not instantly change cached offline clients and must never reset IndexedDB. Keep exports before updates. This phase intentionally avoids a data schema migration.

## State matrix

Track separately: implementation; local automated verification; Linux verification; successful trusted GitHub run; approved source publication; public HTTPS upload and hosted verification; real Android/iPhone/Safari/physical acceptance. Mark only observed states complete. Synthetic inputs are never physical evidence. The demo and extended compatibility can continue after the technical candidate is available.
