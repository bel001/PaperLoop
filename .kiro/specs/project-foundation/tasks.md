# Implementation Plan: Project Foundation (Phase 00)

Implements `requirements.md` (revision 3) and `design.md` (revision 2). Mark a task `[x]` only after its verification step has run successfully.

- [x] 1. Initialize workspace configuration
  - Create root `package.json` (private, ESM, `packageManager: pnpm@12.23.0`, `engines.node >=24.0.0`, root scripts from design §4).
  - Create `pnpm-workspace.yaml` (`apps/*`, `packages/*`, catalog `typescript: 6.0.3`, `savePrefix: ''`, `allowBuilds: {}`), `.nvmrc` (`24`), `.gitattributes`.
  - Verify: `corepack pnpm --version` prints `12.23.0` from the repo root.
  - _Requirements: 1.1, 1.2, 1.7, 2.6_

- [x] 2. Configure repository security
  - Create `.gitignore` per design §7, including `.kiro/settings/mcp.json`, without ignoring `.kiro/` content.
  - Verify: `git check-ignore -v` on every `.kiro` steering/spec file exits 1.
  - _Requirements: 8.1, 8.2, 8.3_

- [x] 3. Implement and verify the package manager helper
  - [x] 3.1 Create `scripts/pnpm.mjs`: spawn `npm_execpath` without a shell (via `process.execPath` for JS entry points), forward args, inherit stdio, set `ASTRO_TELEMETRY_DISABLED=1`, propagate exit codes and signals, report spawn errors, fail clearly when `npm_execpath` is missing.
    - _Requirements: 1.8, 3.8_
  - [x] 3.2 Verify the helper: works under Corepack; works with a direct pnpm entry point (JS path); forwards arguments containing spaces; propagates a non-zero exit code; reports a missing executable; fails clearly without `npm_execpath`.
    - _Requirements: 1.8, 7.4_

- [x] 4. Create the shared TypeScript baseline
  - Create `tsconfig.base.json` per design §6.
  - _Requirements: 5.1, 5.4_

- [x] 5. Scaffold `apps/landing`
  - `package.json` (`@paperloop/landing`, exact versions: astro 7.4.13, @astrojs/check 0.9.12, tailwindcss 4.3.5, @tailwindcss/vite 4.3.5, `typescript: catalog:`), scripts `dev`, `build`, `preview`, `typecheck`.
  - `astro.config.mjs` (static output, Tailwind Vite plugin), `tsconfig.json` (extends Astro strictest + base), `src/styles/global.css` (Tailwind import, placeholder Electric Ink tokens), `src/pages/index.astro` (`<html lang="en">`, text "PaperLoop").
  - _Requirements: 3.1, 3.2, 3.6, 3.7, 3.9, 5.3_

- [x] 6. Scaffold `apps/web`
  - `package.json` (`@paperloop/web`, exact versions: react/react-dom 19.3.1, vite 8.4.0, @vitejs/plugin-react 6.3.0, @types/react 19.3.3, @types/react-dom 19.3.0, @types/node 24.19.4, `typescript: catalog:`), scripts `dev`, `build`, `preview`, `typecheck`.
  - `index.html` (`<html lang="en">`, `<title>PaperLoop</title>`), `vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `src/main.tsx`, `src/App.tsx`, `src/index.css`.
  - _Requirements: 4.1, 4.2, 4.6, 4.7, 4.9, 5.2_

- [x] 7. Install dependencies and review the result
  - Run `corepack pnpm install`; review peer warnings and ignored builds; resolve or justify each (no protection bypass).
  - Run `corepack pnpm install --frozen-lockfile` and confirm the lockfile is unchanged.
  - Run `corepack pnpm audit --prod`.
  - Record the installed versions and the transitive prerelease chain.
  - _Requirements: 1.3, 1.4, 1.5, 1.6, 2.1–2.8_

- [x] 8. Validate each application independently
  - [x] 8.1 `corepack pnpm typecheck` reports 0 errors in both apps. _Requirements: 3.5, 4.5, 7.3_
  - [x] 8.2 `corepack pnpm build:landing` and `corepack pnpm build:web` each succeed and write `dist/index.html`. _Requirements: 3.3, 4.3, 7.5_
  - [x] 8.3 `corepack pnpm validate` succeeds; a deliberately broken check makes it exit non-zero (temporary change, reverted). _Requirements: 7.2, 7.4_
  - [x] 8.4 Both dev servers return HTTP 200 (landing :4321 with "PaperLoop", web :5173). _Requirements: 3.4, 4.4_
  - [x] 8.5 Built output has `lang="en"` and no external runtime origins. _Requirements: 3.9, 4.8, 4.9_

- [x] 9. Write architecture and engineering documentation
  - `packages/README.md`, `marketing/README.md`, `.github/ABOUT.md`, `docs/README.md`, `docs/architecture.md`, `docs/tooling.md`, `docs/i18n.md`.
  - `docs/decisions/0001-typescript-6.md`, `docs/decisions/0002-pnpm-via-corepack.md` (includes helper purpose and transitive prerelease note).
  - _Requirements: 5.5, 6.1–6.7, 11.2, 11.5_

- [x] 10. Write bilingual user-facing documentation
  - `README.md` and `README.es.md` with language links, identical sections, commands, and status.
  - `docs/en/README.md`, `docs/es/README.md`.
  - `CONTRIBUTING.md` with the bilingual commit format and examples.
  - _Requirements: 9.1–9.7, 11.3, 12.7_

- [x] 11. Add licensing
  - `LICENSE` (standard MIT, `Copyright (c) 2026 bel001`), `THIRD_PARTY_NOTICES.md` (direct dependencies, licenses, obligations, transitive prerelease note, rules for future fonts/icons/images).
  - _Requirements: 8.5, 8.6_

- [x] 12. Record Kiro usage
  - `docs/kiro-usage.md` with the steering, spec, and implementation steps that actually happened in Phase 00.
  - _Requirements: 6.4, 10.4_

- [x] 13. Final Phase 00 compliance verification
  - Single lockfile, no nested Git, no `packages/*/package.json`, `.kiro` not ignored, secret scan, private-path scan, README parity and command check, no i18n or future dependencies, `git remote -v` unchanged.
  - Prepare the completion report and bilingual commit proposals (V20 format check).
  - _Requirements: 1.5, 6.2, 8.3–8.10, 9.3, 9.7, 10.1–10.3, 12.2–12.5_
