# Marketing

Brandbook, promotional assets, social media content, blog posts, video scripts, and launch materials for PaperLoop, in English and Spanish.

Status: brand guidelines v0.1 in [`brandbook/`](brandbook/brand-guidelines.md) ([Español](brandbook/brand-guidelines.es.md)). The logo is pending selection. Launch assets start in Phase 08.

## Optional external artwork

The website uses only original SVG illustrations, and no external image generation was needed for Phase 02. If real-world photography is wanted for launch (Phase 08), the intended location is `marketing/assets/photography/`. A suggested brief: "Documentary-style photo of a printed inventory checklist on a clipboard in a warehouse aisle, natural light, a hand marking a quantity with a blue pen, no screens, no logos, no people's faces." The result must not imitate the product UI. Record its source and license in `THIRD_PARTY_NOTICES.md`.

## Rules

- Nothing in this directory is imported by `apps/*` at runtime.
- Public claims must match implemented functionality and be identical in both languages.
- No fabricated metrics, testimonials, or customers.
- Record the source and license of every third-party or generated asset in `THIRD_PARTY_NOTICES.md`.

Planned layout:

```
marketing/
├── brandbook/
├── assets/
├── social/{en,es}/
├── blog/{en,es}/
├── video/{en,es}/
└── press-kit/{en,es}/
```
