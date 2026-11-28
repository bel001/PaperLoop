# Deployment configuration

Nothing is deployed yet. This document records the build-time configuration each app expects, so a host can be chosen in Phase 07 without code changes.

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

Static SPA in `apps/web/dist/`. No environment variables yet. HTTPS will be required for the service worker in Phase 06.

```sh
corepack pnpm build:web         # output: apps/web/dist/
```

All data stays in the visitor's browser (IndexedDB). The app makes no network requests after it loads.

### Mandatory before the first deployment (Phase 07)

These are blocking requirements. Do not publish `apps/web` until each one is done and verified in the built output.

| Requirement | Why | Status |
| --- | --- | --- |
| Ship third-party license notices with the built app, including the contents of Dexie's `NOTICE` file and the license texts of the Phase 05 libraries that ship (`pdf-lib`, `qrcode-generator`, `jsqr`, `pako`, `tslib`) (for example a `licenses.txt` next to `index.html`) | Apache-2.0 section 4(d) requires redistributions of `dexie` to include its `NOTICE` contents. See [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) | Open |
| Configure the host to serve `index.html` for every unknown path | Routes such as `/w/<id>/inventory` exist only in the client router. Without the fallback, reloading those pages returns 404 | Open |

### Optimization tasks (Phase 07)

| Task | Current measurement |
| --- | --- |
| Reduce the initial JavaScript bundle below Vite's 500 KB warning, for example by splitting routes with dynamic `import()` | 629.9 KB minified, 189.8 KB gzip in the main chunk (Phase 05, local build; 608.1 KB and 183.0 KB in Phase 04). The scanner (13.4 KB) and image processing (140.7 KB) and the PDF engine (443.8 KB) are separate chunks loaded on demand. Most of it is React DOM, React Router, and Dexie. Vite prints a chunk-size warning on every build |
