# Production-build acceptance

## Standalone Phase 07 runner (primary)

Run `corepack pnpm test:offline` from the root after a frozen install and
`corepack pnpm exec playwright install chromium`. No MCP is needed. Static
`stages/*.mjs` preserve the source checks; `coverage.json` records IDs,
original hashes, alternatives and substitutions. The historical total was
reported as 133, but S1's source contains 20 checks rather than 19: **134
source assertions are retained**, with a separate new full-browser-restart
case. No dropped assertion or invented pass is used to reconcile the count.

The runner builds three SHA-derived fixtures, owns its preview process,
generates synthetic photos from downloaded real PDFs, maintains the context,
tests offline with preview stopped, fails required errors/skips, and closes
the real browser process before relaunching its persistent profile offline.
It verifies process IDs, termination and unchanged hashes of all six stores.
The original distribution is backed up and restored byte-for-byte so update
fixtures never replace the release output. No artifact is rebuilt after
approval. Reports and synthetic evidence are ignored under `.tmp/phase07/`;
CI uploads only explicit attachments, never profiles/backups or arbitrary
temp directories. Attempts use distinct evidence directories and retain
failures. See [M0 evidence](../../../docs/phase07-m0.md).

Browser plugin not available in the implementation session; regular
Playwright was used under the owner's explicit tooling authorization.

## Legacy Phase 06 MCP callbacks (historical source)

Run commands from the repository root with Node 24 and the pinned Corepack pnpm.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm validate
node apps/web/scripts/check-precache.mjs
node --test apps/web/scripts/check-precache.test.mjs
node apps/web/acceptance/check-browser-bundle.mjs
```

`validate` already runs the precache checker and its 13 cases: one real-build
control and twelve injected failures. The bundle check makes an additional
instrumented build under ignored `.tmp/phase06/`, checks application and worker
source maps for build-only packages, and leaves the normal deployment output
alone. Neither a production audit nor this membership check proves the whole
dependency tree has no vulnerabilities.

The eight `offline-s*.js` files are Playwright MCP callback expressions, not
Node scripts or an installed Playwright test-runner suite. Their external
harness must supply the initial `Page` via `browser_run_code_unsafe` with a
`filename`. Keep that MCP browser alive between stages: the isolated context
holds IndexedDB, caches, workers and open tabs. Inspect every returned `log`;
any `FAIL` or `ERROR` invalidates the stage, and `SKIP` is not a new pass.

Use `preview.ps1 -Action build -BuildId <id>`, `-Action start`, `-Action stop`
and `-Action status` from the repository root. It serves the **production**
build on `http://localhost:4173`, never the development server. Prepare the
ignored `.playwright-mcp/p06/` output directory before using the MCP callbacks.

1. Build and start a first version; run S0 (interrupted first install), then
   S1 (clean context, first installation). S1 leaves a context for S2.
2. Stop preview; run S2 with that context offline. It generates EN/ES PDFs.
   Render the six **synthetic** JPEGs named in S3 using
   `render-synthetic-photo.mjs` and the actual PDFs returned by S2. Its header
   documents the arguments: withdrawal 7 for A, 6 for B, a changed A reading 8,
   separate seeds for rescans, and `--bend` for the curled A case.
3. Run S3 with both preview stopped and the context offline. It finds document
   IDs from the app; keep its merged workspace for the later stages.
4. For S4, align `FROM` with the version installed in that context and `TO`
   with a freshly built version now served by preview. The recorded run used
   `e2e-3` to `e2e-4`; these are harness constants, not product version claims.
   Stop preview before rebuilding, then start it again. Keep the old tabs
   alive. Each update attempt needs a distinct new build ID.
5. Stop preview and run S5a offline; its `EXPECT` must match S4's `TO`.
6. Build and serve S5b's next `TO` (recorded `e2e-5`), preserving the context
   on its `FROM` (`e2e-4`). S5b exercises failed update, no BroadcastChannel,
   cache repair, stubbed persistence outcomes and dark Spanish layouts. A
   rerun may skip its first steps after activation; record passes separately.
7. Run S6 online in the retained context to check the document timeline.

The original 133 checks were reported in headless Chromium; see
`docs/phase06-release.md` and the Phase 06 design §17 for counts and limits.
These scripts do not establish physical printer, real-camera, Android,
iPhone, Safari or full-browser-restart acceptance. A portable automated
runner and Linux CI belong to the next Testing & Deployment Spec.
