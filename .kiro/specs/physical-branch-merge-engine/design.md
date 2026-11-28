# Design: Physical Branch Merge Engine (Phase 04)

## Modules (`packages/core/src`)

```
ids.ts          + DocumentId (doc_), BranchId (br_), BatchId (bat_)
documents.ts    checkouts, lifecycle, submission validation, normalization, fingerprint
merge.ts        planMerge (three-way, pure), decisions, buildMergeOperation, aggregateEffects
inventory.ts    + 'merge.applied' operation, validated and applied by applyOperation
exchange.ts     export v2 (documents), v1 still accepted, document validation, remapping
```

## Data model

```ts
interface DocumentCheckout {
  documentId: DocumentId; branchId: BranchId; workspaceId: WorkspaceId;
  baseRevisionId: RevisionId; baseSequence: number; schemaVersion: 1;
  locale: 'en' | 'es'; createdAt: string; updatedAt: string;
  status: 'open' | 'submitted' | 'merged' | 'rejected' | 'cancelled';
  lines: CheckoutLine[];            // immutable copy of the base values of each item
  mergedRevisionId: RevisionId | null;
}
type DocumentChange =
  | { kind: 'withdraw'; itemId; amount }          // delta
  | { kind: 'add'; itemId; amount }               // delta
  | { kind: 'set'; itemId; field: 'name'; value: string }
  | { kind: 'set'; itemId; field: 'minimum'; value: number };   // absolute
interface SubmissionPayload { documentId; branchId; workspaceId; baseRevisionId; schemaVersion: 1;
  entryMethod: 'manual'; changes: DocumentChange[]; note: string }
interface DocumentSubmission extends SubmissionPayload { fingerprint: string; receivedAt: string }
interface ReviewBatch { id: BatchId; workspaceId; status: 'draft' | 'merged' | 'discarded';
  documentIds: DocumentId[]; createdAt; updatedAt; revisionId: RevisionId | null }
interface MergeResolution { batchId; workspaceId; decisions: Decisions; updatedAt;
  confirmedAt: string | null; revisionId: RevisionId | null }
```

`normalizeSubmission` trims text, collapses whitespace, and sorts changes by `(itemId, kind, field)`. The canonical JSON of the normalized payload is the comparison key; `fingerprint` is FNV-1a 64-bit hex of that string (for display and quick checks, not security).

## Merge planning

`planMerge({ workspaceArchived, current, entries: [{ checkout, submission }], decisions })` returns `Result<MergePlan, MergeError>`.

Blocking errors (malformed input, never resolvable in the UI): `batch.empty`, `batch.duplicateDocument`, `workspace.archived`, `document.identityMismatch`, `document.crossWorkspace`, `base.notAncestor` (base sequence above current). Base existence is checked by the caller, which loads base revisions.

Per changed item, with documents sorted by ID:

| Situation | Result |
| --- | --- |
| Item missing or archived in current | `item.missing` / `item.archived` conflict on each change; only `reject` resolves it |
| Σ withdraw ≤ current quantity | all withdrawals accepted in full |
| Σ withdraw > current quantity | `stock.combinedInsufficient` (≥ 2 documents) or `stock.insufficientCurrent` (1 document) with `available`, `requested`, `shortage`, `baseQuantities` |
| Additions | accepted; they are applied after withdrawals and never count as available in the same batch |
| current − withdrawn + added > `MAX_QUANTITY` | `stock.overflow`; resolved by rejecting additions |
| `set` equal to base or to current | `unchanged` |
| one proposed value, digital unchanged | accepted |
| digital changed and paper proposes another value, or documents disagree | `field.divergent` with the options (current, and each proposed value with its documents) |

Decisions are keyed by change (`<documentId>#<index>`) or by field (`<itemId>/<field>`):
`accept`, `allocate { amount, reason? }`, `reject { reason }`, `choose { source: 'current' | DocumentId }`.

Issues (`resolution.*`): `unknownChange`, `invalidAction`, `amountInvalid`, `amountExceedsRequest`, `reasonRequired`, `insufficientStock` (Σ allocated > current), `invalidChoice`, `tooLarge`. `plan.ready` is true only with no issues and no unresolved conflicts. The plan carries the outcome of every change, the per-item effects, and the resulting state.

## Revision and replay

```ts
{ type: 'merge.applied'; batchId: BatchId;
  sources: { documentId; branchId; baseRevisionId; fingerprint; entryMethod; note;
             changes: DocumentChange[]; outcomes: ChangeOutcome[] }[];   // sorted by documentId
  effects: { itemId; withdrawn; added; set: { name?; minimum? } }[] }   // sorted by itemId
type ChangeOutcome = { status: 'applied'; amount } | { status: 'applied'; value }
  | { status: 'unchanged' } | { status: 'superseded' } | { status: 'rejected'; reason };
```

`applyOperation` validates that every outcome matches its change (applied amount ≤ request for withdrawals, = request for additions, applied value = proposed value), that `effects` equals `aggregateEffects(sources)`, and that each item exists, is active, has enough stock for the withdrawals, and stays within bounds. Withdrawals are applied before additions. The revision's `parentId` is the previous digital revision; base revisions are in `sources`.

