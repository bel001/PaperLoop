# Shared packages

`brand` and `core` exist so far. Each other package below is created in the phase that first needs it, with its own `package.json` named `@paperloop/<name>`. Apps consume packages through `workspace:*` dependencies.

| Package | Responsibility | May depend on | Created in |
| --- | --- | --- | --- |
| [`brand`](brand/README.md) | **Created (Phase 01).** Electric Ink design tokens, self-hosted fonts, contrast tests, logo assets | nothing internal | Phase 01 |
| `ui` | Reusable React UI components, only when at least two places need them | `brand` | Phase 01 or 03, when needed |
| `core` | **Created (Phase 03).** IDs, quantities, units, inventory operations, immutable revisions, summaries, export format and validation. Physical document checkouts, submissions, three-way merge planning, and provenance (Phase 04). Pure TypeScript with no DOM or React | nothing internal | Phase 03 |
| `documents` | Printable PDF generation and QR identification | `core` | Phase 05 |
| `vision` | Image processing and document recognition | `core` | Phase 05 |

## Rules

- `packages/*` never import from `apps/*`.
- `core` stays framework-free and language-independent. It returns codes, not translated text.
- Do not create an empty package ahead of its phase.
- Every new runtime dependency needs a stated purpose, license, and size justification.
