# Requirements: Physical Branch Merge Engine (Phase 04, Quick Spec)

Status: **Authorized for implementation by the owner** (no routine approval cycles). Scope: `packages/core`, `apps/web`, docs. Out of scope: PDF, QR, camera, OCR, computer vision, service workers, sync, auth, native apps, Phase 05.

Terms: a **document checkout** is a physical document issued from one immutable revision. Its **physical branch** is the line of work that the paper represents. A **submission** is the structured, manually transcribed content of a returned document. A **review batch** groups pending submissions for one merge. A **resolution** holds the operator's decisions for a batch.

## R1. Checkouts
1. A user SHALL be able to create several independent checkouts from one revision of a workspace. Each has a unique document ID (`doc_`), a unique branch ID (`br_`), the workspace ID, the base revision ID and sequence, the document schema version (1), the selected items, the language code, the creation time, and a lifecycle status.
2. The base revision SHALL belong to the workspace and SHALL be an ancestor of (or equal to) its current revision. A missing, foreign, or later revision SHALL be rejected with a code.
3. Selected items SHALL exist and be active in the base revision. The checkout SHALL store an immutable copy of each selected item's base values (name, SKU, unit, quantity, minimum) for future printing.
4. Lifecycle: `open` → `submitted` → `merged` or `rejected`; `open` → `cancelled`. Only `open` checkouts accept a first submission. `merged` and `rejected` are final.

## R2. Submissions (change sets)
1. A submission SHALL repeat the document identity (document ID, branch ID, workspace ID, base revision ID, schema version) and list explicit changes:
   - `withdraw` (quantity delta, a request to issue stock),
   - `add` (quantity delta, stock received),
   - `set` (absolute assignment) of `name` or `minimum` only. Unit and SKU changes are not supported on paper: a unit change can silently change the meaning of stock.
2. Every incoming payload SHALL be validated as untrusted: shape, identity against the stored checkout, items inside the checkout, existing quantity bounds (whole, positive, at most `MAX_QUANTITY`), supported fields, and at most one change per item and kind (and per field). Changes to items outside the checkout SHALL be rejected.
3. Original submitted values SHALL be stored unchanged. The entry method SHALL be recorded; in Phase 04 it is always `manual` (manual transcription).

## R3. Idempotency
1. Submissions are keyed by document ID. A payload identical to the stored one (canonical comparison, change order ignored) SHALL return an idempotent result without any write, whether the document is pending or already merged.
2. A different payload with an existing document ID SHALL fail with `submission.payloadMismatch`.
3. A merged or rejected document SHALL never change inventory again. Fingerprints are non-cryptographic and SHALL NOT be presented as proof of authenticity.
4. The duplicate decision SHALL compare the full canonical payload, never the fingerprint alone: equal content with a different stored fingerprint is a duplicate, and different content with a matching fingerprint is refused.
5. Failed, stale, duplicate, and invalid operations SHALL leave all six tables unchanged.

## R4. Three-way merge
1. For each changed item, the merge SHALL compare the document's base values, the current revision, and the incoming changes.
2. Field `set`: if the incoming value equals the base or the current value, it is a no-op. If only paper changed, it is accepted. If the digital value or another document changed the same field to a different value, the result SHALL be a `field.divergent` conflict that needs an explicit choice. The newest value SHALL never win automatically.
3. Stock: withdrawals are checked against the current quantity. Additions in the same batch SHALL NOT count as available for withdrawals (conservative policy: received stock is not verified until merged). If the requested total exceeds the current quantity, the result SHALL be a conflict (`stock.combinedInsufficient` for several documents, `stock.insufficientCurrent` for one).
4. Changes to items that are archived or missing in the current revision SHALL be conflicts that can only be rejected.
5. Results SHALL NOT depend on submission order. Documents are ordered by document ID. Compatible changes SHALL produce the same final inventory whether merged in one batch or one document at a time in any order.
6. Merge planning is pure and writes nothing. No part of a batch with unresolved conflicts or invalid decisions SHALL be applied.

## R5. Resolution
1. Operators SHALL see base values, current values, original requests, and conflict details.
2. Decisions: accept, allocate a withdrawal (0 ≤ amount ≤ requested), reject any change with a reason, choose a value for a field conflict (the current value or one document's value).
3. Allocations SHALL never be negative, exceed the request, or exceed current stock in total. Partial fulfillment SHALL be allowed and need not allocate all stock. Allocating 0 or rejecting SHALL require a reason.
4. Decisions are stored separately from submissions. Confirmation SHALL recompute and revalidate the plan against the latest revision inside the write transaction and fail with `merge.stale` if the revision the operator reviewed is no longer current.

## R6. Revisions and provenance
1. A confirmed batch SHALL create exactly one new revision whose operation `merge.applied` records: the batch ID, each source document (document ID, branch ID, base revision ID, fingerprint, entry method, original changes, and the outcome of every change), and the aggregated effects per item.
2. The previous digital revision is the revision's parent. Timestamp and snapshot are recorded as for any revision.
3. Replay SHALL validate `merge.applied` from the previous snapshot alone: outcomes must be consistent with the changes, effects must equal the aggregated outcomes, and stock must stay within bounds. Existing operations and Phase 03 histories SHALL stay valid.
4. Documentation SHALL NOT claim that the history is tamper-proof.

## R7. Storage
1. Dexie schema version 2 SHALL add `checkouts`, `submissions`, `batches`, `resolutions`, each with a `workspaceId` index, and keep version 1 data and IDs unchanged.
2. Confirmation SHALL write the revision, the pointer, the resolution, the batch status, and all document statuses in one transaction, after rechecking the expected revision and that every document is still pending. Two tabs confirming the same batch: exactly one wins.
3. Migration from a genuine Phase 03 database SHALL be tested, and so SHALL a failed upgrade that leaves version 1 data intact. The app SHALL never delete or reset a database to recover.
4. Permanent deletion SHALL remove every workspace-owned record, including the new tables.

## R8. Export and import
1. Exports SHALL be version 2 and include checkouts, submissions, batches, and resolutions. Version 1 exports SHALL still import.
2. Import SHALL validate references, statuses, fingerprints, base snapshots, and provenance, and replay every operation. A document merged twice, a merge that references an unknown document, or inconsistent statuses SHALL be rejected.
3. Import as a copy SHALL remap workspace, revision, operation, document, branch, and batch IDs everywhere they appear, and keep document statuses.

## R9. Interface
1. Documents: create checkouts (choose items, see the base revision), list documents with ID and status, enter changes by manual transcription (clearly labeled), submit, add to the review batch, cancel open documents.
2. Review (Conflicts page): original requests, current stock, shortage explanation, allocations, rejections with reasons, field choices, confirmation.
3. History: digital revisions and physical branches with their relationship, provenance and original requests in revision details, read-only inspection.
4. Scanner stays Planned. Nothing pretends to scan. Mobile first, 44 px targets, EN/ES, light/dark, no horizontal overflow from 360 px. Bottom-navigation labels SHALL not be truncated from 320 px.
5. WHEN another tab or window confirms or discards the batch being reviewed, THEN the review page SHALL announce it through a live region and show a localized notice (with a link to the merge revision when there is one).

## R10. Verification
1. Unit, persistence, and fast-check property tests (fixed seeds) for every case listed in the Phase 04 brief, including the 10-box reference scenario on the production engine.
2. Playwright walkthrough of the reference scenario and the checks in the brief, with screenshots.
