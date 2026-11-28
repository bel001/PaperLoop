# Requirements: Document Engine and Vision (Phase 05, Quick Spec)

Status: **Authorized by the owner** (no routine approval cycles). Scope: `packages/documents` (new), `packages/vision` (new), `packages/core`, `apps/web`. Out of scope: handwriting recognition, OCR, external services, OpenCV, service workers, sync, auth, native apps.

## R1. Printable documents
1. Every document checkout SHALL be printable as an A4 PDF generated locally, with labels in the checkout's language and machine-readable parts identical in both languages.
2. The page SHALL show the document ID, base revision, workspace name, item lines with their printed values, instructions, four corner fiducials, a QR code, and numeric mark grids.
3. Printable documents hold at most 8 items on one page (`MAX_PRINTABLE_ITEMS`). Larger checkouts can still be transcribed by hand.
4. The layout is versioned (`TEMPLATE_VERSION = 1`) and derived only from the template version and the line count, so it can be recomputed at scan time.

## R2. QR identification
1. The QR payload SHALL be `PL1:<documentId>:<templateVersion>:<check>`, where `check` is FNV-1a 32-bit over the document, branch, workspace, base revision, and template version. It is not a security feature.
2. A scanned QR SHALL be parsed and verified against the stored checkout; unknown, foreign, or mismatching codes SHALL be refused with a code.

## R3. Recognition (constrained OMR)
1. Each item has two fields (withdraw, received). Each field is three rows (hundreds, tens, units) of ten circles (0–9). One filled circle per row; an empty field means no change; empty rows count as 0 when another row of the field is filled.
2. The pipeline SHALL run locally: decode the QR, locate the four fiducials, compute a perspective homography, binarize adaptively, and measure the dark fraction inside every circle.
3. Each field SHALL be reported as read, empty, or unclear (several marks, faint marks), with a confidence. Unclear fields SHALL require a human value before submission.
4. The page SHALL get a quality level (good, check, poor) from fiducials found, geometric consistency, blur, and brightness.

## R4. Capture and review
1. Users SHALL capture with the device camera (`capture` file input) or upload an image. Images are processed in the browser and never leave the device; the image is not stored, only its SHA-256.
2. The review screen SHALL show the photo with the detected page and marks, the identified document, every recognized value with its status, and editable values. Corrections are recorded.
3. Submitting SHALL go through the existing `submitDocument` (entry method `scan`) and the production merge engine.

## R5. Duplicates and provenance
1. A document scanned again with the same content SHALL be a duplicate with no write, also when it was first transcribed by hand (the duplicate decision ignores the entry method). Different content for a received document SHALL be refused.
2. Scan evidence (image hash, capture source, template version, QR text, quality, recognized values and statuses, whether a person corrected them) SHALL be stored with the submission and repeated in the merge revision's source, and validated on import.
3. Phase 04 data and exports SHALL remain valid without changes; no database migration is needed.

## R6. Performance and verification
1. PDF and scanner code SHALL be lazy-loaded.
2. Tests SHALL cover the template, QR payload, mark interpretation, homography, and the full pipeline on synthetic images (perspective, rotation, blur, noise, uneven light), labeled as synthetic.
3. A browser walkthrough SHALL generate the real PDFs, render them to images, mark them, upload them, and run the 10-box reference scenario through the production engine, including a duplicate scan.
