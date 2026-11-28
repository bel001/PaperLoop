# Design: Document Engine and Vision (Phase 05)

## Packages

| Package | Depends on | Contents |
| --- | --- | --- |
| `@paperloop/documents` | `core`, `pdf-lib`, `qrcode-generator` | template geometry, QR payload, mark interpretation, PDF rendering |
| `@paperloop/vision` | `jsqr` | grayscale, adaptive threshold, connected components, homography, page recognition |

`vision` knows nothing about documents: it receives a generic `VisionTemplate` (page size in mm, fiducial centers, QR corners, sample circles) and returns the QR text, the homography, the dark fraction of each sample, and quality. `documents` builds the template and interprets the fractions. The app glues them together and loads both lazily.

## Template v1 (A4, millimeters, origin top-left)

- Fiducials: solid 8 mm squares centered at (14, 14), (196, 14), (196, 283), (14, 283).
- QR: 32 mm square at x 156–188, y 22–54, ECC level M, quiet zone of 4 modules.
- Header: x 22–150, y 20–56. Instructions: y 60–76.
- Item block i (0–7): top `y0 = 80 + 25i`. Title line at y0. Digit header at y0 + 6.5. Bubble rows (hundreds, tens, units) centered at y0 + 11, 16, 21.
- Withdraw grid centers x = 46 + 5.2d; received grid x = 130 + 5.2d (d = digit 0–9). Circle radius 1.8 mm, sampled inside 1.1 mm.
- Sample ID: `<line>:<field>:<place>:<digit>`, field `w` or `a`, place `100|10|1`.

## Recognition

1. Downscale to at most 1600 px on the long side; grayscale.
2. jsQR on the image (and a half-size copy if needed). Its four corners give a first homography from the template's QR corners.
3. Adaptive threshold (integral image, window ≈ 1/12 of the shorter side, dark if below 85% of the local mean).
4. Connected components of dark pixels; fiducial candidates are nearly solid (fill > 0.75), squarish, and sized like 8 mm under the first homography. The candidate nearest each predicted corner (within 20 mm) is taken.
5. With four fiducials, the homography is recomputed from them (wide baseline). With fewer, the QR homography is kept and quality is `poor`.
6. Each sample's dark fraction is measured on the binary mask on a grid of points inside the circle.
7. Quality: `good` with four fiducials, the QR center reprojected within 3 mm, sharpness and brightness in range; `check` for one soft issue; `poor` otherwise.

## Mark interpretation

Per row: `filled ≥ 0.45`, `faint` 0.2–0.45. Exactly one filled and no faint → digit. No filled and no faint → empty. Otherwise unclear. Field: all rows empty → no change; any unclear row → unclear; else the number (empty rows are 0). Confidence is the smallest gap between the chosen fraction and the next one, scaled to 0–1. A value of 0 is no change.

## Submission and provenance

`EntryMethod = 'manual' | 'scan'`. `receiveSubmission` decides duplicates by `contentKey` (identity, changes, note), which ignores the entry method; the stored fingerprint keeps its Phase 04 definition, so old data stays valid. A scan submission carries `scan: ScanEvidence`:

```ts
{ imageSha256, capturedAt, source: 'camera' | 'upload', templateVersion, qr,
  quality: 'good' | 'check' | 'poor',
  fields: { itemId, field: 'withdraw' | 'add', status: 'read' | 'empty' | 'unclear',
            recognized: number | null, confidence, final: number | null }[],
  corrected: boolean }
```

`MergeSource.scan` repeats it. Import checks that the source's evidence equals the stored submission's evidence. No new tables: evidence lives in the submission record.

## Decisions

- No OpenCV: the page is designed for the recognizer (fiducials, QR, circles), so a homography plus sampling is enough.
- No live camera stream in this phase: the `capture` file input opens the native camera on phones and needs no permission handling.
- Images are not stored (size, privacy); the SHA-256 lets a kept photo be matched to its record.
- `pdfjs-dist` is a dev dependency used only by the browser acceptance script to render the generated PDF into an image.

## Properties (seed 20261205)

| # | Invariant |
| --- | --- |
| P19 | Any random set of marks rendered on a synthetic page under random perspective, rotation, and noise is read back exactly, or reported unclear, never as a different number |
| P20 | QR payload encode/parse round-trips, and changing any identity field breaks the check |
