# Shared packages (planned)

No package exists yet. Each package below is created in the phase that first needs it, with its own `package.json` named `@paperloop/<name>`. Apps consume packages through `workspace:*` dependencies.

| Package | Responsibility | May depend on | Created in |
| --- | --- | --- | --- |
| `brand` | Electric Ink design tokens (colors, typography, spacing), self-hosted font files, logo assets | nothing internal | Phase 01 |
| `ui` | Reusable React UI components, only when at least two places need them | `brand` | Phase 01 or 03, when needed |
| `core` | Domain models, revisions, diffs, merge engine, business validation. Pure TypeScript with no DOM or React | nothing internal | Phase 03/04 |
| `documents` | Printable PDF generation and QR identification | `core` | Phase 05 |
| `vision` | Image processing and document recognition | `core` | Phase 05 |

## Rules

- `packages/*` never import from `apps/*`.
- `core` stays framework-free and language-independent. It returns codes, not translated text.
- Do not create an empty package ahead of its phase.
- Every new runtime dependency needs a stated purpose, license, and size justification.
