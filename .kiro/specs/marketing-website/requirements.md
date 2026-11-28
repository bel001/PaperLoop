# Requirements: Marketing Website (Phase 02, Quick Spec)

Status: **Approved for implementation by the owner.** Scope is `apps/landing` only. The website explains a **planned** product. It must never present planned features as available.

## R1. Bilingual routing and metadata
1. English SHALL be served at `/` and Spanish at `/es/` through Astro native i18n (`prefixDefaultLocale: false`).
2. Both pages SHALL render from the same components. Copy SHALL come from typed dictionaries `src/i18n/en.ts` and `es.ts`, and a missing or extra Spanish key SHALL fail `typecheck` and the key-parity test.
3. Each page SHALL set `<html lang>`, a localized title and description, Open Graph and Twitter tags with the matching EN or ES social image, and `hreflang` alternates (`en`, `es`, `x-default`).
4. WHEN `PUBLIC_SITE_URL` is set at build time, the canonical, `hreflang`, and `og:*` URLs SHALL be absolute. WHEN it is not set, they SHALL be root-relative and no production domain SHALL be invented.
5. A link to the functional app SHALL appear only when `PUBLIC_APP_URL` is set.

## R2. Content sections (order)
Navigation, hero, problem, how it works, interactive demo, use cases, technology and status, open source and Kiro, FAQ, footer. Section anchors (`#how-it-works`, `#demo`, `#use-cases`, `#technology`, `#open-source`, `#faq`) SHALL be identical in both languages.
1. The navigation SHALL include the logo, the five section links, GitHub, an EN/ES switcher that keeps the current section, a theme toggle, and an accessible mobile menu.
2. The hero SHALL use the approved taglines, the CTAs "Explore the interactive demo" (`#demo`) and "View on GitHub" (repository URL), and an original SVG illustration.
3. The content SHALL include no fabricated statistics, customers, testimonials, partners, or contact details.
4. The technology section SHALL label each pillar Implemented, In progress, or Planned, and SHALL show the phase roadmap with the real status.
5. The open-source section SHALL describe only Kiro features actually used: steering, specs, and Playwright MCP for visual review.

## R3. Interactive concept simulation
1. Initial state: stock 10 at V1, two physical branches (Worker A requests 7, Worker B requests 6), both editable as whole numbers from 0 to 20.
2. "Scan documents" SHALL compute the total and compare it with the stock.
3. IF the total is greater than the stock, THEN the demo SHALL show a conflict with an icon, a text label, and the shortage. It SHALL block automatic merging and ask for a manual allocation. The allocation is valid only when each value is within 0 and the worker's request, and the sum is at most the stock. V2 SHALL be created only after a valid allocation is confirmed.
4. IF the total is at most the stock, THEN the demo SHALL allow merging and show the remaining stock and V2.
5. A reset action SHALL restore the initial state. A revision graph SHALL show V1, both branches, and V2 and reflect the current state.
6. The demo SHALL be labelled "interactive concept simulation", not OCR or the production merge engine.
7. The simulation logic SHALL live in a pure module (`src/demo/simulation.ts`) with unit tests, and SHALL NOT import from `apps/web` or future domain packages.
8. Without JavaScript, the page SHALL show a static walkthrough of the same scenario. With reduced motion, no animation SHALL run.

## R4. Quality
1. Layouts SHALL work at 360, 390, 768, 1280, and 1440 px with no horizontal overflow, in light and dark themes.
2. Text and UI contrast SHALL meet WCAG 2.2 AA, focus SHALL be visible, touch targets SHALL be at least 44 px, and heading order SHALL be logical.
3. The site SHALL make no runtime requests to external origins and SHALL add no UI or animation framework. React islands are not used.
4. `corepack pnpm validate`, `build:landing`, and `build:web` SHALL pass, and `/brand-preview` SHALL remain absent from `dist/`.
