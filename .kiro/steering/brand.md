---
inclusion: always
---

# Brand: Electric Ink

## Palette

| Token | Hex | Primary use |
| --- | --- | --- |
| Electric Blue | `#254CFF` | Primary actions, links, brand mark |
| Tangerine | `#FF6B35` | Highlights, conflicts, attention states |
| Sun Yellow | `#FFD84D` | Accents, markers, "paper highlight" moments |
| Deep Ink | `#101828` | Text, dark surfaces |
| Cloud White | `#F8FAFF` | Backgrounds, light surfaces |

Contrast rules: body text uses Deep Ink on Cloud White (or the reverse). Do not place body text in Sun Yellow or Tangerine on Cloud White. Verify every new color pairing against WCAG 2.2 AA.

## Typography

- Headlines: **Space Grotesk**
- Body and interface: **Inter**
- Technical information (revision IDs, hashes, diffs, QR payloads): **JetBrains Mono**

All three are open-licensed (SIL OFL 1.1). Self-host them as local files; do not load them from Google Fonts or another CDN.

## Personality per surface

- `apps/landing`: bold, vibrant, contemporary, distinctive. Big type, confident color blocks, paper and ink motifs.
- `apps/web`: professional, accessible, clean, efficient. Color carries meaning (status, conflict, revision), not decoration.

Both surfaces share tokens and typography. Their layouts differ.

## Avoid

Generic AI gradients (purple-to-blue blobs), heavy glassmorphism, muted corporate grays as the main palette, decoration that does not communicate anything.

## Source of truth

From Phase 01 on, tokens live in `packages/brand`. Until then this file is the reference. The full brandbook belongs in `marketing/brandbook/`.
