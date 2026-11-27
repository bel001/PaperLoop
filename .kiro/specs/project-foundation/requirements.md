# Requirements Document: Project Foundation (Phase 00)

Status: **Approved** (revision 3). Revision 2 added owner decisions D1–D4 and dependency verification. Revision 3 adds the bilingual Git workflow and internationalization foundations (D5–D6, Requirements 11–12). These supersede the earlier English-only conventions for commit descriptions and user-facing content.

## Introduction

Phase 00 establishes the PaperLoop repository as a pnpm workspace monorepo with two independently buildable applications (`apps/landing` and `apps/web`), shared TypeScript configuration, documented package boundaries, supporting directories, and accurate setup documentation. It delivers no product features. Its output is a verified foundation that later phases build on.

### Workspace state observed before this phase

- Existing Git repository on branch `main`, tracking `origin` at `https://github.com/bel001/PaperLoop.git`, one commit (`78cbaf1 Initial commit`), clean working tree.
- Existing files: `README.md` (contains only `# PaperLoop`). No LICENSE, no `.gitignore`, no `package.json`.
- Git reports "dubious ownership" because `.git` is owned by a different Windows account. Read-only inspection worked with a per-command `-c safe.directory=...` flag. Global config was not changed.
- Node.js v24.20.0, npm 11.19.0, Corepack 0.35.0. pnpm is not installed globally.

### Approved owner decisions

| # | Decision |
| --- | --- |
| D1 | License: MIT. |
| D2 | pnpm runs through Corepack (`corepack pnpm ...`) with no global installation, no administrator privileges, and no system-wide configuration changes. The exact version is pinned in `packageManager`. |
| D3 | Git commands use the per-command `git -c safe.directory=<repo path> ...` parameter, only after confirming the repository identity. Global Git config, Windows ownership, and filesystem permissions stay unchanged. |
| D4 | TypeScript 6.0.3, conditional on compatibility with every selected dependency. The TypeScript 7 incompatibility is recorded in an ADR. |
| D5 | Commits follow Conventional Commits 1.0.0 with an English subject and equivalent EN and ES bodies, as defined in `.kiro/steering/git-workflow.md`. No commit or push without explicit owner approval. |
| D6 | PaperLoop is bilingual (English default, Spanish fully supported), as defined in `.kiro/steering/localization.md`. Phase 00 documents the strategy and creates bilingual README and user-doc directories. The localization system itself is built in Phase 02 (landing) and Phase 03 (app). |

### Out of scope

The final landing page, dashboard, inventory model, merge engine, PDF/QR generation, scanner, computer vision, design system, CI/CD deployment, promotional content, creation of the `packages/*` workspaces, the localization system (Astro i18n routing, translation libraries, locale files, language selectors), localized marketing materials, commit-linting tools, and installation of optional development tools (Context7, Playwright MCP, Figma, Google Stitch, image generators, Lucide).

## Glossary

- **Workspace root**: the repository root directory containing `pnpm-workspace.yaml`.
- **App workspace**: a pnpm workspace package under `apps/`.
- **Stable release**: a version without a prerelease identifier (`-alpha`, `-beta`, `-rc`, `-canary`, `-next`, `-dev`, `-experimental`) that is the `latest` dist-tag or an earlier non-prerelease version of the same package.
- **Validation suite**: the root `validate` script described in Requirement 7.

## Requirements

### Requirement 1: pnpm monorepo configuration

**User Story:** As a contributor, I want a single pnpm workspace with a pinned package manager, so that every clone installs the same dependency graph.

#### Acceptance Criteria

1. THE workspace root SHALL contain a `package.json` with `"private": true`, `"type": "module"`, a `packageManager` field set to an exact pnpm version (`pnpm@<major>.<minor>.<patch>`), and an `engines.node` range that includes the installed Node.js v24.20.0.
2. THE workspace root SHALL contain a `pnpm-workspace.yaml` whose `packages` list includes `apps/*` and `packages/*`.
3. WHEN `corepack pnpm install` runs at the workspace root on a clean clone, THE installation SHALL exit with code 0.
4. WHEN `corepack pnpm install --frozen-lockfile` runs after the initial install, THE installation SHALL exit with code 0 without modifying `pnpm-lock.yaml`.
5. THE repository SHALL contain exactly one lockfile, `pnpm-lock.yaml`, at the workspace root, and no `package-lock.json`, `yarn.lock`, or nested `pnpm-lock.yaml`.
6. THE workspace SHALL NOT install dependencies that no Phase 00 file imports or no Phase 00 script invokes.
7. THE setup SHALL NOT require a global pnpm installation, administrator privileges, or changes to system-wide configuration.
8. THE root scripts SHALL work regardless of how pnpm was launched (Corepack or a standalone pnpm), without relying on a `pnpm` executable on `PATH`.

