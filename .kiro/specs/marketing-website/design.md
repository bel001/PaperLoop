# Design: Marketing Website (Phase 02)

## Structure

```
apps/landing/
├── .env.example                 # PUBLIC_SITE_URL, PUBLIC_APP_URL (both optional)
├── astro.config.mjs             # site from env, i18n en/es, brand icons, dev board
└── src/
    ├── config/site.ts           # repository, license, app URL from env
    ├── i18n/
    │   ├── en.ts                # source dictionary (shape = type)
    │   ├── es.ts                # `satisfies Dictionary`
    │   ├── index.ts             # Locale, getDictionary, localePath, alternates
    │   └── i18n.test.ts         # runtime key parity
    ├── demo/
    │   ├── simulation.ts        # pure, deterministic state transitions
    │   └── simulation.test.ts
    ├── components/
    │   ├── BrandHead.astro      # fonts, tokens, base, icons (Phase 01)
    │   ├── Seo.astro            # title, description, canonical, hreflang, OG, Twitter
    │   ├── SiteNav.astro        # logo, anchors, GitHub, EN/ES, theme, mobile menu
    │   ├── illustrations/*.astro # original inline SVGs (hero, steps, use cases)
    │   └── sections/*.astro     # Hero, Problem, HowItWorks, Demo, UseCases,
    │                            # Technology, OpenSource, Faq, SiteFooter
    ├── layouts/Landing.astro    # html/head/body, theme bootstrap, all sections
    └── pages/index.astro, pages/es/index.astro   # thin locale entry points
```

## Decisions

| Topic | Decision | Reason |
| --- | --- | --- |
| Interactivity | Astro components plus one bundled vanilla TS script for the demo, one for the nav and theme, and one for the step animation | A React island adds `@astrojs/react` (about 60 KB) for one small form. Vanilla is enough |
| Styling | Scoped CSS in components with `--pl-*` tokens. Tailwind is kept for small utilities | Editorial layouts are clearer as CSS grid. No hex values |
| Theme | OS by default. The toggle sets `data-theme` and stores `paperloop.theme` in `localStorage`. An inline bootstrap script prevents a flash | Tokens already support `light-dark()` and `data-theme` |
| i18n | Dictionaries are typed from `en.ts`. Demo strings reach the client script through a JSON `data-` attribute. Numbers use `Intl.NumberFormat` | One source of truth, with no client i18n library |
| Domain | `site` comes from `PUBLIC_SITE_URL`. When unset, URLs are root-relative | Do not invent a production domain |
| Animation | CSS only (`stroke-dashoffset`, transforms), disabled under `prefers-reduced-motion` | No animation library |
| No-JS | The demo renders a static walkthrough. The interactive panel stays `hidden` until the script runs | Progressive enhancement |

## Simulation model (`simulation.ts`)

```ts
type Phase = 'editing' | 'scanned' | 'merged';
interface DemoState { stock; requests: { a; b }; phase; allocation: { a; b }; revision: Revision | null }
scan(state)        // editing → scanned (requests clamped to integers 0..20)
evaluate(state)    // { total, shortage, conflict }
validateAllocation // errors: 'exceedsRequestA' | 'exceedsRequestB' | 'exceedsStock' | 'negative'
merge(state)       // scanned & no conflict → merged, V2 automatic
resolve(state)     // scanned & conflict & valid allocation → merged, V2 manual
reset()            // initial state
```

V2 records `{ id: 'V2', parent: 'V1', sources: ['DOC-A', 'DOC-B'], applied: { a, b }, remaining, resolution }`. Identifiers are language-independent. The UI translates the status codes.

## External artwork

No external image generation is required. Every illustration is original SVG. An optional future prompt for a real-world photo series is recorded in `marketing/README.md`. Photography must follow the brand guidelines and must never imitate the product UI.

## Verification

- Unit tests: simulation transitions and dictionary key parity.
- Playwright MCP: 5 viewports × 2 languages, nav and language links, all demo states, keyboard, themes, reduced motion, console, network, and overflow.
- Navigation Timing and transfer sizes are measured in the browser. No Lighthouse score is claimed.
