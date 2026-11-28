# How Kiro is used to build PaperLoop

This log records real contributions by Kiro (Kiro IDE agent), as they happen. Entries are not reconstructed or embellished.

## Phase 00: project foundation

### Steering

Kiro created always-included steering files under `.kiro/steering/`. They give every later session the same product, technical, and process context:

| File | Purpose |
| --- | --- |
| `product.md` | Vision, reference scenario, MVP boundaries, product rules |
| `tech.md` | Stack, strict TypeScript, supply-chain and privacy rules |
| `structure.md` | Monorepo layout, dependency rules, phase roadmap |
| `brand.md` | Electric Ink palette, typography, per-surface personality |
| `testing.md` | Test layers and future domain invariants (no silent loss, conservation, provenance, language independence) |
| `hackathon.md` | Kiroween compliance checklist |
| `git-workflow.md` | Bilingual Conventional Commits and approval rules (added when the owner introduced bilingual standards) |
| `localization.md` | English/Spanish rules and the EN/ES glossary (added at the same time) |

### Requirements-first spec

`.kiro/specs/project-foundation/` was written in order, and the owner reviewed each document before the next one was started:

1. `requirements.md`: EARS-style acceptance criteria. Revision 2 added the owner decisions (MIT, Corepack, per-command `safe.directory`, TypeScript 6). Revision 3 added the bilingual Git workflow and i18n foundations.
2. `design.md`: architecture, a registry-verified compatibility matrix, validation commands, risks, and the commit plan.
3. `tasks.md`: 13 ordered tasks traced to requirements. A task was checked only after its verification ran.

### Findings Kiro surfaced during the work

- **TypeScript 7 incompatibility.** Kiro read peer ranges from the npm registry and found that `@astrojs/check@0.9.12` accepts only `typescript ^5 || ^6`. The workspace pins 6.0.3 ([ADR-0001](decisions/0001-typescript-6.md)).
- **pnpm through Corepack is not on `PATH` inside scripts.** A probe in a temporary directory showed that a nested `pnpm` call fails while `npm_execpath` points at the real binary. This led to `scripts/pnpm.mjs`, verified with arguments containing spaces, exit-code propagation, and error cases ([ADR-0002](decisions/0002-pnpm-via-corepack.md)).
- **Supply-chain defaults.** Kiro read the pnpm 12 documentation and kept `strictDepBuilds` and `minimumReleaseAge` enabled. It checked Vite 8.4.0's publish time (about 34 hours before installation) against the 24-hour release-age window. It confirmed that the key native dependencies declare no install scripts.
- **Astro CLI telemetry.** Kiro found `@astrojs/telemetry` in Astro's dependencies and disabled it through the root scripts.
- **Transitive prerelease.** `get-tsconfig@5.0.0-beta.6` is pinned by Astro. Kiro documented it in `THIRD_PARTY_NOTICES.md`.
- **`.github/README.md` would replace the root README on GitHub.** The purpose file is named `.github/ABOUT.md` instead.
- **Private path in a spec.** A scan of `.kiro/` for private paths found a machine-specific path in `design.md`, and Kiro replaced it with a portable expression.

### Verification run by Kiro

Frozen-lockfile install, `pnpm audit --prod`, type checks, independent builds, `validate` with deliberately injected failures (reverted afterwards), HTTP checks of both dev servers, and Git ignore, secret, and private-path scans. The results are in the Phase 00 completion report.

## Phase 01: brand identity and design system

### Spec

`.kiro/specs/brand-design-system/` (requirements, design, tasks) is kept short to fit the hackathon timeline. The owner authorized implementation directly, with one creative gate: the owner chooses the logo concept before production assets are made.

### Findings Kiro surfaced during the work

