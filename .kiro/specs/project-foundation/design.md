# Design Document: Project Foundation (Phase 00)

Status: **Draft for review** (revision 2). Implements `requirements.md` revision 3. Revision 2 adds §13 (internationalization strategy) and §14 (bilingual Git workflow and Phase 00 commit plan).

## Overview

Phase 00 creates a pnpm workspace with two independent applications and the documentation needed to grow the product in later phases. The design favors the smallest setup that satisfies the requirements: two apps, one shared TypeScript baseline, one zero-dependency helper script, and documentation. No shared package is created yet.

Registry data in this document was collected from `https://registry.npmjs.org` on 2026-11-27 (UTC) with `npm view`.

## 1. Monorepo architecture

```mermaid
graph TD
  root["Workspace root<br/>package.json · pnpm-workspace.yaml · pnpm-lock.yaml · tsconfig.base.json"]
  landing["apps/landing<br/>@paperloop/landing<br/>Astro + Tailwind"]
  web["apps/web<br/>@paperloop/web<br/>React + Vite"]
  pkgs["packages/ (documented only)<br/>brand · ui · core · documents · vision"]
  root --> landing
  root --> web
  root -.planned.-> pkgs
  landing -.future workspace:* deps.-> pkgs
  web -.future workspace:* deps.-> pkgs
```

- The workspace root orchestrates only. It holds no application code and only the dev tooling that the whole workspace shares (none in Phase 00 beyond the pnpm catalog).
- Each app owns its dependencies, config, scripts, and `dist/` output.
- Apps never import from each other. Shared code will move into `packages/*` and be consumed through `workspace:*` dependencies, starting in Phase 01 (`packages/brand`).

## 2. Repository structure (end of Phase 00)

