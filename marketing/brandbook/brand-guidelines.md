**English** | [Español](brand-guidelines.es.md)

# PaperLoop brand guidelines

Version 1.0 (Phase 01, final). Each section is marked:

- **Approved**: use as-is.
- **Proposed**: the working rule until the owner reviews it.

## 1. Purpose · Approved

PaperLoop lets people work on paper without losing the digital record. Printed documents become offline, version-controlled interfaces. Every paper edit is scanned, checked, and merged into a traceable revision.

## 2. Positioning · Approved

- Brand tagline: **Git for the physical world.**
- Marketing tagline: **Work on paper. Sync without losing a thing.**

PaperLoop is version control that connects paper and software. It is not a document scanner, a generic OCR tool, or a UI design app. The Kiroween Frankenstein theme comes from combining paper, computer vision, and Git-style merging, not from horror imagery.

What the brand must communicate: the physical–digital connection, version control (branching and merging), trust and traceability, offline independence, accessibility, and modern engineering.

## 3. Tone of voice · Proposed

- **Clear before clever.** Say what happens to the data: "2 changes merged, 1 conflict needs you."
- **Calm about conflicts.** A conflict is normal work, not an error. Explain it and offer the next step.
- **Precise.** Use exact numbers, revision IDs, and names. Avoid vague reassurance.
- **Human.** Short sentences in the active voice. No jargon in the app UI without an explanation.
- **Honest.** Claim only what is implemented.

| Do | Don't |
| --- | --- |
| "Worker A and Worker B requested 13 boxes. 10 are available." | "Oops! Something went wrong." |
| "Revision 12 created from 2 documents." | "Magic sync complete! ✨" |

Use the terms in the glossary in `.kiro/steering/localization.md` (for example, Merge = Conciliación).

## 4. Color · Approved palette, proposed roles

| Color | Hex | Main role |
| --- | --- | --- |
| Electric Blue | `#254CFF` | Primary actions, links, digital revisions |
| Tangerine | `#FF6B35` | Physical branches (paper), merge conflicts, energy |
| Sun Yellow | `#FFD84D` | Highlights, markers, warnings, dark-mode focus |
| Deep Ink | `#101828` | Text, dark surfaces |
| Cloud White | `#F8FAFF` | Light background, text on blue |

Measured contrast:

| Pair | Ratio | Allowed use |
| --- | --- | --- |
| Deep Ink on Cloud White | 16.99:1 | All text |
| Electric Blue on Cloud White | 5.65:1 | Text, links, buttons |
| Cloud White on Electric Blue | 5.65:1 | Button labels |
| Deep Ink on Tangerine | 6.26:1 | Text on Tangerine surfaces |
| Deep Ink on Sun Yellow | 12.83:1 | Text on Sun Yellow surfaces |
| Tangerine on Cloud White | 2.72:1 | **Not for text.** Decoration only |
| Sun Yellow on Cloud White | 1.32:1 | **Never for text or lines on light backgrounds** |
| Electric Blue on Deep Ink | 3.01:1 | Large shapes only. Dark mode uses a lighter blue for text and buttons |

Semantic tokens for both themes live in `packages/brand/src/tokens.css`. All 104 approved token combinations pass WCAG 2.2 AA (automated test).

Proportions: Cloud White or Deep Ink dominate. Electric Blue is the main accent. Tangerine and Sun Yellow are used sparingly, for meaning.

## 5. Typography · Approved

| Use | Typeface | Notes |
| --- | --- | --- |
| Headlines, wordmark, brand moments | Space Grotesk | Bold (700), tight tracking (−0.02em) |
| Body text, app UI | Inter | Regular 400, Semibold 600 for emphasis |
| Revision IDs, document IDs, hashes, code | JetBrains Mono | Never for long paragraphs |

The fonts are self-hosted (SIL OFL 1.1) and cover all Spanish characters. The minimum body size is 16px. The fluid scale runs from `--pl-text-xs` to `--pl-text-5xl`.

## 6. Logo · Approved

![PaperLoop logo](assets/brand-overview-board.png)

**Approved design: Paper Branch** (Concept A). A blue sheet of paper with a yellow folded corner carries a Git graph. The revision line runs through the page, a branch leaves one commit, carries the paper change (yellow node), and merges back. The owner chose it over the higher-scoring "Infinite Paper" because it states the product directly: paper plus version control, branching, and merging. The exploration is recorded in `.kiro/specs/brand-design-system/exploration/`.

"PaperLoop" is a working name. Neither the name nor the logo has been cleared as a trademark.

### Construction

- 64-unit grid. Sheet 42 × 52 units, corner radius 4, folded corner 14.
- Revision line at x 22, running past both commits (y 11–53). The branch lane sits at x 40.
- Stroke 5 units, commits r 6, change node r 6 with a 3-unit ring. All lines have round caps.
- Wordmark "PaperLoop" in Space Grotesk Bold, −0.02em tracking, converted to outlines. The cap height is 55% of the sheet height, and the caps are centered on the sheet. The gap between symbol and wordmark is 12 units.