### Requirement 2: Dependency verification

**User Story:** As a maintainer, I want every direct dependency verified before installation, so that the foundation uses stable, mutually compatible releases.

#### Acceptance Criteria

1. BEFORE installing dependencies, THE implementer SHALL verify each direct dependency version against the official npm registry (`https://registry.npmjs.org`), recording its `latest` dist-tag, publish date, `engines.node`, peer dependencies, and license.
2. THE workspace SHALL use only stable releases for direct dependencies and for the pinned pnpm version.
3. IF a selected version is unpublished or prerelease-only, THEN THE implementer SHALL select the newest compatible stable version and record the reason.
4. THE design SHALL include a compatibility matrix covering Astro, Vite, Tailwind CSS, `@tailwindcss/vite`, React, React DOM, `@vitejs/plugin-react`, TypeScript, and `@astrojs/check`, showing that each declared peer range is satisfied.
5. THE workspace SHALL keep Node.js 24 unless a verified compatibility or security issue requires a change.
6. THE installation SHALL keep pnpm's default supply-chain protections enabled (`strictDepBuilds`, `minimumReleaseAge`). Any dependency build script SHALL be explicitly reviewed and listed in `allowBuilds`. Installation flags that skip these checks SHALL NOT be used.
7. WHEN `corepack pnpm install` reports peer dependency warnings or ignored builds, THE report SHALL list them, and each SHALL be resolved or justified.
8. WHEN `corepack pnpm audit --prod` runs after installation, THE report SHALL include its result.

### Requirement 3: Marketing site scaffold (`apps/landing`)

**User Story:** As a contributor, I want a minimal Astro app in `apps/landing`, so that the marketing site can be developed and deployed independently in Phase 02.

#### Acceptance Criteria

1. THE `apps/landing` workspace SHALL be named `@paperloop/landing` and use Astro, TypeScript, and Tailwind CSS.
2. THE `apps/landing` workspace SHALL define `dev`, `build`, `preview`, and `typecheck` scripts.
3. WHEN the landing build runs, THE build SHALL exit with code 0 and write static output to `apps/landing/dist/`.
4. WHEN the landing dev server runs, THE server SHALL serve a placeholder page that returns HTTP 200 and contains the text "PaperLoop".
5. WHEN the landing type check runs, THE check SHALL report 0 errors.
6. THE placeholder page SHALL apply at least one Electric Ink color token through Tailwind to prove the styling pipeline works, and SHALL NOT implement final landing page content.
7. THE `apps/landing` workspace SHALL NOT include React or `@astrojs/react` in Phase 00, because no island requires it yet.
8. WHEN landing commands run through the root scripts, THE Astro CLI telemetry SHALL be disabled.
9. THE placeholder page SHALL declare `<html lang="en">` and SHALL NOT add Astro i18n configuration or a `/es/` route in Phase 00.

### Requirement 4: Application scaffold (`apps/web`)

**User Story:** As a contributor, I want a minimal React + Vite app in `apps/web`, so that the offline-first product can be built in Phase 03 on a verified base.

#### Acceptance Criteria

1. THE `apps/web` workspace SHALL be named `@paperloop/web` and use React, Vite, and TypeScript.
2. THE `apps/web` workspace SHALL define `dev`, `build`, `preview`, and `typecheck` scripts.
3. WHEN the web build runs, THE build SHALL exit with code 0 and write output to `apps/web/dist/`.
4. WHEN the web dev server runs, THE server SHALL serve a page that returns HTTP 200 and renders a placeholder containing the text "PaperLoop".
5. WHEN the web type check runs, THE check SHALL report 0 errors.
6. THE `apps/web` workspace SHALL NOT include IndexedDB libraries, PWA plugins, routing, or state management libraries in Phase 00. These are added in the phases that use them (Phase 03 and Phase 06).
7. THE `apps/landing` and `apps/web` workspaces SHALL NOT import from each other.
8. THE built `apps/web` output SHALL NOT request any external origin at runtime.
9. THE `apps/web` `index.html` SHALL declare `<html lang="en">`. THE workspace SHALL NOT install localization libraries in Phase 00.

### Requirement 5: Shared TypeScript configuration

**User Story:** As a contributor, I want one strict TypeScript baseline, so that all workspaces follow the same compiler rules.

#### Acceptance Criteria