- **Dark-mode primary contrast.** The automated contrast test failed on its first run: Electric Blue on the dark surface measured 2.69:1, below the 3:1 non-text minimum. Kiro changed the dark primary to a lighter blue with Deep Ink text, and the test then passed 104 of 104 checks.
- **Sun Yellow and Tangerine as text.** Measured 1.32:1 and 2.72:1 on Cloud White. The tokens and guidelines restrict both to surfaces with Deep Ink text.
- **Font sources.** Kiro verified that the Fontsource files are OFL-1.1 Google Fonts builds and cross-checked the copyright notices against `github.com/google/fonts`. It stored the official OFL texts next to the files. The Latin subset (U+0000–00FF) covers every Spanish character, so the larger `latin-ext` files were not needed.
- **Logo legibility check without a browser tool.** No MCP or Playwright was available, so Kiro rasterized the SVG concepts with `sharp` (already in the tree through Astro) at 16–96px and inspected the images. The first version of concept C lost its merge detail in monochrome, so Kiro redesigned it before presenting it.
- **Dev-only board.** An Astro integration injects `/brand-preview` only in `astro dev`. Kiro verified that `dist/brand-preview` is not produced.

### Browser review with Playwright MCP

After the owner approved it, Kiro used the Playwright MCP server (configured at user level, not a project dependency) to inspect the real `/brand-preview` page in Chromium at 1440×900, 768×1024, and 390×844, in light and dark themes. In-page measurements confirmed:

- no horizontal overflow;
- all three fonts loaded, with the Spanish glyphs present;
- no external requests;
- every concept's artwork inside the 80% maskable safe zone;
- 104 of 104 contrast checks passing on the page.

The screenshots revealed two defects that the earlier `sharp` rasters could not show, and Kiro fixed both:

- Headings rendered at weight 400 because `base.css` set no heading weight.
- On mobile, the rationale list squeezed into a narrow column.

The only console error was a missing `favicon.ico`, which is expected until production assets exist.

### Logo finalization

The owner chose Concept A, Paper Branch. Kiro then:

- Refined the symbol after looking at its own renders. The revision line now runs past both commits, the branch runs parallel before merging, and the middle commit was dropped because it merged with the line in monochrome.
- Added a small-size symbol for 16–24 px.
- Wrote `scripts/build-assets.mjs` to generate the full logo family, the icons, and the EN/ES social images from two editable sources and `identity.ts`.

Problems found and fixed along the way:

- The first wordmark render failed: opentype.js 2.0 shaping threw on the GSUB tables, and `toPathData()` emitted `NaN`. Kiro replaced both with a direct cmap lookup, kerning, and a local path serializer. A guard now fails the build on non-finite coordinates.
- Playwright in a real browser confirmed the earlier `favicon.ico` 404 is resolved: HTTP 200 in both apps, with 0 console errors.

## Phase 02: marketing website

### Spec

`.kiro/specs/marketing-website/` is a Quick Spec (requirements, design, tasks). The owner authorized implementation right after the spec was written.

### Browser review with Playwright MCP

Kiro reviewed the EN and ES pages at 1440, 1280, 768, 390, and 360 px, in light and dark themes and with reduced motion. It drove every demo state with real clicks and keyboard input. The review found and fixed these defects:

- At 360 px, the Spanish footer overflowed by 108 px. A grid column without `minmax(0, 1fr)` was part of the cause. The other part was a scoped `.status` class that collided with the global status-pill class (`white-space: nowrap`).
- The demo's paper document legends and the manual-allocation legend sat on the fieldset border.
- In dark mode, the "Print" and "Scan" step tiles became dark and hid their ink outlines.
- The hero's hand-drawn "7" read as a "2".
- The illustration and the revision graph were oversized on tablet.

Measured (local production preview, no throttling): 8 requests, 140.6 KB transferred, LCP 208 ms, CLS 0.0003, no external requests, and 0 console errors. No Lighthouse run was made.

### Not used yet

Agent hooks, Kiro Powers, and MCP servers other than Playwright. Future entries will record them when they are actually used.
