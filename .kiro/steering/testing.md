---
inclusion: always
---

# Testing Strategy

## Layers

| Layer | Tool | When it starts |
| --- | --- | --- |
| Type checking | `tsc` / `astro check` | Phase 00 |
| Build verification | `vite build` / `astro build` | Phase 00 |
| Unit and property tests for domain logic | Vitest (+ fast-check if justified) | Phase 03/04 |
| Component tests | Vitest + Testing Library | When shared UI exists |
| End-to-end and accessibility | Playwright + axe (decide in Phase 07) | Phase 07 |

## Rules

- Never fabricate test results, coverage numbers, or benchmarks. Report actual command output.
- A task is complete only after its verification command has run successfully.
- Domain logic in `packages/core` must be testable without a browser.
- Tests are deterministic: no real network, no wall-clock dependence, injected IDs and timestamps.
- Use fixture images for vision tests; never commit personal data in fixtures.

## Future domain invariants (to be enforced by tests from Phase 03/04)

1. **No silent loss**: every extracted change ends as merged, rejected, or pending human resolution.
2. **Non-negative stock**: no revision may hold a negative quantity for any item.
3. **Conservation**: the quantity in a new revision equals the base quantity plus/minus the accepted changes.
4. **Conflict detection**: concurrent changes from the same base revision whose combined effect breaks a business rule produce a conflict, never an automatic merge.
5. **Provenance**: every revision references its parent revision(s) and the documents/scans that produced it.
6. **Immutability**: published revisions are never modified; corrections create new revisions.
7. **Idempotent ingestion**: scanning the same document twice does not apply its changes twice.
8. **Determinism**: the same base revision and the same set of changes produce the same merge result regardless of scan order, except where a conflict is raised.
9. **Language independence**: a document printed in English or Spanish produces the same extracted changes and the same merge result. Switching UI language never alters stored data.

## Localization checks (from the phase that adds each surface)

- Every translation key exists in `en` and `es` (automated key-parity check).
- Language switching works, persists across sessions, and works offline.
- Switching language leaves workspace data and revisions unchanged.
- Spanish text does not overflow layouts at 320px width and at desktop widths.
- Dates and numbers use `Intl` formatting for the active locale.
- Landing pages in both languages have correct `lang`, title, description, Open Graph, canonical, and `hreflang` metadata.
