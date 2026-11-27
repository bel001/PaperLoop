---
inclusion: always
---

# Technology and Engineering Standards

## Stack

| Area | Choice |
| --- | --- |
| Runtime | Node.js 24 LTS line (`>=22.12`); verified locally with v24.20.0 |
| Package manager | pnpm 12.23.0 pinned in root `packageManager`, run via `corepack pnpm` (no global install), workspaces, single root lockfile |
| Language | TypeScript, strict mode, ESM only |
| Marketing site (`apps/landing`) | Astro + TypeScript + Tailwind CSS; React islands only when interactivity is required |
| Application (`apps/web`) | React + Vite + TypeScript; IndexedDB for local persistence; PWA (service worker, manifest) |
| Testing | Vitest (unit/property tests), added when the first testable logic exists |

Pin TypeScript to the 6.x line until `@astrojs/check` supports TypeScript 7 (its peer range is `^5 || ^6`).

## Engineering standards

- `strict: true`, plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `verbatimModuleSyntax`.
- No `any` without a comment justifying it. Prefer `unknown` + narrowing.
- Domain logic lives in `packages/core` (pure TypeScript, no DOM, no React). UI components never contain business rules.
- Each app builds, type-checks, and runs on its own. No app imports from another app.
- Share code only through `packages/*` with explicit `workspace:*` dependencies.
- Minimal dependencies: justify each new runtime dependency (purpose, license, size). Do not install libraries for future phases.
- Bundle critical runtime assets locally (fonts, icons, WASM, models). No CDN at runtime for the app.
- Accessibility: WCAG 2.2 AA target, semantic HTML, keyboard support, visible focus, sufficient contrast.
- Responsive from 320px width upward.
- Offline-first: the app must work without network after first load. Network is optional, never required.
- Privacy: no telemetry, no third-party trackers, no data leaves the device unless the user exports it.
- Reproducible installs: commit `pnpm-lock.yaml`; CI uses `pnpm install --frozen-lockfile`.
- Supply chain: direct dependencies use exact, stable versions verified on the npm registry (no alpha/beta/rc/canary). Keep pnpm's `strictDepBuilds` and `minimumReleaseAge` defaults; approve build scripts one by one in `allowBuilds`.
- Root scripts never call `pnpm` from `PATH`; they go through `scripts/pnpm.mjs`, which re-invokes the running pnpm via `npm_execpath`.
- Dev-tool telemetry is disabled where possible (`ASTRO_TELEMETRY_DISABLED=1`).
- Optional dev-time tools (Context7, Playwright MCP, Figma, Google Stitch, image generators, Lucide) are listed in `docs/tooling.md`. Install only with approval. PaperLoop never depends on external design or AI services at runtime.
- Machine-specific MCP config (`.kiro/settings/mcp.json`) is never committed.

## Forbidden until explicitly approved

Authentication, cloud-hosted databases, paid APIs, external AI services, Docker, Kubernetes, microservices, global system configuration changes.

## Git

- Commit conventions, bilingual message format, and approval rules: see `git-workflow.md`.
- Language rules for code, docs, and UI: see `localization.md`.
- Never push, force-push, rewrite history, or deploy without explicit approval.
- Never commit secrets; use `.env` files (gitignored) with a committed `.env.example` when needed.