## Storage (Dexie version 2)

| Table | Key | Indexes |
| --- | --- | --- |
| `workspaces`, `revisions` | unchanged | unchanged |
| `checkouts` | `documentId` | `workspaceId`, `&branchId` |
| `submissions` | `documentId` | `workspaceId` |
| `batches` | `id` | `workspaceId` |
| `resolutions` | `batchId` | `workspaceId` |

Version 2 only adds tables, so no record is rewritten. If an upgrade fails, IndexedDB aborts the version change and the database stays at version 1.

Transactions (all `rw`, all re-read inside):
- `createCheckout`: workspace active, base revision in the workspace with sequence ≤ current.
- `submitDocument`: checkout exists, identity matches, idempotency check, write submission and status `submitted`, optionally add to the open batch.
- `addToBatch` / `removeFromBatch` / `saveDecisions` / `discardBatch`: one `draft` batch per workspace.
- `confirmMerge(batchId, expectedRevisionId, decisions)`: workspace active and current = expected (`merge.stale`), batch is `draft`, every document is `submitted`; load bases; `planMerge`; require ready; `createNextRevision`; write revision, pointer, resolution (confirmed), batch (`merged`), checkouts (`merged`, or `rejected` when every change of the document was rejected). Any error aborts all of it.

## Export v2

`documents: { checkouts, submissions, batches, resolutions }`. Validation order: shape → revision chain and replay (existing) → documents: unique IDs; checkout base revision exists and its lines equal the base snapshot; one submission per non-open checkout, identity and fingerprint match; every `merge.applied` source refers to a checkout whose status is `merged`/`rejected`, whose submission equals the source, and which appears in exactly one merge; merged batches point to their merge revision. Errors: `import.documents`. Version 1 imports have no documents. `remapExport` maps every ID through one table and rewrites `sources`, checkouts, submissions, batches, and resolutions, then recomputes nothing else: fingerprints cover document IDs, so they are recomputed after remapping.

## Consistency review (before implementation)

| Topic | Finding | Decision |
| --- | --- | --- |
| Replay | A merge revision that only stored effects would be replayable but would lose the original requests; one that only stored requests could not be replayed without the decisions | Store both. Replay checks that effects equal the aggregated outcomes, so provenance and state cannot disagree |
| Replay vs documents | Replay alone cannot know whether a document was merged twice | Export validation tracks document IDs across all merge revisions |
| Idempotency vs order | Transcribing the same paper in a different order must be the same submission | Normalize and sort changes before comparing and fingerprinting |
| Idempotency vs copy import | Remapped document IDs change the payload | Fingerprints are recomputed after remapping; papers belong to the original workspace |
| Stock arithmetic | Counting additions as available would let unverified receipts cover withdrawals | Conservative: withdrawals ≤ current; additions applied after. All values are safe integers ≤ `MAX_QUANTITY`, so sums of two stay safe |
| Order independence vs conflicts | Conflicting batches cannot commute | Property tests assert commutativity only for compatible batches |
| Transaction boundary | Validating the plan outside the transaction would allow a race | `confirmMerge` recomputes the plan inside the transaction from stored data and the given decisions |
| Base ancestry | History is linear, so "ancestor" means same workspace and sequence ≤ current | Checked at checkout and at planning |
| Archived workspace | Planning could still be shown | Planning returns `workspace.archived`; confirming is impossible |

Assumptions: one submission per document (a corrected paper needs a new checkout); a document's changes are all reviewed in one batch; additions are accepted or rejected, not partially accepted; deleting a workspace deletes its documents.

## Invariants (property tests, seed 20261204)

| # | Invariant |
| --- | --- |
| P11 | Compatible documents give the same final state merged as one batch or one by one in any order |
| P12 | A ready plan conserves stock: result = current − Σ allocated + Σ added, never negative |
| P13 | If Σ withdrawals > current stock, the plan has a conflict and is not ready without decisions; random decisions are ready only if they respect every bound |
| P14 | Equal payloads in any change order have equal fingerprints and compare as identical |
| P15 | Export v2, import as a copy, export again: same states, same merge outcomes, valid replay |
| P16 | Planning never changes its inputs (deep-frozen) |
| P17 | A resubmission is a duplicate exactly when its canonical payload equals the stored one, whatever the stored fingerprint (forged to match, corrupted, or intact) |
| P18 | Persistence: a confirmation with random decisions either commits exactly one revision that conserves stock, or leaves all six tables unchanged |

## Finalization corrections

- Bottom navigation: five tabs share 320 px, so the Documents tab uses the short label "Docs" (title shows the full word, visible text stays the accessible name) and the label font scales between 11 and 12 px.
- Cross-tab closing: the review page remembers the draft batch it showed and the batches it is closing itself. When a draft stops being a draft without this tab closing it, it shows a notice (focused only if focus was lost) and a toast in the existing live region.
