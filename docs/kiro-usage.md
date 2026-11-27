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

### Not used yet

Agent hooks, MCP servers, and Kiro's optional integrations. Future entries will record them when they are actually used.