1. THE workspace root SHALL contain a `tsconfig.base.json` with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, and `verbatimModuleSyntax` set to `true`.
2. THE `apps/web` TypeScript configuration SHALL extend `tsconfig.base.json`.
3. THE `apps/landing` TypeScript configuration SHALL extend Astro's `strictest` preset and SHALL enable the five flags listed in criterion 1.
4. THE workspace SHALL use TypeScript 6.0.3, with the version declared once (in the pnpm catalog) and referenced by every workspace that needs it.
5. THE repository SHALL contain `docs/decisions/0001-typescript-6.md` explaining why TypeScript 7 is not used and the condition for revisiting it.

### Requirement 6: Planned package boundaries, directories, and optional tooling

**User Story:** As a contributor, I want the planned packages, supporting directories, and optional tools documented, so that future phases add code in the right place without installing anything early.

#### Acceptance Criteria

1. THE repository SHALL contain `packages/README.md` describing `brand`, `ui`, `core`, `documents`, and `vision`, including each package's responsibility, allowed dependencies, and the phase that creates it.
2. THE repository SHALL NOT contain any `packages/*/package.json` at the end of Phase 00.
3. THE repository SHALL contain the directories `marketing/`, `docs/`, and `.github/`, each with a file that states its purpose: `marketing/README.md`, `docs/README.md`, and `.github/ABOUT.md`. (`.github/README.md` is not used because GitHub would display it instead of the root `README.md`.)
4. THE `docs/` directory SHALL contain `docs/architecture.md` describing the monorepo layout and dependency rules, and `docs/kiro-usage.md` recording the actual Kiro artifacts and sessions of Phase 00.
5. THE repository SHALL contain `docs/tooling.md` listing Context7, Playwright MCP, Figma, Google Stitch, external image-generation tools, Lucide, and original SVG assets as optional future integrations, each marked "not installed", with its intended use and the rule that none is a runtime dependency of PaperLoop.
6. THE Phase 00 implementation SHALL NOT install or configure any of the tools listed in criterion 5.
7. Documentation SHALL label every capability as either "implemented" or "planned", and SHALL NOT describe planned features as available.

### Requirement 7: Root scripts and validation

**User Story:** As a contributor, I want root scripts that run each app and validate the whole workspace, so that I can verify the foundation with one command.

#### Acceptance Criteria

1. THE root `package.json` SHALL define `dev:landing`, `dev:web`, `build:landing`, `build:web`, `build`, `typecheck`, and `validate` scripts.
2. WHEN `corepack pnpm build` runs, THE script SHALL build both apps and exit with code 0.
3. WHEN `corepack pnpm typecheck` runs, THE script SHALL type-check both apps and exit with code 0.
4. WHEN `corepack pnpm validate` runs, THE script SHALL run type checking and both builds, and SHALL exit with a non-zero code if any step fails.
5. THE `build:landing` and `build:web` scripts SHALL each build only their own app, so that one app builds even when the other is broken.

### Requirement 8: Git hygiene, security, and repository safety

**User Story:** As a maintainer, I want a clean, safe repository, so that it can be made public for Kiroween without leaking data.

#### Acceptance Criteria

