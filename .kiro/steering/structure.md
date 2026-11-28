---
inclusion: always
---

# Repository Structure

Single Git repository (`paperloop`), pnpm workspace monorepo. No nested `.git`, no submodules.

```
paperloop/
├── apps/
│   ├── landing/      # Astro marketing site (public, static)
│   └── web/          # React + Vite offline-first PWA (the product)
├── packages/         # Shared libraries, created only when their phase starts
│   ├── brand/        # Brand tokens, typography, logo assets
│   ├── ui/           # Reusable React UI components (only when genuinely shared)
│   ├── core/         # Domain models, version control, merge, validation (pure TS)
│   ├── documents/    # PDF generation, QR identification
│   └── vision/       # Image processing, document recognition
├── marketing/        # Brandbook, promo assets, social, blog, video scripts, launch kit
├── docs/             # Technical docs (English): architecture, ADRs in docs/decisions/
│   ├── en/           # English user-facing documentation
│   └── es/           # Spanish user-facing documentation
├── README.md         # English (primary)
├── README.es.md      # Spanish, kept in sync with README.md
├── .github/          # Repo config, future CI/CD workflows
├── .kiro/            # Steering, specs, hooks (tracked in Git)
├── package.json      # Private root, packageManager pinned, orchestration scripts
├── pnpm-workspace.yaml
├── pnpm-lock.yaml    # The only lockfile
└── tsconfig.base.json
```

## Dependency rules

- `apps/*` may depend on `packages/*`. `packages/*` never depend on `apps/*`.
- `packages/core` has no dependency on DOM, React, or other internal packages.
- `packages/documents` and `packages/vision` may depend on `packages/core`.
- `packages/ui` may depend on `packages/brand`.
- `marketing/` and `docs/` contain no runtime code imported by apps.

## Naming

- Workspace package names use the `@paperloop/` scope (e.g. `@paperloop/web`, `@paperloop/core`).
- Files: `kebab-case.ts`; React components: `PascalCase.tsx`.
- Tests live next to the source as `*.test.ts`.
- Locale files: `apps/landing/src/i18n/{en,es}.ts` (one typed dictionary per language). `apps/web` follows the same pattern in Phase 03. Never duplicate pages or components per language.

## Phase roadmap

| Phase | Scope |
| --- | --- |
| 00 | Project foundation |
| 01 | Brand identity and design system |
| 02 | Marketing website (timeboxed) |
| 03 | Core application and inventory workspace |
| 04 | Version control and merge engine |
| 05 | PDF, QR, scanning, computer vision |
| 06 | Conflict resolution, audit history, offline functionality |
| 07 | Testing, accessibility, documentation, deployment |
| 08 | Marketing and launch assets |
| 09 | Kiroween submission |

Each phase gets its own spec under `.kiro/specs/<phase-name>/`. Do not write specs for future phases ahead of time.