```
paperloop/
├── .github/
│   └── ABOUT.md                  # Purpose; CI/CD deferred to Phase 07 (README.md here would replace the root README on GitHub)
├── .kiro/
│   ├── specs/project-foundation/ # requirements.md, design.md, tasks.md
│   └── steering/                 # product, tech, structure, brand, testing, hackathon,
│                                 # git-workflow, localization
├── apps/
│   ├── landing/
│   │   ├── astro.config.mjs
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── pages/index.astro # Placeholder page
│   │       └── styles/global.css # Tailwind import + placeholder color tokens
│   └── web/
│       ├── index.html
│       ├── package.json
│       ├── tsconfig.json         # App code (src/)
│       ├── tsconfig.node.json    # vite.config.ts
│       ├── vite.config.ts
│       └── src/
│           ├── main.tsx
│           ├── App.tsx           # Placeholder component
│           └── index.css
├── docs/
│   ├── README.md
│   ├── architecture.md
│   ├── i18n.md                   # Translation strategy (technical, English)
│   ├── kiro-usage.md
│   ├── tooling.md                # Optional future integrations (not installed)
│   ├── en/README.md              # English user-docs index (content from Phase 03+)
│   ├── es/README.md              # Spanish user-docs index

│   └── decisions/
│       ├── 0001-typescript-6.md
│       └── 0002-pnpm-via-corepack.md
├── marketing/
│   └── README.md
├── packages/
│   └── README.md                 # Planned packages, no package.json files
├── scripts/
│   └── pnpm.mjs                  # Re-invokes the running pnpm (see §4)
├── .gitattributes
├── .gitignore
├── .nvmrc                        # 24
├── CONTRIBUTING.md               # Setup, commit convention, bilingual examples
├── LICENSE                       # MIT
├── README.md                     # English, extended from the existing file
├── README.es.md                  # Spanish mirror
├── THIRD_PARTY_NOTICES.md
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

## 3. Dependency compatibility matrix

### Selected versions (all verified as stable `latest` dist-tags)

| Package | Version | Published (UTC) | `engines.node` | License | Used by |
| --- | --- | --- | --- | --- | --- |
| pnpm | 12.23.0 | 2026-11-22 | `>=18` | MIT | root `packageManager` |
| astro | 7.4.13 | 2026-11-18 | `>=22.23.4` | MIT | landing |
| @astrojs/check | 0.9.12 | 2026-10-21 | none | MIT | landing (dev) |
| tailwindcss | 4.3.5 | 2026-11-06 | none | MIT | landing |
| @tailwindcss/vite | 4.3.5 | 2026-11-06 | none | MIT | landing |
| vite | 8.4.0 | 2026-11-26 | `^20.19.0 \|\| >=22.12.0` | MIT | web (dev) |
| @vitejs/plugin-react | 6.3.0 | 2026-11-09 | `^20.19.0 \|\| >=22.12.0` | MIT | web (dev) |
| react | 19.3.1 | 2026-10-14 | `>=0.10.0` | MIT | web |
| react-dom | 19.3.1 | 2026-10-14 | none | MIT | web |
| @types/react | 19.3.3 | `latest`, also tagged `ts6.0` | none | MIT | web (dev) |
| @types/react-dom | 19.3.0 | `latest`, also tagged `ts6.0` | none | MIT | web (dev) |
| @types/node | 24.19.4 | newest 24.x | none | MIT | web (dev, `vite.config.ts`) |
| typescript | **6.0.3** | 2026-04-16 | `>=16.20.0` | Apache-2.0 | both (dev, via catalog) |

Vite 8.4.0 check: it is a published stable release and the current `latest` dist-tag. `8.4.0-beta.2` exists separately under the `beta` tag and will not be used. The release was about 34 hours old at verification time, which passes pnpm's default 24-hour `minimumReleaseAge`.

Node.js 24.20.0 satisfies every `engines.node` range above, including Astro's `>=22.23.4`. No change to Node.js is required.

### Peer dependency verification

| Package | Declared peer | Selected version | Result |
| --- | --- | --- | --- |
| @astrojs/check 0.9.12 | `typescript ^5.0.0 \|\| ^6.0.0` | 6.0.3 | OK (7.0.2 would fail) |
| @astrojs/language-server (via check) | `prettier`, `prettier-plugin-astro` (both optional) | not installed | OK |
| astro 7.4.13 | dependency `vite ^8.3.8` | 8.4.0 | OK, single Vite copy expected |
| @tailwindcss/vite 4.3.5 | `vite ^5.2.0 \|\| ^6 \|\| ^7 \|\| ^8` | 8.4.0 (through Astro) | OK |
| @vitejs/plugin-react 6.3.0 | `vite ^8.0.0` | 8.4.0 | OK |
| @vitejs/plugin-react 6.3.0 | `oxc-transform-react`, `@rolldown/plugin-babel`, `babel-plugin-react-compiler` (all optional) | not installed | OK |
| @types/react-dom 19.3.0 | `@types/react ^19.3.0` | 19.3.3 | OK |
| react-dom 19.3.1 | `react ^19.3.1` (same release) | 19.3.1 | OK |

Not used in Phase 00: `@astrojs/react` (no islands needed yet), `vite-plugin-pwa` and `vitest` (Phase 03/06).

### Native and install-script dependencies

`sharp` (Astro optional dependency), `@tailwindcss/oxide`, `lightningcss`, `rolldown`, and `@astrojs/compiler-rs` declare no `preinstall`, `install`, or `postinstall` scripts in their published manifests. They ship prebuilt platform binaries as optional packages. The expected `allowBuilds` list is therefore empty. If pnpm reports `ERR_PNPM_IGNORED_BUILDS`, installation stops. The implementer then reviews each reported script and records `true` or `false` in `allowBuilds` together with the reason. Checks are never disabled to get past the error.

### Known transitive prerelease

`astro@7.4.13` depends on `get-tsconfig@5.0.0-beta.6` with an exact pin. The stable-only rule applies to direct dependencies, so this transitive dependency is accepted. It is outside our control and will be listed in the completion report.

## 4. Package manager configuration

### Root `package.json`

```json
{
  "name": "paperloop",
  "private": true,
  "type": "module",
  "license": "MIT",
  "packageManager": "pnpm@12.23.0",
  "engines": { "node": ">=24.0.0" },
  "scripts": {
    "dev:landing": "node scripts/pnpm.mjs --filter @paperloop/landing dev",
    "dev:web": "node scripts/pnpm.mjs --filter @paperloop/web dev",
    "build:landing": "node scripts/pnpm.mjs --filter @paperloop/landing build",
    "build:web": "node scripts/pnpm.mjs --filter @paperloop/web build",
    "build": "node scripts/pnpm.mjs --recursive build",
    "typecheck": "node scripts/pnpm.mjs --recursive typecheck",
    "validate": "node scripts/pnpm.mjs typecheck && node scripts/pnpm.mjs build"
  }
}
```

### `pnpm-workspace.yaml`

```yaml
packages:
  - apps/*
  - packages/*

catalog:
  typescript: 6.0.3

savePrefix: ''          # exact versions in package.json
allowBuilds: {}         # filled only after reviewing a reported build script
# strictDepBuilds and minimumReleaseAge keep their secure defaults
```

### Why `scripts/pnpm.mjs` exists

Verified on this machine: when pnpm runs through Corepack without `corepack enable`, `pnpm` is not on `PATH`. A root script such as `"build": "pnpm -r build"` then fails with "`pnpm` no se reconoce como un comando". Writing `corepack pnpm` inside scripts would fix it locally, but it breaks for anyone using a standalone pnpm on Node.js 25 or newer, which no longer ship Corepack.

pnpm sets `npm_execpath` to its own executable for every script it runs. This was verified to point at `...\corepack\v1\pnpm\12.23.0\pnpm-native.exe`. `scripts/pnpm.mjs` (about 20 lines, no dependencies) re-invokes that same executable:

- It spawns `npm_execpath` directly. If the path ends in `.js`, `.cjs`, or `.mjs`, it runs the path with `process.execPath` instead.
- It forwards arguments and exit codes, and inherits stdio.
- It sets `ASTRO_TELEMETRY_DISABLED=1` in the child environment (Requirement 3.8).
- If `npm_execpath` is missing, it prints how to run the scripts through `corepack pnpm` and exits with code 1.

### Developer commands

```powershell
corepack pnpm install          # first install (downloads pnpm 12.23.0 to the user cache)
corepack pnpm dev:web          # or dev:landing
corepack pnpm validate
```

If `pnpm` is already on `PATH` (for example, a standalone install), the `corepack` prefix can be dropped. The README documents both options. It also mentions the optional `corepack enable pnpm --install-directory <user dir>` for contributors who want a plain `pnpm` command, without making it a requirement.

## 5. Independent application build strategy

| Aspect | `apps/landing` | `apps/web` |
| --- | --- | --- |
| Package name | `@paperloop/landing` | `@paperloop/web` |
| Framework | Astro 7 (static output) | React 19 + Vite 8 (SPA) |
| Styling in Phase 00 | Tailwind 4 through `@tailwindcss/vite`, with placeholder `@theme` colors | Plain CSS with placeholder custom properties |
| `dev` | `astro dev --port 4321` | `vite --port 5173 --strictPort` |
| `build` | `astro build` → `dist/` | `vite build` → `dist/` |
| `preview` | `astro preview` | `vite preview` |
| `typecheck` | `astro check` | `tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.node.json` |
| Runtime external requests | None (no web fonts or CDN in Phase 00) | None |

The two apps share nothing at runtime. A broken landing build cannot affect `build:web`, and the reverse also holds. Fonts are not loaded in Phase 00. Phase 01 self-hosts Space Grotesk, Inter, and JetBrains Mono through `packages/brand`.

Both placeholders declare `<html lang="en">` and keep their few visible strings in one place per app (`src/pages/index.astro`, `src/App.tsx`). No i18n routing or library is added in Phase 00. Phases 02 and 03 replace these strings with translation keys (§13).

The placeholder color values are copied from `brand.md`. Copying them is a deliberate, temporary duplication. Phase 01 replaces both copies with `packages/brand` tokens.

## 6. TypeScript configuration

### `tsconfig.base.json` (root)

```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "verbatimModuleSyntax": true,
    "noFallthroughCasesInSwitch": true,
    "target": "ES2023",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "isolatedModules": true,
    "skipLibCheck": true,
    "noEmit": true
  }
}
```

The base file contains only language and strictness rules. It sets no `jsx`, `lib`, or `types`, so each app chooses those for its own environment.

- **`apps/web/tsconfig.json`**: extends the base and adds `"jsx": "react-jsx"`, `"lib": ["ES2023", "DOM", "DOM.Iterable"]`, `"types": ["vite/client"]`, and `"include": ["src"]`.
- **`apps/web/tsconfig.node.json`**: extends the base and adds `"lib": ["ES2023"]`, `"types": ["node"]`, and `"include": ["vite.config.ts"]`.
- **`apps/landing/tsconfig.json`**: `"extends": ["astro/tsconfigs/strictest", "../../tsconfig.base.json"]`. TypeScript 5+ supports `extends` arrays, and later entries override earlier ones. It includes `.astro/types.d.ts` and `**/*`, and excludes `dist`.

`types` is always set explicitly so that the configuration does not depend on TypeScript 6's changed default for `types`. Deprecated options (`baseUrl`, `moduleResolution: node`/`node10`, `esModuleInterop: false`, ES5 targets) are not used.

TypeScript version: `typescript: catalog:` appears in both apps. The version is defined once, in `pnpm-workspace.yaml`.

## 7. Git and security strategy

### Repository identity check (before any Git command)

Run once per session:

```powershell
$repo = (Get-Location).Path -replace '\\', '/'   # run from the repository root
git -c safe.directory=$repo -C $repo remote get-url origin   # expect https://github.com/bel001/PaperLoop.git
git -c safe.directory=$repo -C $repo rev-list --max-parents=0 HEAD   # expect root commit 78cbaf1...
```

Git commands use `-c safe.directory=$repo` only after both values match. Global config, ownership, and ACLs are never changed.

### `.gitignore` (key entries)

```
node_modules/
dist/
.astro/
*.log
.pnpm-debug.log*
.env
.env.*
!.env.example
.cache/
.tmp/
coverage/
.DS_Store
Thumbs.db
.vscode/*
!.vscode/extensions.json
.idea/
# Machine-specific Kiro MCP config may contain credentials
.kiro/settings/mcp.json
```

`.kiro/` itself, `steering/`, `specs/`, and `hooks/` are never ignored.

### `.gitattributes`

`* text=auto eol=lf` keeps line endings consistent between Windows and Linux CI or hosting.

### Pre-commit checks (run by the implementer, not as Git hooks)

The scans cover tracked files plus untracked files that are not ignored (`git ls-files --cached --others --exclude-standard`). They use `Select-String` with these patterns:

- Secrets: `-----BEGIN [A-Z ]*PRIVATE KEY-----`, `AKIA[0-9A-Z]{16}`, `gh[pousr]_[A-Za-z0-9]{20,}`, `github_pat_`, `(api[_-]?key|secret|password|token)\s*[:=]\s*['"][^'"]{8,}`, `Bearer\s+[A-Za-z0-9._-]{20,}`.
- Private paths: `C:\\Users\\`, `/Users/`, `/home/`.

The `README` and `docs/` may show placeholder paths such as `<repo path>`, never real ones.

### Supply chain

- `pnpm-lock.yaml` is committed. Verification uses `--frozen-lockfile`.
- `strictDepBuilds` and `minimumReleaseAge` keep their pnpm defaults.
- `corepack pnpm audit --prod` runs once after installation.
- Every direct dependency has an exact version and a license listed in `THIRD_PARTY_NOTICES.md`.

### No automatic Git writes

The implementer never runs `git commit`, `push`, `reset`, `rebase`, or remote changes. It only proposes commit messages.

## 8. Future deployment strategy (documented only, nothing configured now)

| App | Output | Target type | Requirements for the host |
| --- | --- | --- | --- |
| `apps/landing` | Static `dist/` | Any static host (for example Cloudflare Pages, Netlify, GitHub Pages) | Node 24, Corepack or pnpm 12.23.0, base dir `apps/landing` or root filter build |
| `apps/web` | Static SPA `dist/` + service worker (Phase 06) | Static host with HTTPS and SPA fallback to `index.html` | Same as above. HTTPS is mandatory for service workers. Must serve a correct `Content-Type` for `.webmanifest` and WASM (Phase 05). |

- Each app is a separate deployment project with its own build command (`corepack pnpm --filter <name> build`) and output directory. This keeps them independently deployable.
- `.nvmrc` (`24`) lets common hosts select Node.js 24 automatically.
- Phase 07 picks the hosts, adds the deployment config, and adds the CI workflow (`.github/workflows/validate.yml`, running `corepack pnpm install --frozen-lockfile && corepack pnpm validate`). The public app URL required by Kiroween is delivered then.

## 9. Validation commands

Run from the workspace root in PowerShell.

| # | Check | Command | Pass condition |
| --- | --- | --- | --- |
| V1 | Clean install | `corepack pnpm install` | exit 0, no unreviewed builds |
| V2 | Reproducible install | `corepack pnpm install --frozen-lockfile` | exit 0, `git diff --quiet pnpm-lock.yaml` |
| V3 | Audit | `corepack pnpm audit --prod` | result reported (vulnerabilities, if any, listed) |
| V4 | Type check | `corepack pnpm typecheck` | exit 0, 0 errors in both apps |
| V5 | Landing build | `corepack pnpm build:landing` | exit 0, `apps/landing/dist/index.html` exists |
| V6 | Web build | `corepack pnpm build:web` | exit 0, `apps/web/dist/index.html` exists |
| V7 | Full validation | `corepack pnpm validate` | exit 0 |
| V8 | Landing dev | start `dev:landing` in background, `Invoke-WebRequest http://localhost:4321/`, stop server | HTTP 200, body contains "PaperLoop" |
| V9 | Web dev | start `dev:web` in background, `Invoke-WebRequest http://localhost:5173/`, stop server | HTTP 200. React renders client-side, so text is checked in built `dist/assets/*.js` or with the HTML `<title>PaperLoop</title>` |
| V10 | Single lockfile | `Get-ChildItem -Recurse -Force -Include pnpm-lock.yaml,package-lock.json,yarn.lock -Exclude node_modules` (filtered to paths outside `node_modules`) | exactly `./pnpm-lock.yaml` |
| V11 | No nested Git | `Get-ChildItem -Recurse -Force -Filter .git` and `.gitmodules`, excluding root `.git` and `node_modules` | no results |
| V12 | `.kiro` tracked | `git -c safe.directory=$repo check-ignore -v (Get-ChildItem -Recurse -File .kiro).FullName` | exit 1 (nothing ignored) |
| V13 | No packages yet | `Test-Path packages/*/package.json` | `False` |
| V14 | Secret scan | pattern scan from §7 | no matches |
| V15 | Private path scan | pattern scan from §7 | no matches |
| V16 | README accuracy | every `corepack pnpm <script>` in README exists in root `package.json` (scripted comparison) | all present |
| V17 | No external runtime requests | search `apps/*/dist` for `https?://` outside the ones in known framework comments | none pointing to fonts, CDNs, or analytics |
| V18 | README parity | scripted comparison of `##` headings count and the set of `corepack pnpm ...` commands in `README.md` vs `README.es.md`; both contain the language link line | identical heading count and command set |
| V19 | No i18n deps yet | search all `apps/*/package.json` for `i18n`, `intl`, `lingui`, `formatjs` | no matches |
| V20 | Commit message format | script checks each proposed message: subject matches `^(feat\|fix\|docs\|style\|refactor\|perf\|test\|build\|ci\|chore\|revert)(\((workspace\|landing\|web\|brand\|ui\|core\|merge\|documents\|scanner\|vision\|storage\|offline\|i18n\|marketing\|kiro\|release)\))?!?: .+`, length ≤ 72, body has `EN:` and `ES:` | all proposals pass |
| V21 | `<html lang>` | `apps/landing/dist/index.html` and `apps/web/dist/index.html` contain `lang="en"` | both match |

## 10. Architectural decisions and technical risks

### Decisions

| ID | Decision | Alternatives considered | Rationale |
| --- | --- | --- | --- |
| ADR-0001 | TypeScript 6.0.3 | TS 7.0.2 (`latest`) | `@astrojs/check@0.9.12` peer range is `^5 \|\| ^6`. Revisit when `@astrojs/check` accepts `^7`. |
| ADR-0002 | pnpm 12.23.0 via Corepack + `scripts/pnpm.mjs` | `corepack enable` (writes to `C:\Program Files\nodejs`, may need admin); global npm install; `corepack pnpm` inside scripts | No global or admin changes. Works for both Corepack and standalone pnpm. Verified behavior of `npm_execpath`. |
| — | Vite 8.4.0 | Vite 8.3.8 | `latest` stable, required by nothing older. Astro resolves `^8.3.8` to the same version, keeping one Vite copy. Fallback to 8.3.8 if a regression appears (both satisfy every peer). |
| — | pnpm catalog for TypeScript | Root-only devDependency | Each app declares the dependency it executes (`tsc`, `astro check`) while the version lives in one place. |
| — | Exact versions (`savePrefix: ''`) | Caret ranges | Package files show exactly what was verified. The lockfile alone hides that. |
| — | No Tailwind in `apps/web` yet | Tailwind in both | The app design system is a Phase 01 decision. Adding Tailwind now would be a speculative dependency. |
| — | No `packages/*` workspaces | Empty packages now | Empty packages add config without value (YAGNI). Boundaries are documented in `packages/README.md`. |

ADR-0001 and ADR-0002 are written to `docs/decisions/`. The other decisions are recorded here only.

### Risks

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Vite 8.4.0 is a new minor (about 34 h old) and may have regressions | Medium | Build failure | Fall back to 8.3.8 and record the reason |
| `astro check` or Astro's `strictest` preset conflicts with TS 6 defaults or flags | Low–medium | Type check failure | Explicit `types`. Keep base flags minimal. Inspect the preset after install. |
| `strictDepBuilds` blocks install because a transitive package has a build script | Low (none found in key natives) | Install failure | Review the script and add an explicit `allowBuilds` entry |
| Corepack absent on Node 25+ for contributors or hosts | Medium (future) | Setup friction | Runner works with standalone pnpm. README fallback. `.nvmrc` pins 24. |
| Astro CLI telemetry sends anonymous usage data during development | Certain if not disabled | Privacy principle | Runner sets `ASTRO_TELEMETRY_DISABLED=1`. README explains `astro telemetry disable` for direct invocations. |
| Transitive prerelease `get-tsconfig@5.0.0-beta.6` | Certain | Low | Accepted and reported. Not a direct dependency. |
| Git "dubious ownership" | Certain | Git commands fail without the flag | Per-command `safe.directory` after identity check (D3) |
| CRLF/LF drift on Windows | Medium | Noisy diffs | `.gitattributes` |
| Landing work expands beyond its timebox | Medium | Delays core product | Phase 00 placeholder only. Phase 02 is timeboxed. |

## 11. Phase 00 acceptance criteria (traceability)

| Requirement | Verified by |
| --- | --- |
| R1 Monorepo config | V1, V2, V10, file review of `package.json` and `pnpm-workspace.yaml` |
| R2 Dependency verification | §3 matrix (done at design time), V1 warnings review, V3 |
| R3 Landing scaffold | V4, V5, V8, file review (no React, Tailwind token in use) |
| R4 Web scaffold | V4, V6, V9, V17, file review (no PWA, IndexedDB, router, or state library) |
| R5 TypeScript | V4, review of the three tsconfig files, catalog entry, ADR-0001 present |
| R6 Packages, directories, and tooling docs | V13, presence of the listed README and docs files |
| R7 Root scripts | V4–V7 |
| R8 Git hygiene | V11, V12, V14, V15, LICENSE and notices present, `git remote -v` unchanged |
| R9 README | V16 and manual review |
| R10 Report | Completion report with actual outputs |
| R11 i18n foundations | Presence and content review of `localization.md`, `docs/i18n.md`, `docs/en/README.md`, `docs/es/README.md`; V19; V21 |
| R12 Bilingual Git workflow | Presence of `git-workflow.md` and `CONTRIBUTING.md`; V20 on every proposal |

## 12. Deferred functionality

| Item | Phase |
| --- | --- |
| `packages/brand`, self-hosted fonts, final tokens, logo | 01 |
| `packages/ui` (only if components are shared) | 01/03 |
| Final landing page, `@astrojs/react` islands if needed | 02 |
| Inventory workspace, IndexedDB persistence, routing | 03 |
| `packages/core`: revisions, diff, merge, validation, Vitest | 03/04 |
| `packages/documents`: PDF and QR | 05 |
| `packages/vision`: scanning and recognition | 05 |
| Conflict resolution UI, audit history, PWA and service worker | 06 |
| CI workflow, E2E and accessibility tests, deployment config, public URL | 07 |
| Optional tools (Context7, Playwright MCP, Figma, Stitch, image generation, Lucide) | When approved, listed in `docs/tooling.md` |
| Landing i18n: Astro `i18n` config, `/es/` routes, locale dictionaries, EN/ES switcher, localized SEO/OG/hreflang | 02 |
| App i18n: translation layer, locale files, persistent selector, `Intl` formatting, key-parity test | 03 |
| Localized printable document templates | 05 |
| Localization E2E checks (offline, overflow, persistence) | 07 |
| Bilingual user docs content in `docs/en` and `docs/es` | 03–07 |
| Marketing and launch assets (EN and ES) | 08 |
| Kiroween submission | 09 |

## 13. Internationalization strategy (planned, not implemented in Phase 00)

The permanent rules live in `.kiro/steering/localization.md`. This section records the architecture choices that `docs/i18n.md` will describe in Phase 00, so that Phases 02 and 03 start from an agreed plan.

### Shared principles

- Locales: `en` (default) and `es`. The locale type is `type Locale = 'en' | 'es'`.
- Keys are semantic and grouped by feature: `nav.*`, `inventory.*`, `documents.*`, `scanner.*`, `merge.*`, `history.*`, `settings.*`, `errors.*`, `a11y.*`.
- English is the source locale. The Spanish file has the same key set. A key-parity check (type-level or test) fails the build when a key is missing.
- Formatting uses `Intl.DateTimeFormat`, `Intl.NumberFormat`, `Intl.PluralRules`, and `Intl.RelativeTimeFormat` with the active locale. No formatting library.
- Everything is bundled at build time. No runtime fetch of translations, so both languages work offline.
- Domain data never stores translated text. `packages/core` returns codes (for example `conflict.insufficientStock` with `{ requested: 13, available: 10 }`), and the UI translates them.

### `apps/landing` (Phase 02)

- Astro native i18n: `i18n: { locales: ['en', 'es'], defaultLocale: 'en', routing: { prefixDefaultLocale: false } }`. English is served at `/` and Spanish at `/es/`.
- Pages are shared components rendered by thin route files per locale. Copy comes from `src/i18n/{en,es}.ts` dictionaries typed against the English source with `satisfies`. Page markup is never duplicated.
- A shared `<SeoHead>` component emits localized `<title>`, description, Open Graph tags, canonical URL, `hreflang` alternates (`en`, `es`, `x-default`), and `<html lang>`.
- The EN/ES switcher is a plain `<a>` link to the equivalent path with `hreflang` and `lang` attributes. It needs no JavaScript or React island.
- No i18n library is expected. Astro's built-in helpers (`getRelativeLocaleUrl`) cover routing.

### `apps/web` (Phase 03)

The library decision is made in the Phase 03 design using these criteria:

| Criterion | Typed in-house layer | react-i18next + i18next |
| --- | --- | --- |
| Dependencies | 0 | 2 runtime packages |
| Compile-time key safety | Native (`satisfies`, key union types) | Requires type augmentation setup |
| Plurals | `Intl.PluralRules` with `_one`/`_other` keys | Built in (also uses `Intl.PluralRules`) |
| Interpolating React elements into text | Small helper needed | `<Trans>` built in |
| Lazy loading namespaces | Not needed (two small locales, bundled) | Built in |
| Maintenance cost | About 100 lines owned by us | External API surface |

Preliminary recommendation: use the typed in-house layer, made of a React context, a `t(key, params)` function, and `Intl` helpers. It matches the minimal-dependency rule and gives the strongest key-parity guarantee. Switch to react-i18next if Phase 03 needs rich-text interpolation in many places.

- Preference storage: `localStorage` key `paperloop.locale`, read once at startup. On first run, the default comes from `navigator.languages`: `es` if the first match starts with `es`, otherwise `en`. Changing the language only updates this key. Workspace data in IndexedDB stays untouched.
- `document.documentElement.lang` is updated on change.

### Printable documents (Phase 05)

- Human-readable labels and instructions are rendered in the locale chosen at generation time.
- The QR payload, field anchors, field IDs, units, and numeric formats used for extraction are locale-independent. Numbers are written as plain digits without thousands separators.
- The document metadata records the print locale as provenance. The scanner and merge engine never branch on it.
- Testing invariant 9 in `testing.md` (language independence) covers this.

## 14. Bilingual Git workflow and Phase 00 commit plan

Rules live in `.kiro/steering/git-workflow.md`. `CONTRIBUTING.md` repeats the format with examples for human contributors.

### Procedure per commit (after owner approval of that commit)

1. Stage only the files of that logical change (`git add <paths>`).
2. Review `git diff --staged --stat` and `git diff --staged`.
3. Run the relevant validation commands (§9) and the secret and private-path scans (§7).
4. Present the message, file list, and results to the owner. Wait for approval.
5. Write the approved message as UTF-8 (no BOM) to a temporary file outside the repository, then run `git -c safe.directory=$repo commit -F <file>`, then delete the file.
6. Never push without a separate approval.

### Planned Phase 00 commits

The owner consolidated the initial six-commit proposal into four commits. Workspace configuration, both app scaffolds, and the lockfile share one commit so the first implementation commit is reproducible on its own.

| # | Subject | Files |
| --- | --- | --- |
| 1 | `chore(workspace): add MIT license and third-party notices` | `LICENSE`, `THIRD_PARTY_NOTICES.md` |
| 2 | `docs(kiro): add steering and foundation specification` | `.kiro/steering/*`, `.kiro/specs/project-foundation/*` |
| 3 | `build(workspace): initialize monorepo and application scaffolds` | `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `tsconfig.base.json`, `scripts/pnpm.mjs`, `.gitignore`, `.gitattributes`, `.nvmrc`, `apps/landing/**`, `apps/web/**` |
| 4 | `docs(workspace): add bilingual readme and project documentation` | `README.md`, `README.es.md`, `CONTRIBUTING.md`, `docs/**`, `packages/README.md`, `marketing/README.md`, `.github/ABOUT.md` |

### Example messages

Commit 1:

```
docs(kiro): add steering documents and foundation spec

EN:
- Add always-included steering files for product, tech, structure,
  brand, testing, hackathon, git workflow, and localization.
- Add the requirements-first project-foundation spec with
  requirements, design, and tasks for Phase 00.
- Pin TypeScript 6.0.3 in the design because @astrojs/check does not
  accept TypeScript 7 yet.

ES:
- Agrega archivos de steering de inclusión permanente para producto,
  tecnología, estructura, marca, pruebas, hackathon, flujo de Git y
  localización.
- Agrega la spec project-foundation (requirements-first) con
  requisitos, diseño y tareas de la Fase 00.
- Fija TypeScript 6.0.3 en el diseño porque @astrojs/check todavía no
  acepta TypeScript 7.
```

Commit 3:

```
feat(landing): scaffold minimal Astro placeholder app

EN:
- Add @paperloop/landing with Astro 7.4.13, Tailwind CSS 4.3.5, and
  @astrojs/check for type checking.
- Add a placeholder page with lang="en" that applies an Electric Ink
  color token to verify the Tailwind pipeline.
- Do not add React or i18n routing; no island or translation needs
  them in Phase 00.

ES:
- Agrega @paperloop/landing con Astro 7.4.13, Tailwind CSS 4.3.5 y
  @astrojs/check para la verificación de tipos.
- Agrega una página provisional con lang="en" que aplica un color de
  Electric Ink para verificar el pipeline de Tailwind.
- No agrega React ni rutas i18n; en la Fase 00 ninguna isla ni
  traducción los necesita.
```

Illustrative breaking change (future, hypothetical; not a planned Phase 00 commit):

```
refactor(core)!: rename revision id field to revisionId

EN:
- Rename Revision.id to Revision.revisionId to separate it from
  document IDs in QR payloads.
- Update merge and storage modules to the new field name.

ES:
- Renombra Revision.id a Revision.revisionId para distinguirlo de los
  ID de documento en los payloads QR.
- Actualiza los módulos de conciliación y almacenamiento al nuevo
  nombre del campo.

BREAKING CHANGE: Revision.id is now Revision.revisionId; stored
workspaces need the v2 migration. / Revision.id ahora es
Revision.revisionId; los espacios de trabajo guardados requieren la
migración v2.
```

A commit-linting tool (for example commitlint with a Git hook) is not added in Phase 00. V20 is a scripted check of each proposal. Automated linting can be proposed in Phase 07 together with CI.