### Files (`packages/brand/`)

| Use | File |
| --- | --- |
| Primary (horizontal, light background) | `logo/paperloop-logo.svg` |
| Horizontal on dark | `logo/paperloop-horizontal-dark.svg` |
| Vertical | `logo/paperloop-vertical-light.svg`, `-dark.svg` |
| Symbol only | `logo/paperloop-symbol.svg` |
| Small symbol (16–24 px) | `logo/paperloop-symbol-small.svg` |
| Monochrome | `logo/*-black.svg` (Deep Ink), `logo/*-white.svg` (Cloud White) |
| Wordmark only | `logo/paperloop-wordmark.svg`, `-white.svg` |
| Print | `logo/paperloop-print.svg` (pure black, one ink) |
| Editable sources | `logo/source/*.svg`. Regenerate with `corepack pnpm --filter @paperloop/brand build:assets` |

### Clear space and minimum size

- Clear space: at least the width of the folded corner (14 units, about 27% of the sheet height) on every side.
- Minimum size on screen: symbol 16 px tall (use the small symbol up to 24 px), horizontal logo 96 px wide.
- Minimum size in print: symbol 5 mm, horizontal logo 25 mm wide.

### Color variants

| Background | Use |
| --- | --- |
| Cloud White or white | Primary full color |
| Deep Ink or dark photos | Horizontal dark: full-color symbol, Cloud White wordmark |
| Single-color printing, stamps, fax | Black monochrome or print logo |
| Electric Blue or busy dark surfaces | White monochrome |

### Incorrect use

- Do not recolor, swap the blue and yellow, or add gradients.
- Do not stretch, rotate, outline, or add shadows or glows.
- Do not place the full-color symbol on Electric Blue. Use the white version.
- Do not rebuild the wordmark in another typeface or as live text.
- Do not use the small symbol above 24 px, or the primary symbol below 32 px.
- Do not add Halloween decorations, or put other marks inside the sheet.

### Application icons

- `icons/icon-192.png` and `icon-512.png`: transparent background, the sheet fills 86% of the height.
- `icons/maskable-icon-512.png`: Cloud White background, with every sheet corner at 76% of the radius, inside the 80% safe zone.
- `icons/apple-touch-icon.png` (180 px): Cloud White background. iOS rounds the corners.
- Favicons: `favicon.svg`, `favicon.ico` (16, 32, 48), and `favicon-16x16.png` / `favicon-32x32.png` use the small symbol.

## 7. Illustration · Proposed

Flat geometric shapes built from paper sheets, folds, branch lines, and nodes. Use thick strokes with round caps, which match the logo stroke weight. Use the palette only. Let blue show digital and tangerine/yellow show paper. Draw illustrations as original SVGs. Do not use stock illustration packs or AI-generated imitations of the product.

## 8. Photography · Proposed

Use real paper in real places: warehouse shelves, clipboards, handwritten marks. Use natural light and honest settings. Avoid staged stock smiles and fake screens. Any product screenshot must come from the real app. When an image is generated or edited, say so in the asset notes.

## 9. Accessibility · Approved

- WCAG 2.2 AA minimum: 4.5:1 for text, 3:1 for UI boundaries and focus indicators.
- Never use color alone. Every status and every conflict has an icon and a text label.
- Visible focus ring: 3px, Electric Blue on light and Sun Yellow on dark.
- Touch targets of at least 44px.
- Respect `prefers-reduced-motion`.
- Spanish text runs 20–30% longer than English, so layouts must allow it.

## 10. Mobile and desktop · Proposed

- **Mobile (PWA)**: one task per screen, primary actions within thumb reach, camera and scan flows full screen.
- **Tablet**: two columns (list and detail), which works for reviewing conflicts.
- **Desktop**: wider version graph and side-by-side document comparison.
- **The app** is calm and efficient: color carries meaning, not decoration. **The landing site** is bold: big type, color blocks, paper motifs.

## 11. Printed documents · Approved principles

- Recognition accuracy comes before branding. Use black on white with high-contrast field boxes.
- The logo appears small and in monochrome in the header only.
- QR codes, field anchors, and IDs keep a quiet zone and are never decorated.
- Labels use the selected language. Machine-readable parts are identical in English and Spanish.
- Use Inter for labels and JetBrains Mono for IDs, at a minimum of 9pt.

## 12. Social media · Approved assets, proposed direction

Approved assets: `packages/brand/social/og-en-1200x630.png`, `og-es-1200x630.png`, and `github-social-preview-1280x640.png`. Presentation images: `marketing/brandbook/assets/brand-square-1080.png`, `brand-presentation-1920x1080.png`, and `brand-overview-board.png`. They state only the taglines, the open-source license, and the hackathon. None claims a feature.

Show the real paper-to-revision story in short sequences: printed document, edits, scan, conflict, merge. Use the palette with bold Space Grotesk headlines. Publish English and Spanish versions with the same claims. Do not use fabricated metrics or testimonials. Upload the GitHub preview manually in the repository settings. Nothing is published automatically.