1. THE workspace root SHALL contain a `.gitignore` that ignores `node_modules/`, build output (`dist/`, `.astro/`), environment files (`.env`, `.env.*` except `.env.example`), logs, caches, temporary files, and OS/editor artifacts.
2. THE `.gitignore` SHALL ignore `.kiro/settings/mcp.json` (machine-specific MCP configuration that can contain credentials) and SHALL NOT ignore `.kiro/`, `.kiro/steering/`, `.kiro/specs/`, or `.kiro/hooks/`.
3. WHEN `git check-ignore -v` runs against every file under `.kiro/steering/` and `.kiro/specs/`, THE command SHALL report no matches (exit code 1).
4. WHEN searching the repository (excluding `.git` and `node_modules`) for nested `.git` entries and `.gitmodules`, THE search SHALL return no results.
5. THE repository SHALL contain an MIT `LICENSE` file at the root with the copyright holder and year.
6. THE repository SHALL contain `THIRD_PARTY_NOTICES.md` listing every direct dependency introduced in Phase 00 with its license, and stating the attribution rules for future fonts, icons, and images.
7. WHEN tracked and staged files are scanned for secret patterns (private keys, `AKIA` keys, `ghp_`/`github_pat_` tokens, `api_key=`, `secret=`, `password=`, bearer tokens), THE scan SHALL return no real credentials.
8. WHEN tracked and staged files are scanned for private machine paths (`C:\Users\`, `/Users/`, `/home/`), THE scan SHALL return no matches outside documentation that explains the scan itself.
9. THE existing `README.md` and `.git/config` (including the `origin` remote) SHALL be preserved. README content SHALL be extended, not discarded.
10. THE implementation SHALL NOT commit, push, force-push, rewrite history, create remotes, deploy, or change global Git or system configuration without explicit owner approval.

### Requirement 9: Accurate bilingual README

**User Story:** As a new contributor or hackathon judge, I want a README in English or Spanish with correct instructions, so that I can run the project from a clean clone.

#### Acceptance Criteria

1. THE README SHALL state the product name, both taglines, a short description, and the Phase 00 status.
2. THE README SHALL list prerequisites with the versions used (Node.js range, pinned pnpm version) and explain how to run pnpm through Corepack, with a note for environments where Corepack is unavailable.
3. THE README SHALL document install, dev, build, typecheck, and validate commands, and each documented command SHALL match a script that exists in a `package.json`.
4. THE README SHALL describe the repository layout and link to `.kiro/steering/`, `.kiro/specs/`, `docs/`, `LICENSE`, and `THIRD_PARTY_NOTICES.md`.
5. THE README SHALL NOT claim features, test results, deployments, or URLs that do not exist yet.
6. THE repository SHALL contain `README.md` (English, primary) and `README.es.md` (Spanish). Each SHALL start with a visible language link to the other (`English | Español`).
7. THE two README files SHALL contain the same sections in the same order, the same commands, the same versions, and the same capability and status claims. Both SHALL keep the product name "PaperLoop" and the approved English taglines. `README.es.md` SHALL add a Spanish rendering of the taglines below them.

### Requirement 10: Verified completion report

**User Story:** As the project owner, I want a report based on executed commands, so that I can trust the phase status.

#### Acceptance Criteria

1. WHEN implementation finishes, THE report SHALL include the actual output (or relevant excerpt) and exit status of: frozen-lockfile install, `pnpm audit --prod`, `typecheck`, `build:landing`, `build:web`, both dev server checks, the `.kiro` ignore check, the nested-Git check, the lockfile check, the secret scan, and the private-path scan.
2. IF any check fails or cannot be executed, THEN THE report SHALL state the failure and its cause, and the related task SHALL remain unchecked.
3. THE report SHALL propose bilingual Conventional Commit messages (Requirement 12) and SHALL NOT create commits unless the owner approves.
4. THE `docs/kiro-usage.md` entry for Phase 00 SHALL describe only steps that actually occurred.

### Requirement 11: Internationalization foundations

**User Story:** As a maintainer, I want the bilingual strategy defined before any UI exists, so that later phases build English and Spanish support without retrofitting hardcoded text.

#### Acceptance Criteria

1. THE repository SHALL contain `.kiro/steering/localization.md` with `inclusion: always` frontmatter, defining supported locales (`en` default, `es`), the language rule for each artifact type, implementation rules, and the EN/ES terminology glossary.
2. THE repository SHALL contain `docs/i18n.md` (English, technical) describing the planned translation architecture for `apps/landing` and `apps/web`, the library decision criteria, locale file layout, key naming convention, `Intl` usage, offline bundling, preference storage, printable-document language rules, and the localization test plan.
3. THE repository SHALL contain `docs/en/README.md` and `docs/es/README.md` as equivalent indexes for future user documentation, each linking to the other language.
4. THE glossary SHALL include at least: Workspace / Espacio de trabajo, Revision / Revisión, Branch / Rama, Merge / Conciliación, Merge conflict / Conflicto de conciliación, Audit history / Historial de auditoría, Scan document / Escanear documento.
5. THE documentation SHALL state that internal identifiers, storage schemas, event types, document IDs, QR payloads, and domain logic are language-independent, and that "PaperLoop" is never translated.
6. THE Phase 00 implementation SHALL NOT install localization dependencies or implement language routing, selectors, or locale files.

### Requirement 12: Bilingual Git workflow

**User Story:** As the project owner, I want every commit to follow one documented bilingual convention, so that the history is clear to English- and Spanish-speaking reviewers.

#### Acceptance Criteria

1. THE repository SHALL contain `.kiro/steering/git-workflow.md` with `inclusion: always` frontmatter, defining the allowed Conventional Commit types and scopes, the bilingual message format, and the approval rules.
2. EVERY commit proposed during Phase 00 SHALL have a subject in English of at most 72 characters in the form `type(scope): description`, using an allowed type and scope.
3. EVERY proposed commit body SHALL contain an `EN:` section and an `ES:` section with equivalent information.
4. EVERY commit proposal SHALL list the affected files and the validation results that were actually executed for that change.
5. THE implementer SHALL review the staged diff and run the secret and private-path scans before each commit proposal.
6. THE implementer SHALL create a commit only after explicit owner approval for that commit, using `git commit -F <message file>` with UTF-8 encoding, and SHALL NOT push without separate approval.
7. THE repository SHALL contain `CONTRIBUTING.md` (English, technical) that links to the steering file and includes at least two complete bilingual example messages, one of them showing the `BREAKING CHANGE` footer.
