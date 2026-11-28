# Deployment configuration

Nothing is deployed yet. Phase 06 source publication to GitHub is separate from hosting the application. See [the release record and pending Testing & Deployment inventory](phase06-release.md). This document records requirements for selecting and verifying a host in Phase 07.

Phase 07 M0 implementation is now prepared locally; see [M0 evidence and remaining gates](phase07-m0.md) and [owner account/release setup](phase07-owner-setup.md). Local Linux validation and Pages emulation do not establish a successful GitHub CI run or public HTTPS deployment. The demo and landing do not block the early technical candidate. Commits/push and the first upload still require separate approval.

## Marketing site (`apps/landing`)

Static output in `apps/landing/dist/`, with English at `/` and Spanish at `/es/`.

| Variable | Required | Effect |
| --- | --- | --- |
| `PUBLIC_SITE_URL` | No | Public origin without a trailing slash, such as `https://<your-domain>`. When set, the canonical, `hreflang`, `og:url`, and `og:image` URLs are absolute. When unset, they are root-relative. Social previews need absolute URLs, so set it in production. |
| `PUBLIC_APP_URL` | No | URL of the deployed `apps/web`. When set, the navigation shows an "Open the app" link. Leave it unset until the app is public. |

Copy `apps/landing/.env.example` to `apps/landing/.env` for local builds, or set the variables in the hosting provider. `.env` files are gitignored.

```sh
corepack pnpm build:landing     # output: apps/landing/dist/
```

Host settings: Node.js 24, the install command `corepack pnpm install --frozen-lockfile`, the build command `corepack pnpm build:landing`, and the output directory `apps/landing/dist`. No server runtime and no redirects are required. The production domain has not been chosen.

## Application (`apps/web`)

Static SPA in `apps/web/dist/`, installable as a PWA (Phase 06).

| Variable | Required | Effect |
| --- | --- | --- |
| `PAPERLOOP_BUILD_ID` | No | Version label shown in Settings → Offline use, for example a short commit hash or a date. Allowed characters: letters, digits, `.`, `_`, `-`, at most 40. Defaults to `dev`. Never put a path, user name, or secret in it: it is visible to every user |

```sh
corepack pnpm build:web         # output: apps/web/dist/; fails if an offline file is missing
```

All workspace data stays in the visitor's browser (IndexedDB). Network requests fetch same-origin static assets and service-worker updates; no workspace data is sent to a remote service. After the complete precache is ready, the whole workflow can run without a connection.

### Offline use (service worker)

- **HTTPS is required.** Browsers register service workers only on HTTPS or `localhost`. On plain HTTP the app still works online, and Settings says offline use needs HTTPS.
- **The first visit needs a connection.** The worker stores the whole app (22 files, about 1.4 MiB in the Phase 06 build) during that visit. Settings shows when every file is stored.
- **Cache headers.** Serve `sw.js`, `index.html`, and `manifest.webmanifest` with `Cache-Control: no-cache`, so browsers see new versions. Files under `/assets/` have content hashes in their names and can be cached for a long time (`max-age=31536000, immutable`).
- **Root path only.** The manifest, `scope`, and `start_url` assume the app is served at `/`. Serving it under a subpath needs Vite's `base` and the manifest `scope` and `start_url` changed together, then a new build.
- **Updates.** A new deployment is installed in the background and offered with "Update now". An open tab does not reload without its user's action; a waiting worker may activate naturally after all tabs close. Applying an update is blocked by local guards and fresh busy replies from other tabs. Coordination is best effort: suspended tabs may not answer within 250 ms, and a new edit can start after a reply. Without BroadcastChannel, the user must confirm that other tabs are safe. Tabs still running old JavaScript show a notice; an old lazy chunk may no longer be cached, requiring a guarded manual reload. Browser-specific error text detection is heuristic. These limits require further acceptance; no guarantee of all-tab detection is claimed.
- **The build check.** `scripts/check-precache.mjs` runs after `vite build`. It fails the build when a file needed offline is missing from the precache list (the PDF engine, the image processing and scanner chunks, fonts, icons, the manifest, `index.html`), when a file has an external URL, or when a size budget is exceeded (1 MiB per file, 2.5 MiB in total). `sw.js` is the only excluded file, because the browser installs and updates it itself.

### Mandatory before the first deployment (Phase 07)

These are blocking requirements. Do not publish `apps/web` until each one is done and verified in the built output.

| Requirement | Why | Status |
| --- | --- | --- |
| Ship third-party license notices with the built app, including the contents of Dexie's `NOTICE` file and the license texts of the Phase 05 libraries that ship (`pdf-lib`, `qrcode-generator`, `jsqr`, `pako`, `tslib`) and of the Phase 06 Workbox modules that ship in the app and in `sw.js` (`workbox-window`, `workbox-core`, `workbox-precaching`, `workbox-routing`) (for example a `licenses.txt` next to `index.html`) | Apache-2.0 section 4(d) requires redistributions of `dexie` to include its `NOTICE` contents. See [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) | Open |
| Configure the host to serve `index.html` for every unknown path | Routes such as `/w/<id>/inventory` exist only in the client router. Without the fallback, reloading those pages returns 404 | Open |
| Linux CI: frozen install with the existing pnpm security policies, full validation, production build, precache completeness and 13-case fault suite | Catch platform-specific discovery failures and empty/incomplete precaches; no Linux run was performed in Phase 06 | Open |
| Verify HTTPS, root scope, SHA build ID and actual cache headers on the selected host; retest updates and deep links on the deployed production build | Local preview is not evidence of hosted behavior | Open |
| Review compatible Workbox updates against GHSA-3g3m-2fjr-6pw4 and GHSA-g3hv-75wg-m249; preserve current versions until compatibility is verified | Two moderate build-only advisories remain; unsupported major overrides can break precaching. Exact versions, advisory IDs and risk are in THIRD_PARTY_NOTICES.md | Open |

### Optimization tasks (Phase 07)

| Task | Current measurement |
| --- | --- |
| Reduce the initial JavaScript bundle below Vite's 500 KB warning, for example by splitting routes with dynamic `import()` | Phase 06 publication build: 647.3 KiB minified, 194.9 KiB gzip in the main chunk (629.9 KB and 189.8 KB in Phase 05, measured in decimal KB). The scanner (13.1 KiB), image processing (137.6 KiB), and the PDF engine (433.4 KiB) are separate chunks loaded on demand, but all of them are stored for offline use on the first visit. `workbox-window` adds 5.5 KiB, and `sw.js` is 18.6 KiB. Most of the main chunk is React DOM, React Router, and Dexie. Vite prints a chunk-size warning on every build |
