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
