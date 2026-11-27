# ADR-0003: Style apps/web with CSS custom properties; keep Tailwind in apps/landing

- Status: Accepted
- Date: 2026-11-27
- Phase: 01

## Context

Both apps must share the Electric Ink identity without sharing layouts. `apps/landing` already uses Tailwind CSS 4. `apps/web` is the product: an offline-first app with forms, a version graph, conflict panels, and printable views. Its UI will be built from a small set of components.

## Options

| | Tailwind in `apps/web` | CSS custom properties + plain CSS in `apps/web` |
| --- | --- | --- |
| New dependencies | `tailwindcss`, `@tailwindcss/vite` | None |
| Token source | Same brand variables through the adapter | Same brand variables, used directly |
| Print stylesheets | Possible with `print:` variants | Natural with `@media print` |
| Theming | Works through `var()` | Works through `var()` |
| Markup readability for complex components | Long class lists | Short semantic class names |

## Decision

- `apps/web` uses `@paperloop/brand` CSS custom properties with plain CSS files next to components. There is no Tailwind and no CSS-in-JS.
- `apps/landing` keeps Tailwind, mapped to the same variables by `@paperloop/brand/tailwind.css`. The adapter removes the default Tailwind palette, so only brand colors are available.

## Consequences

- One token source (`packages/brand/src/tokens.css`). No hex values in either app.
- `apps/web` gains no dependency for styling.
- If shared components appear later, they can live in `packages/ui` with plain CSS, which works in both apps.
